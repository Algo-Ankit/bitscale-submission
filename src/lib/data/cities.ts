import { fetchJson, waitForNominatim } from "./http";

export interface City {
  name: string;
  label: string;
  lat: number;
  lon: number;
}

interface NominatimResult {
  name: string;
  display_name: string;
  lat: string;
  lon: string;
}

export async function findCities(query: string, fetchFn: typeof fetch = fetch): Promise<City[]> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "3", featureType: "settlement", "accept-language": "en" });
  await waitForNominatim();
  const results = await fetchJson<NominatimResult[]>(
    fetchFn,
    "Geocoder",
    `https://nominatim.openstreetmap.org/search?${params}`,
  );
  return results.map((r) => ({ name: r.name, label: r.display_name, lat: Number(r.lat), lon: Number(r.lon) }));
}
