import type { Bounds, Place } from "../domain";
import { distanceKm } from "../geo";
import { fetchJson, waitForNominatim } from "./http";

interface Point {
  lat: number;
  lon: number;
}

type FoundPlace = Omit<Place, "distance_km"> & {
  osmClass?: string;
  importance?: number;
};
type PlaceSource = (query: string, near: Point, radiusKm: number, fetchFn: typeof fetch) => Promise<FoundPlace[]>;

const DEFAULT_RADIUS_KM = 6;
const MIN_RADIUS_KM = 0.5;
const MAX_RADIUS_KM = 10;
const KM_PER_LAT_DEG = 111;
const MAX_RESULTS = 8;
const NEARBY_RADIUS_KM = 2;
const ENOUGH_NEARBY = 3;
const MIN_FOOTPRINT_KM = 0.05;
const FOOTPRINT_BONUS_PER_KM = 6;
const MAX_FOOTPRINT_BONUS_KM = 4;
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
  "reservation",
  "description",
  "image",
  "wikipedia",
  "wikidata",
  "wikimedia_commons",
];
const VISITOR_CLASSES = new Set(["amenity", "leisure", "tourism", "shop", "historic", "natural"]);
const NOT_FOR_VISITORS = new Set([
  "school",
  "music_school",
  "language_school",
  "college",
  "university",
  "kindergarten",
  "driving_school",
  "childcare",
  "parking",
  "parking_space",
  "bicycle_parking",
  "fuel",
  "charging_station",
  "atm",
  "bank",
  "hospital",
  "clinic",
  "pharmacy",
  "dentist",
  "doctors",
  "veterinary",
  "police",
  "fire_station",
  "post_office",
  "post_box",
  "toilets",
  "waste_basket",
  "recycling",
  "bench",
  "vending_machine",
  "shelter",
  "taxi",
  "bus_station",
  "car_wash",
  "car_rental",
  "office",
  "apartments",
  "house",
  "residential",
  "yes",
  "commercial",
  "industrial",
  "cemetery",
  "grave_yard",
]);
const GENERIC_NAMES = new Set([
  "park",
  "cafe",
  "café",
  "coffee",
  "restaurant",
  "shop",
  "store",
  "garden",
  "market",
  "bar",
  "pub",
  "hotel",
  "bakery",
  "museum",
]);

export async function searchPlaces(
  { query, near, radiusKm }: { query: string; near: Point; radiusKm?: number },
  fetchFn: typeof fetch = fetch,
): Promise<Place[]> {
  const clampedRadiusKm = clampRadiusKm(radiusKm);
  let anySourceAnswered = false;
  for (const source of [nominatim, photon]) {
    try {
      const candidates = (await source(query, near, clampedRadiusKm, fetchFn)).filter(isVisitorVenue);
      anySourceAnswered = true;
      if (candidates.length > 0) return rankPlaces(candidates, near);
    } catch {
      continue;
    }
  }
  if (anySourceAnswered) return [];
  throw new Error("Place search unavailable");
}

export async function searchNearbyFirst(
  { query, near, radiusKm }: { query: string; near: Point; radiusKm?: number },
  fetchFn: typeof fetch = fetch,
): Promise<Place[]> {
  if (clampRadiusKm(radiusKm) > NEARBY_RADIUS_KM) {
    const nearby = await searchPlaces({ query, near, radiusKm: NEARBY_RADIUS_KM }, fetchFn).catch(() => []);
    if (nearby.length >= ENOUGH_NEARBY) return nearby;
  }
  return searchPlaces({ query, near, radiusKm }, fetchFn);
}

function isVisitorVenue(place: FoundPlace): boolean {
  if (!isMeaningfulName(place.name)) return false;
  if (place.osmClass && !VISITOR_CLASSES.has(place.osmClass)) return false;
  if (NOT_FOR_VISITORS.has(place.category)) return false;
  return true;
}

function isMeaningfulName(raw: string): boolean {
  const name = raw.trim();
  if (name.length < 3) return false;
  if (/^\d+$/.test(name)) return false;
  return !GENERIC_NAMES.has(name.toLowerCase());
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

function prominenceBonusKm(place: FoundPlace): number {
  const d = place.details;
  let bonus = 0;
  if (place.importance && place.importance > 0) bonus += Math.min(2.5, place.importance * 5);
  if (d.wikidata || d.wikipedia) bonus += 1.5;
  if (d.wikimedia_commons || d.image) bonus += 0.6;
  if (d.website || d.menu || d["website:menu"]) bonus += 0.5;
  if (d.opening_hours) bonus += 0.4;
  if (d.cuisine) bonus += 0.3;
  if (d["diet:vegetarian"] || d["diet:vegan"]) bonus += 0.25;
  if (d.outdoor_seating || d.wheelchair) bonus += 0.2;
  if (place.bounds) bonus += Math.min(MAX_FOOTPRINT_BONUS_KM, Math.sqrt(footprintKm2(place.bounds)) * FOOTPRINT_BONUS_PER_KM);
  return bonus;
}

function footprintKm({ south, north, west, east }: Bounds): { heightKm: number; widthKm: number } {
  const heightKm = (north - south) * KM_PER_LAT_DEG;
  const widthKm = (east - west) * KM_PER_LAT_DEG * Math.cos((((north + south) / 2) * Math.PI) / 180);
  return { heightKm, widthKm };
}

function footprintKm2(bounds: Bounds): number {
  const { heightKm, widthKm } = footprintKm(bounds);
  return heightKm * widthKm;
}

function areaBounds(south: number, north: number, west: number, east: number): Bounds | undefined {
  const bounds = { south, north, west, east };
  if (![south, north, west, east].every(Number.isFinite)) return undefined;
  const { heightKm, widthKm } = footprintKm(bounds);
  return heightKm >= MIN_FOOTPRINT_KM && widthKm >= MIN_FOOTPRINT_KM ? bounds : undefined;
}

function rankPlaces(places: FoundPlace[], near: Point): Place[] {
  return places
    .map((place) => {
      const distance_km = Math.round(distanceKm(near, place) * 100) / 100;
      const score = distance_km - prominenceBonusKm(place);
      return { place, distance_km, score };
    })
    .sort((a, b) => a.score - b.score || a.distance_km - b.distance_km)
    .slice(0, MAX_RESULTS)
    .map(({ place, distance_km }) => ({
      id: place.id,
      name: place.name,
      category: place.category,
      lat: place.lat,
      lon: place.lon,
      distance_km,
      ...(place.address && { address: place.address }),
      ...(place.bounds && { bounds: place.bounds }),
      details: place.details,
    }));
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
      osmClass: r.category ?? r.class,
      importance: r.importance,
      lat: Number(r.lat),
      lon: Number(r.lon),
      ...(address && { address }),
      bounds: r.boundingbox && areaBounds(...(r.boundingbox.map(Number) as [number, number, number, number])),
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
      osmClass: p.osm_key,
      lat: geometry.coordinates[1],
      lon: geometry.coordinates[0],
      ...(address && { address }),
      bounds: p.extent && areaBounds(p.extent[3], p.extent[1], p.extent[0], p.extent[2]),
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
  category?: string;
  class?: string;
  type: string;
  importance?: number;
  lat: string;
  lon: string;
  address?: NominatimAddress;
  boundingbox?: [south: string, north: string, west: string, east: string];
  extratags: Record<string, string> | null;
}

interface PhotonResponse {
  features: {
    properties: {
      osm_type: string;
      osm_id: number;
      osm_key?: string;
      osm_value: string;
      name?: string;
      street?: string;
      district?: string;
      extent?: [west: number, north: number, east: number, south: number];
    };
    geometry: { coordinates: [lon: number, lat: number] };
  }[];
}
