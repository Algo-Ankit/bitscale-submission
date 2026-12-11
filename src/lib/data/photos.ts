import { distanceKm } from "../geo";
import { fetchJson } from "./http";

const PHOTO_WIDTH = 640;
const MAX_PHOTOS = 4;
const MIN_PHOTOS_BEFORE_FALLBACK = 2;
const GEOSEARCH_RADIUS_M = 200;
const STRICT_SINGLE_WORD_DISTANCE_M = 60;
const GEOSEARCH_LIMIT = 6;
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;

const GENERIC_WORDS = new Set([
  "cafe",
  "coffee",
  "restaurant",
  "restaurants",
  "park",
  "garden",
  "gardens",
  "museum",
  "bar",
  "pub",
  "hotel",
  "shop",
  "store",
  "market",
  "the",
  "and",
  "of",
  "at",
  "in",
  "road",
  "street",
  "sector",
]);

const VENUE_TYPE_WORDS = new Set([
  "cafe",
  "coffee",
  "restaurant",
  "park",
  "garden",
  "gardens",
  "museum",
  "gallery",
  "bar",
  "pub",
  "hotel",
  "shop",
  "store",
  "market",
  "bakery",
  "bistro",
  "bookshop",
  "bookstore",
  "library",
  "temple",
  "church",
  "mosque",
  "fort",
  "palace",
  "theatre",
  "theater",
  "hall",
  "lake",
  "beach",
  "viewpoint",
  "monument",
  "memorial",
]);

const CATEGORY_CUES: Record<string, string[]> = {
  cafe: ["cafe", "coffee", "bakery", "tea", "bistro"],
  restaurant: ["restaurant", "dining", "kitchen", "eatery", "bistro", "cafe"],
  park: ["park", "garden", "gardens"],
  garden: ["garden", "gardens", "park", "botanical"],
  museum: ["museum", "gallery", "hall", "palace"],
  bar: ["bar", "pub", "brewery", "taproom", "lounge"],
  pub: ["pub", "bar", "brewery", "taproom"],
  bakery: ["bakery", "cafe", "patisserie"],
  bookshop: ["bookshop", "bookstore", "books"],
  books: ["bookshop", "bookstore", "books"],
};

export interface PhotoPlace {
  name: string;
  lat: number;
  lon: number;
  details: Record<string, string>;
  category?: string;
  address?: string;
}

interface ClaimsResponse {
  claims?: { P18?: { mainsnak?: { datavalue?: { value?: string } } }[] };
}

interface CategoryMembersResponse {
  query?: { categorymembers?: { title: string }[] };
}

interface WikipediaPageImagesResponse {
  query?: {
    pages?: Record<string, { pageimage?: string; thumbnail?: { source?: string } }>;
  };
}

interface GeosearchResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        coordinates?: { lat: number; lon: number }[];
        imageinfo?: { url?: string; thumburl?: string }[];
      }
    >;
  };
}

interface GeoCandidate {
  name: string;
  url: string;
  lat?: number;
  lon?: number;
}

const photoCache = new Map<string, string[]>();

export function clearPhotoCache(): void {
  photoCache.clear();
}

const commonsFile = (name: string) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name.replace(/^File:/i, ""))}?width=${PHOTO_WIDTH}`;

const isPhotoFile = (name: string) => PHOTO_EXT.test(name.split("?")[0]);

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function fileKey(nameOrUrl: string): string {
  const segment = nameOrUrl.split("?")[0].split("/").pop() ?? nameOrUrl;
  return decodeSafe(segment).replace(/^File:/i, "").replace(/_/g, " ").trim().toLowerCase();
}

const cacheKey = (place: PhotoPlace) =>
  `${place.name}|${place.lat.toFixed(5)}|${place.lon.toFixed(5)}|${place.details.image ?? ""}|${place.details.wikimedia_commons ?? ""}|${place.details.wikidata ?? ""}|${place.details.wikipedia ?? ""}`;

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

  addDirectImage(place.details.image, add);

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
      // Fall through to remaining sources.
    }
  }

  if (photos.length < MAX_PHOTOS && place.details.wikipedia) {
    try {
      const wikiPhoto = await wikipediaThumbnail(place.details.wikipedia, fetchFn);
      if (wikiPhoto) add(wikiPhoto.name, wikiPhoto.url);
    } catch {
      // Fall through to name-verified fallback.
    }
  }

  if (
    photos.length < MIN_PHOTOS_BEFORE_FALLBACK &&
    distinctiveWords(place.name).length > 0 &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lon)
  ) {
    try {
      for (const item of await geosearchPhotos(place.lat, place.lon, fetchFn)) {
        if (matchesPlace(place, item)) add(item.name, item.url);
      }
    } catch {
      // Return whatever photos were collected so far.
    }
  }

  if (useCache) photoCache.set(key, photos);
  return [...photos];
}

function addDirectImage(raw: string | undefined, add: (name: string, url?: string) => void): void {
  const image = raw?.trim();
  if (!image) return;
  const commonsPage = image.match(/^https?:\/\/commons\.wikimedia\.org\/wiki\/(File:[^#?]+)/i);
  if (commonsPage) {
    add(decodeSafe(commonsPage[1]));
  } else if (/^File:/i.test(image)) {
    add(image);
  } else if (/^https?:\/\//i.test(image)) {
    add(image, image);
  }
}

function tokenize(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

function distinctiveWords(name: string): string[] {
  return tokenize(name).filter((word) => !GENERIC_WORDS.has(word));
}

function cueWordsFor(place: PhotoPlace): Set<string> {
  const cues = new Set<string>();
  for (const word of tokenize(place.name)) {
    if (VENUE_TYPE_WORDS.has(word)) cues.add(word);
  }
  if (place.category) {
    for (const part of tokenize(place.category)) {
      cues.add(part);
      for (const synonym of CATEGORY_CUES[part] ?? []) cues.add(synonym);
    }
  }
  if (place.address) {
    for (const part of tokenize(place.address)) {
      if (part.length >= 3 && !GENERIC_WORDS.has(part)) cues.add(part);
    }
  }
  return cues;
}

function matchesPlace(place: PhotoPlace, candidate: GeoCandidate): boolean {
  const required = distinctiveWords(place.name);
  if (required.length === 0) return false;
  const stem = candidate.name.replace(/^File:/i, "").replace(/\.[^.]+$/, "");
  const titleTokens = new Set(tokenize(stem));
  if (!required.every((word) => titleTokens.has(word))) return false;
  if (required.length >= 2) return true;

  const cues = cueWordsFor(place);
  for (const cue of cues) {
    if (titleTokens.has(cue)) return true;
  }
  if (candidate.lat !== undefined && candidate.lon !== undefined) {
    const meters = distanceKm(place, { lat: candidate.lat, lon: candidate.lon }) * 1000;
    return meters <= STRICT_SINGLE_WORD_DISTANCE_M;
  }
  return false;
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

function parseWikipediaTag(tag: string): { lang: string; title: string } | undefined {
  const trimmed = tag.trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(/^([a-z]{2,3}(?:-[a-z]+)?):(.+)$/i);
  if (match) return { lang: match[1].toLowerCase(), title: match[2].trim() };
  return { lang: "en", title: trimmed };
}

async function wikipediaThumbnail(tag: string, fetchFn: typeof fetch): Promise<{ name: string; url: string } | undefined> {
  const parsed = parseWikipediaTag(tag);
  if (!parsed || !parsed.title) return undefined;
  const params = new URLSearchParams({
    action: "query",
    titles: parsed.title,
    prop: "pageimages",
    pithumbsize: String(PHOTO_WIDTH),
    format: "json",
    origin: "*",
  });
  const data = await fetchJson<WikipediaPageImagesResponse>(
    fetchFn,
    "Wikipedia",
    `https://${parsed.lang}.wikipedia.org/w/api.php?${params}`,
  );
  for (const page of Object.values(data.query?.pages ?? {})) {
    const url = page.thumbnail?.source ?? (page.pageimage ? commonsFile(page.pageimage) : "");
    const name = page.pageimage ?? url;
    if (name && url) return { name, url };
  }
  return undefined;
}

async function geosearchPhotos(lat: number, lon: number, fetchFn: typeof fetch): Promise<GeoCandidate[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "geosearch",
    ggscoord: `${lat}|${lon}`,
    ggsradius: String(GEOSEARCH_RADIUS_M),
    ggsnamespace: "6",
    ggslimit: String(GEOSEARCH_LIMIT),
    prop: "imageinfo|coordinates",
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
  const results: GeoCandidate[] = [];
  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    const coord = page.coordinates?.[0];
    const name = page.title ?? info?.url ?? "";
    const url = info?.thumburl ?? info?.url ?? (page.title ? commonsFile(page.title) : "");
    if (name && url) {
      results.push({
        name,
        url,
        ...(coord && Number.isFinite(coord.lat) && Number.isFinite(coord.lon) ? { lat: coord.lat, lon: coord.lon } : {}),
      });
    }
  }
  return results;
}
