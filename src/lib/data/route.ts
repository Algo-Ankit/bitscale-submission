import { distanceKm } from "../geo";
import { fetchJson } from "./http";

interface Point {
  lat: number;
  lon: number;
}

export type LatLon = [number, number];

export interface Leg {
  km: number;
  minutes: number;
}

export interface Route {
  path: LatLon[];
  legs: Leg[];
}

interface RouteResponse {
  routes?: { geometry: { coordinates: [number, number][] }; legs: { distance: number; duration: number }[] }[];
}

const WALKING_MINUTES_PER_KM = 12;

const leg = (km: number, minutes: number): Leg => ({ km: Math.round(km * 10) / 10, minutes: Math.round(minutes) });

export async function walkingRoute(stops: Point[], fetchFn: typeof fetch = fetch): Promise<Route> {
  const straight: Route = {
    path: stops.map((stop): LatLon => [stop.lat, stop.lon]),
    legs: stops.slice(1).map((stop, i) => {
      const km = distanceKm(stops[i], stop);
      return leg(km, km * WALKING_MINUTES_PER_KM);
    }),
  };
  if (stops.length < 2) return straight;
  const waypoints = stops.map((stop) => `${stop.lon},${stop.lat}`).join(";");
  try {
    const { routes } = await fetchJson<RouteResponse>(
      fetchFn,
      "Routing",
      `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${waypoints}?overview=full&geometries=geojson`,
    );
    const first = routes?.[0];
    if (!first) return straight;
    return {
      path: first.geometry.coordinates.map(([lon, lat]): LatLon => [lat, lon]),
      legs: first.legs.map(({ distance, duration }) => leg(distance / 1000, duration / 60)),
    };
  } catch {
    return straight;
  }
}
