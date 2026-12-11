import { fetchJson } from "./http";

const PHOTO_WIDTH = 640;
const MAX_PHOTOS = 4;
const MIN_PHOTOS_BEFORE_FALLBACK = 2;
const GEOSEARCH_RADIUS_M = 200;
const GEOSEARCH_LIMIT = 6;
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;

export interface PhotoPlace {
  name: string;
  lat: number;
  lon: number;
  details: Record<string, string>;
}

interface ClaimsResponse {
  claims?: { P18?: { mainsnak?: { datavalue?: { value?: string } } }[] };
}

interface CategoryMembersResponse {
  query?: { categorymembers?: { title: string }[] };
}

interface GeosearchResponse {
  query?: {
    pages?: Record<string, { title?: string; imageinfo?: { url?: string; thumburl?: string }[] }>;
  };
}

const photoCache = new Map<string, string[]>();

export function clearPhotoCache(): void {
  photoCache.clear();
}

const commonsFile = (name: string) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name.replace(/^File:/i, ""))}?width=${PHOTO_WIDTH}`;

const isPhotoFile = (name: string) => PHOTO_EXT.test(name.split("?")[0]);

function fileKey(nameOrUrl: string): string {
  const segment = nameOrUrl.split("?")[0].split("/").pop() ?? nameOrUrl;
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // Keep raw segment if percent-encoding is malformed.
  }
  return decoded.replace(/^File:/i, "").replace(/_/g, " ").trim().toLowerCase();
}

const cacheKey = (place: PhotoPlace) =>
  `${place.name}|${place.lat.toFixed(5)}|${place.lon.toFixed(5)}|${place.details.wikimedia_commons ?? ""}|${place.details.wikidata ?? ""}`;

export async function placePhoto(details: Record<string, string>, fetchFn: typeof fetch = fetch): Promise<string | undefined> {
  if (details.wikimedia_commons?.startsWith("File:")) return commonsFile(details.wikimedia_commons);
  if (!details.wikidata) return undefined;
  const files = await wikidataFiles(details.wikidata, fetchFn);
  return files[0] ? commonsFile(files[0]) : undefined;
}

export async function placePhotos(place: PhotoPlace, fetchFn: typeof fetch = fetch): Promise<string[]> {
  const useCache = fetchFn === fetch;
  const key = cacheKey(place);
  if (useCache) {
    const cached = photoCache.get(key);
    if (cached) return [...cached];
  }

  const seen = new Set<string>();
  const photos: string[] = [];
  const add = (name: string, url = commonsFile(name)) => {
    if (photos.length >= MAX_PHOTOS || !name || !url || !isPhotoFile(name)) return;
    const normalized = fileKey(name);
    if (seen.has(normalized)) return;
    seen.add(normalized);
    photos.push(url);
  };

  const commons = place.details.wikimedia_commons;
  if (commons?.startsWith("File:")) {
    add(commons);
  } else if (commons?.startsWith("Category:")) {
    try {
      for (const title of await categoryFiles(commons, fetchFn)) add(title);
    } catch {
      // Fall through to remaining sources.
    }
  }

  if (photos.length < MAX_PHOTOS && place.details.wikidata) {
    try {
      for (const file of await wikidataFiles(place.details.wikidata, fetchFn)) add(file);
    } catch {
      // Fall through to geosearch fallback.
    }
  }

  if (photos.length < MIN_PHOTOS_BEFORE_FALLBACK && Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
    try {
      for (const item of await geosearchPhotos(place.lat, place.lon, fetchFn)) {
        add(item.name, item.url);
      }
    } catch {
      // Return whatever photos were collected so far.
    }
  }

  if (useCache) photoCache.set(key, photos);
  return [...photos];
}

async function wikidataFiles(entity: string, fetchFn: typeof fetch): Promise<string[]> {
  const params = new URLSearchParams({ action: "wbgetclaims", entity, property: "P18", format: "json", origin: "*" });
  const { claims } = await fetchJson<ClaimsResponse>(fetchFn, "Wikidata", `https://www.wikidata.org/w/api.php?${params}`);
  return (claims?.P18 ?? [])
    .map((claim) => claim.mainsnak?.datavalue?.value)
    .filter((value): value is string => Boolean(value));
}

async function categoryFiles(category: string, fetchFn: typeof fetch): Promise<string[]> {
  const params = new URLSearchParams({
    action: "query",
    list: "categorymembers",
    cmtitle: category,
    cmtype: "file",
    cmlimit: String(MAX_PHOTOS),
    format: "json",
    origin: "*",
  });
  const data = await fetchJson<CategoryMembersResponse>(
    fetchFn,
    "Wikimedia Commons",
    `https://commons.wikimedia.org/w/api.php?${params}`,
  );
  return (data.query?.categorymembers ?? []).map((member) => member.title);
}

async function geosearchPhotos(lat: number, lon: number, fetchFn: typeof fetch): Promise<{ name: string; url: string }[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "geosearch",
    ggscoord: `${lat}|${lon}`,
    ggsradius: String(GEOSEARCH_RADIUS_M),
    ggsnamespace: "6",
    ggslimit: String(GEOSEARCH_LIMIT),
    prop: "imageinfo",
    iiprop: "url",
    iiurlwidth: String(PHOTO_WIDTH),
    format: "json",
    origin: "*",
  });
  const data = await fetchJson<GeosearchResponse>(
    fetchFn,
    "Wikimedia Commons",
    `https://commons.wikimedia.org/w/api.php?${params}`,
  );
  const results: { name: string; url: string }[] = [];
  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    const name = page.title ?? info?.url ?? "";
    const url = info?.thumburl ?? info?.url ?? (page.title ? commonsFile(page.title) : "");
    if (name && url) results.push({ name, url });
  }
  return results;
}
