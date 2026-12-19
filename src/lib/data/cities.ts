import { distanceKm } from "../geo";
import { fetchJson, waitForNominatim } from "./http";

export interface City {
  name: string;
  label: string;
  lat: number;
  lon: number;
  country_code?: string;
  largest?: true;
}

interface Candidate extends City {
  size: number;
  importance: number;
}

type CitySource = (query: string, fetchFn: typeof fetch) => Promise<Candidate[]>;

const MAX_CITIES = 3;
const SAME_PLACE_KM = 15;
const SIZE: Record<string, number> = { city: 3, town: 2 };
const CLEARLY_BETTER_KNOWN = 1.5;

export async function findCities(query: string, fetchFn: typeof fetch = fetch): Promise<City[]> {
  const results = await Promise.allSettled([nominatim(query, fetchFn), photon(query, fetchFn)]);
  const candidates: Candidate[] = [];
  let answered = false;
  let failure: unknown;
  for (const result of results) {
    if (result.status === "fulfilled") {
      candidates.push(...result.value);
      answered = true;
    } else {
      failure = result.reason;
    }
  }
  if (!answered) throw failure;
  const ranked = distinctPlaces(candidates.sort((a, b) => b.size - a.size || b.importance - a.importance)).slice(0, MAX_CITIES);
  return ranked.map(({ name, label, lat, lon, country_code }, i) => ({
    name,
    label,
    lat,
    lon,
    ...(country_code && { country_code }),
    ...(i === 0 && leadsClearly(ranked) && { largest: true as const }),
  }));
}

function leadsClearly([first, second]: Candidate[]): boolean {
  if (!first || !second) return false;
  if (first.size !== second.size) return first.size > second.size;
  return first.importance > 0 && second.importance > 0 && first.importance >= second.importance * CLEARLY_BETTER_KNOWN;
}

function distinctPlaces(candidates: Candidate[]): Candidate[] {
  return candidates.filter(
    (candidate, i) => !candidates.slice(0, i).some((earlier) => distanceKm(earlier, candidate) < SAME_PLACE_KM),
  );
}

const sizeOf = (kind: string) => SIZE[kind] ?? 1;

const nominatim: CitySource = async (query, fetchFn) => {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "3", featureType: "settlement", addressdetails: "1", "accept-language": "en" });
  const delay = waitForNominatim();
  if (delay) await delay;
  const results = await fetchJson<NominatimResult[]>(fetchFn, "Geocoder", `https://nominatim.openstreetmap.org/search?${params}`);
  return results.map((r) => ({
    name: r.name,
    label: r.display_name,
    lat: Number(r.lat),
    lon: Number(r.lon),
    size: sizeOf(r.addresstype),
    country_code: r.address?.country_code,
    importance: r.importance ?? 0,
  }));
};

const photon: CitySource = async (query, fetchFn) => {
  const params = new URLSearchParams({ q: query, limit: "3", lang: "en", layer: "city" });
  const { features } = await fetchJson<PhotonResponse>(fetchFn, "Geocoder", `https://photon.komoot.io/api/?${params}`);
  return features.map(({ geometry, properties: p }) => ({
    name: p.name,
    label: [p.name, p.state, p.country].filter(Boolean).join(", "),
    lat: geometry.coordinates[1],
    lon: geometry.coordinates[0],
    size: sizeOf(p.osm_value),
    country_code: p.countrycode?.toLowerCase(),
    importance: 0,
  }));
};

interface NominatimResult {
  name: string;
  display_name: string;
  addresstype: string;
  address?: { country_code?: string };
  importance?: number;
  lat: string;
  lon: string;
}

interface PhotonResponse {
  features: {
    geometry: { coordinates: [number, number] };
    properties: { name: string; osm_value: string; state?: string; country?: string; countrycode?: string };
  }[];
}
