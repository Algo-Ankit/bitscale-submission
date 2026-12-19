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
  driveMinutes?: number;
}

export interface Route {
  path: LatLon[];
  legs: Leg[];
}

export interface GoogleTrafficLeg {
  km: number;
  durationMinutes: number;
  /** Left out when Google gave no live figure for this hop. */
  trafficMinutes?: number;
}

interface RouteResponse {
  routes?: { geometry?: { coordinates: [number, number][] }; legs: { distance: number; duration: number }[] }[];
}

interface GoogleDirectionsResponse {
  status?: string;
  routes?: {
    legs?: {
      distance?: { value: number };
      duration?: { value: number };
      duration_in_traffic?: { value: number };
    }[];
  }[];
}

const WALKING_MINUTES_PER_KM = 12;
const DRIVING_MINUTES_PER_KM = 2.75;

const leg = (km: number, minutes: number, driveMinutes?: number): Leg => ({
  km: Math.round(km * 10) / 10,
  minutes: Math.round(minutes),
  driveMinutes: Math.round(driveMinutes ?? km * DRIVING_MINUTES_PER_KM),
});

export async function walkingRoute(stops: Point[], fetchFn: typeof fetch = fetch): Promise<Route> {
  const straightLegs = stops.slice(1).map((stop, i) => {
    const km = distanceKm(stops[i], stop);
    return { km, minutes: km * WALKING_MINUTES_PER_KM };
  });
  const straight: Route = {
    path: stops.map((stop): LatLon => [stop.lat, stop.lon]),
    legs: straightLegs.map(({ km, minutes }) => leg(km, minutes)),
  };
  if (stops.length < 2) return straight;
  const waypoints = stops.map((stop) => `${stop.lon},${stop.lat}`).join(";");
  const [footResult, carResult] = await Promise.allSettled([
    fetchJson<RouteResponse>(
      fetchFn,
      "Routing",
      `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${waypoints}?overview=full&geometries=geojson`,
    ),
    fetchJson<RouteResponse>(
      fetchFn,
      "Routing",
      `https://routing.openstreetmap.de/routed-car/route/v1/driving/${waypoints}?overview=false`,
    ),
  ]);

  const carLegs = carResult.status === "fulfilled" ? carResult.value.routes?.[0]?.legs : undefined;
  const firstFoot = footResult.status === "fulfilled" ? footResult.value.routes?.[0] : undefined;
  if (!firstFoot?.geometry) {
    return {
      path: straight.path,
      legs: straightLegs.map(({ km, minutes }, i) =>
        leg(km, minutes, carLegs?.[i] ? carLegs[i].duration / 60 : undefined),
      ),
    };
  }
  return {
    path: firstFoot.geometry.coordinates.map(([lon, lat]): LatLon => [lat, lon]),
    legs: firstFoot.legs.map(({ distance, duration }, i) =>
      leg(distance / 1000, duration / 60, carLegs?.[i] ? carLegs[i].duration / 60 : undefined),
    ),
  };
}

/**
 * Live driving time for each hop. Google leaves out duration_in_traffic when a request has stopover
 * waypoints, so each hop is its own request; any failed hop means no live data at all. A plan passes one
 * memo, so the same hop and departure is asked once, and at most MAX_LIVE_HOPS_PER_PLAN paid requests go out.
 */
export const MAX_LIVE_HOPS_PER_PLAN = 12;

export type LiveHopMemo = Map<string, Promise<GoogleTrafficLeg | null>>;

export async function fetchGoogleDirectionsLegs(
  stops: Point[],
  departureUnix: number,
  apiKey: string | undefined,
  fetchFn: typeof fetch = fetch,
  memo: LiveHopMemo = new Map(),
): Promise<GoogleTrafficLeg[] | null> {
  if (!apiKey || stops.length < 2) return null;
  const hops = stops.slice(1).map((to, i) => {
    const key = `${stops[i].lat},${stops[i].lon}>${to.lat},${to.lon}@${Math.floor(departureUnix)}`;
    const known = memo.get(key);
    if (known) return known;
    if (memo.size >= MAX_LIVE_HOPS_PER_PLAN) return Promise.resolve(null);
    const leg = fetchHop(stops[i], to, departureUnix, apiKey, fetchFn);
    memo.set(key, leg);
    return leg;
  });
  const legs = await Promise.all(hops);
  return legs.every((leg): leg is GoogleTrafficLeg => leg !== null) ? legs : null;
}

async function fetchHop(from: Point, to: Point, departureUnix: number, apiKey: string, fetchFn: typeof fetch): Promise<GoogleTrafficLeg | null> {
  const params = new URLSearchParams({
    origin: `${from.lat},${from.lon}`,
    destination: `${to.lat},${to.lon}`,
    mode: "driving",
    departure_time: String(Math.floor(departureUnix)),
    traffic_model: "best_guess",
    key: apiKey,
  });
  try {
    const data = await fetchJson<GoogleDirectionsResponse>(
      fetchFn,
      "Google Directions",
      `https://maps.googleapis.com/maps/api/directions/json?${params}`,
    );
    if (data.status && data.status !== "OK") return null;
    const item = data.routes?.[0]?.legs?.[0];
    if (!item) return null;
    const km = Math.round(((item.distance?.value ?? 0) / 1000) * 10) / 10;
    const durationMinutes = Math.max(1, Math.round((item.duration?.value ?? 0) / 60));
    const traffic = item.duration_in_traffic?.value;
    return traffic === undefined ? { km, durationMinutes } : { km, durationMinutes, trafficMinutes: Math.max(1, Math.round(traffic / 60)) };
  } catch {
    return null;
  }
}
