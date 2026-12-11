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
  trafficMinutes: number;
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

export async function fetchGoogleDirectionsLegs(
  stops: Point[],
  departureUnix: number,
  apiKey: string | undefined,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleTrafficLeg[] | null> {
  if (!apiKey || stops.length < 2) return null;
  const params = new URLSearchParams({
    origin: `${stops[0].lat},${stops[0].lon}`,
    destination: `${stops[stops.length - 1].lat},${stops[stops.length - 1].lon}`,
    mode: "driving",
    departure_time: String(Math.floor(departureUnix)),
    traffic_model: "best_guess",
    key: apiKey,
  });
  if (stops.length > 2) {
    params.set(
      "waypoints",
      stops
        .slice(1, -1)
        .map((stop) => `${stop.lat},${stop.lon}`)
        .join("|"),
    );
  }
  try {
    const data = await fetchJson<GoogleDirectionsResponse>(
      fetchFn,
      "Google Directions",
      `https://maps.googleapis.com/maps/api/directions/json?${params}`,
    );
    if (data.status && data.status !== "OK") return null;
    const legs = data.routes?.[0]?.legs;
    if (!legs || legs.length !== stops.length - 1) return null;
    return legs.map((item) => {
      const km = Math.round(((item.distance?.value ?? 0) / 1000) * 10) / 10;
      const durationSec = item.duration?.value ?? 0;
      const trafficSec = item.duration_in_traffic?.value ?? durationSec;
      return {
        km,
        durationMinutes: Math.max(1, Math.round(durationSec / 60)),
        trafficMinutes: Math.max(1, Math.round(trafficSec / 60)),
      };
    });
  } catch {
    return null;
  }
}
