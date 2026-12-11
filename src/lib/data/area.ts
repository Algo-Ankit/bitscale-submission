import type { StartPoint } from "../domain";
import { fetchJson, waitForNominatim } from "./http";

interface Point {
  lat: number;
  lon: number;
}

type AreaSource = (query: string, fetchFn: typeof fetch) => Promise<StartPoint | undefined>;

const LABEL_PARTS = 3;
const NEARBY_LABEL_PARTS = 2;
const NEIGHBOURHOOD_ZOOM = "14";
const DEVICE_LABEL = "your current location";

export async function findArea(area: string, city: string, fetchFn: typeof fetch = fetch): Promise<StartPoint | undefined> {
  const query = area.toLowerCase().includes(city.toLowerCase()) ? area : `${area}, ${city}`;
  for (const source of [nominatim, photon]) {
    try {
      const found = await source(query, fetchFn);
      if (found) return found;
    } catch {
      continue;
    }
  }
  return undefined;
}

export async function describeLocation(point: Point, fetchFn: typeof fetch = fetch): Promise<StartPoint> {
  const params = new URLSearchParams({
    lat: String(point.lat),
    lon: String(point.lon),
    format: "jsonv2",
    zoom: NEIGHBOURHOOD_ZOOM,
    addressdetails: "1",
    "accept-language": "en",
  });
  try {
    await waitForNominatim();
    const found = await fetchJson<NominatimResult>(fetchFn, "Geocoder", `https://nominatim.openstreetmap.org/reverse?${params}`);
    return {
      ...point,
      label: `near ${firstParts(found.display_name, NEARBY_LABEL_PARTS)}`,
      ...withCountry(found.address?.country_code),
    };
  } catch {
    return { ...point, label: DEVICE_LABEL };
  }
}

const nominatim: AreaSource = async (query, fetchFn) => {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "1", addressdetails: "1", "accept-language": "en" });
  await waitForNominatim();
  const [first] = await fetchJson<NominatimResult[]>(fetchFn, "Geocoder", `https://nominatim.openstreetmap.org/search?${params}`);
  if (!first) return undefined;
  return {
    label: firstParts(first.display_name, LABEL_PARTS),
    lat: Number(first.lat),
    lon: Number(first.lon),
    ...withCountry(first.address?.country_code),
  };
};

const photon: AreaSource = async (query, fetchFn) => {
  const params = new URLSearchParams({ q: query, limit: "1", lang: "en" });
  const { features } = await fetchJson<PhotonResponse>(fetchFn, "Geocoder", `https://photon.komoot.io/api/?${params}`);
  const [first] = features;
  if (!first) return undefined;
  const { name, city, country, countrycode } = first.properties;
  return {
    label: [name, city, country].filter(Boolean).join(", "),
    lat: first.geometry.coordinates[1],
    lon: first.geometry.coordinates[0],
    ...withCountry(countrycode),
  };
};

const firstParts = (displayName: string, count: number) => displayName.split(", ").slice(0, count).join(", ");
const withCountry = (code?: string) => (code ? { country_code: code.toLowerCase() } : {});

interface NominatimResult {
  display_name: string;
  address?: { country_code?: string };
  lat: string;
  lon: string;
}

interface PhotonResponse {
  features: {
    geometry: { coordinates: [number, number] };
    properties: { name?: string; city?: string; country?: string; countrycode?: string };
  }[];
}
