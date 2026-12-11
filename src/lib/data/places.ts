import type { Place } from "../domain";
import { distanceKm } from "../geo";
import { fetchJson, waitForNominatim } from "./http";

interface Point {
  lat: number;
  lon: number;
}

type FoundPlace = Omit<Place, "distance_km">;
type PlaceSource = (query: string, near: Point, radiusKm: number, fetchFn: typeof fetch) => Promise<FoundPlace[]>;

const DEFAULT_RADIUS_KM = 6;
const MIN_RADIUS_KM = 0.5;
const MAX_RADIUS_KM = 10;
const KM_PER_LAT_DEG = 111;
const MAX_RESULTS = 8;
const DETAIL_KEYS = [
  "cuisine",
  "diet:vegetarian",
  "diet:vegan",
  "opening_hours",
  "outdoor_seating",
  "wheelchair",
  "website",
  "menu",
  "website:menu",
  "fee",
  "charge",
  "description",
  "image",
  "wikipedia",
  "wikidata",
  "wikimedia_commons",
];
const NOT_FOR_VISITORS = new Set(["school", "music_school", "language_school", "college", "university", "kindergarten"]);

export async function searchPlaces(
  { query, near, radiusKm }: { query: string; near: Point; radiusKm?: number },
  fetchFn: typeof fetch = fetch,
): Promise<Place[]> {
  const clampedRadiusKm = clampRadiusKm(radiusKm);
  let anySourceAnswered = false;
  for (const source of [nominatim, photon]) {
    try {
      const named = (await source(query, near, clampedRadiusKm, fetchFn)).filter(
        (place) => place.name && !NOT_FOR_VISITORS.has(place.category),
      );
      anySourceAnswered = true;
      if (named.length > 0) return nearestFirst(named, near);
    } catch {
      continue;
    }
  }
  if (anySourceAnswered) return [];
  throw new Error("Place search unavailable");
}

function clampRadiusKm(radiusKm?: number): number {
  if (radiusKm === undefined || !Number.isFinite(radiusKm)) return DEFAULT_RADIUS_KM;
  return Math.min(MAX_RADIUS_KM, Math.max(MIN_RADIUS_KM, radiusKm));
}

function radiusDegrees(near: Point, radiusKm: number): { latDeg: number; lonDeg: number } {
  const latDeg = radiusKm / KM_PER_LAT_DEG;
  const lonDeg = radiusKm / (KM_PER_LAT_DEG * Math.max(0.2, Math.cos((near.lat * Math.PI) / 180)));
  return { latDeg, lonDeg };
}

function nearestFirst(places: FoundPlace[], near: Point): Place[] {
  return places
    .map((place) => ({ ...place, distance_km: Math.round(distanceKm(near, place) * 100) / 100 }))
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, MAX_RESULTS);
}

const nominatim: PlaceSource = async (query, near, radiusKm, fetchFn) => {
  const { latDeg, lonDeg } = radiusDegrees(near, radiusKm);
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "20",
    extratags: "1",
    addressdetails: "1",
    bounded: "1",
    viewbox: [near.lon - lonDeg, near.lat + latDeg, near.lon + lonDeg, near.lat - latDeg].join(","),
  });
  await waitForNominatim();
  const results = await fetchJson<NominatimPlace[]>(fetchFn, "Nominatim", `https://nominatim.openstreetmap.org/search?${params}`);
  return results.map((r) => {
    const address = formatAddress(
      [r.address?.leisure, r.address?.park, r.address?.suburb, r.address?.neighbourhood, r.address?.quarter, r.address?.road],
      r.name,
    );
    return {
      id: osmId(r.osm_type, r.osm_id),
      name: r.name,
      category: r.type,
      lat: Number(r.lat),
      lon: Number(r.lon),
      ...(address && { address }),
      details: pickDetails(r.extratags ?? {}),
    };
  });
};

const photon: PlaceSource = async (query, near, radiusKm, fetchFn) => {
  const { latDeg, lonDeg } = radiusDegrees(near, radiusKm);
  const params = new URLSearchParams({
    q: query,
    lat: String(near.lat),
    lon: String(near.lon),
    limit: "20",
    bbox: [near.lon - lonDeg, near.lat - latDeg, near.lon + lonDeg, near.lat + latDeg].join(","),
  });
  const { features } = await fetchJson<PhotonResponse>(fetchFn, "Photon", `https://photon.komoot.io/api/?${params}`);
  return features.map(({ properties: p, geometry }) => {
    const name = p.name ?? "";
    const address = formatAddress([p.street, p.district], name);
    return {
      id: osmId(p.osm_type, p.osm_id),
      name,
      category: p.osm_value,
      lat: geometry.coordinates[1],
      lon: geometry.coordinates[0],
      ...(address && { address }),
      details: {},
    };
  });
};

function formatAddress(parts: (string | undefined)[], placeName: string): string | undefined {
  const seen = new Set<string>();
  const nameKey = placeName.trim().toLowerCase();
  const unique: string[] = [];
  for (const raw of parts) {
    const value = raw?.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (key === nameKey || seen.has(key)) continue;
    seen.add(key);
    unique.push(value);
    if (unique.length >= 2) break;
  }
  return unique.length > 0 ? unique.join(", ") : undefined;
}

function osmId(type: string, id: number): string {
  return `${type[0].toUpperCase()}${id}`;
}

function pickDetails(tags: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => DETAIL_KEYS.includes(key)));
}

interface NominatimAddress {
  leisure?: string;
  park?: string;
  suburb?: string;
  neighbourhood?: string;
  quarter?: string;
  road?: string;
}

interface NominatimPlace {
  osm_type: string;
  osm_id: number;
  name: string;
  type: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
  extratags: Record<string, string> | null;
}

interface PhotonResponse {
  features: {
    properties: { osm_type: string; osm_id: number; osm_value: string; name?: string; street?: string; district?: string };
    geometry: { coordinates: [lon: number, lat: number] };
  }[];
}
