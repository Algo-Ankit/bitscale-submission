import type { Place } from "../domain";
import { distanceKm } from "../geo";
import { fetchJson, waitForNominatim } from "./http";

interface Point {
  lat: number;
  lon: number;
}

type FoundPlace = Omit<Place, "distance_km">;
type PlaceSource = (query: string, near: Point, fetchFn: typeof fetch) => Promise<FoundPlace[]>;

const SEARCH_RADIUS_DEG = 0.06;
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
  "wikipedia",
  "wikidata",
  "wikimedia_commons",
];
const NOT_FOR_VISITORS = new Set(["school", "music_school", "language_school", "college", "university", "kindergarten"]);

export async function searchPlaces(
  { query, near }: { query: string; near: Point },
  fetchFn: typeof fetch = fetch,
): Promise<Place[]> {
  let anySourceAnswered = false;
  for (const source of [nominatim, photon]) {
    try {
      const named = (await source(query, near, fetchFn)).filter((place) => place.name && !NOT_FOR_VISITORS.has(place.category));
      anySourceAnswered = true;
      if (named.length > 0) return nearestFirst(named, near);
    } catch {
      continue;
    }
  }
  if (anySourceAnswered) return [];
  throw new Error("Place search unavailable");
}

function nearestFirst(places: FoundPlace[], near: Point): Place[] {
  return places
    .map((place) => ({ ...place, distance_km: Math.round(distanceKm(near, place) * 100) / 100 }))
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, MAX_RESULTS);
}

const nominatim: PlaceSource = async (query, near, fetchFn) => {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "20",
    extratags: "1",
    bounded: "1",
    viewbox: [near.lon - SEARCH_RADIUS_DEG, near.lat + SEARCH_RADIUS_DEG, near.lon + SEARCH_RADIUS_DEG, near.lat - SEARCH_RADIUS_DEG].join(","),
  });
  await waitForNominatim();
  const results = await fetchJson<NominatimPlace[]>(fetchFn, "Nominatim", `https://nominatim.openstreetmap.org/search?${params}`);
  return results.map((r) => ({
    id: osmId(r.osm_type, r.osm_id),
    name: r.name,
    category: r.type,
    lat: Number(r.lat),
    lon: Number(r.lon),
    details: pickDetails(r.extratags ?? {}),
  }));
};

const photon: PlaceSource = async (query, near, fetchFn) => {
  const params = new URLSearchParams({
    q: query,
    lat: String(near.lat),
    lon: String(near.lon),
    limit: "20",
    bbox: [near.lon - SEARCH_RADIUS_DEG, near.lat - SEARCH_RADIUS_DEG, near.lon + SEARCH_RADIUS_DEG, near.lat + SEARCH_RADIUS_DEG].join(","),
  });
  const { features } = await fetchJson<PhotonResponse>(fetchFn, "Photon", `https://photon.komoot.io/api/?${params}`);
  return features.map(({ properties: p, geometry }) => ({
    id: osmId(p.osm_type, p.osm_id),
    name: p.name ?? "",
    category: p.osm_value,
    lat: geometry.coordinates[1],
    lon: geometry.coordinates[0],
    details: {},
  }));
};

function osmId(type: string, id: number): string {
  return `${type[0].toUpperCase()}${id}`;
}

function pickDetails(tags: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => DETAIL_KEYS.includes(key)));
}

interface NominatimPlace {
  osm_type: string;
  osm_id: number;
  name: string;
  type: string;
  lat: string;
  lon: string;
  extratags: Record<string, string> | null;
}

interface PhotonResponse {
  features: {
    properties: { osm_type: string; osm_id: number; osm_value: string; name?: string };
    geometry: { coordinates: [lon: number, lat: number] };
  }[];
}
