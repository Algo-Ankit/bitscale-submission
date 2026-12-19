import type { HourForecast } from "../data/weather";
import { type Diet, dietTag, resolveDiet } from "../diet";
import type { Bounds, Place } from "../domain";
import { distanceKm } from "../geo";
import { clockMinutes } from "../time";
import { LIKELY_RAIN_PCT } from "../weather-advice";
import type { Weekday } from "./opening-hours";
import type { TrafficLevel } from "./traffic";
import { type TravelOption, travelOptions } from "./travel-modes";

interface Point {
  lat: number;
  lon: number;
}

export interface ClusterOptions {
  day: Weekday;
  places: Iterable<Place>;
  placeQueries: ReadonlyMap<string, ReadonlySet<string>>;
  constraints?: string[];
  weather?: HourForecast[];
  departAt?: string;
  excludeNames?: string[];
  excludeIds?: string[];
  diet?: Diet;
  origin?: Point;
  countryCode?: string;
  epsKm?: number;
  minPts?: number;
  maxClusters?: number;
  maxStopsPerCluster?: number;
}

export interface RankedStop {
  id: string;
  name: string;
  category: string;
  address?: string;
  inside?: string;
  queries: string[];
}

export interface ClusterHop {
  from_id: string;
  to_id: string;
  km: number;
  options: TravelOption[];
  traffic: TrafficLevel;
  traffic_label: string;
}

export interface NeighborhoodCluster {
  rank: number;
  label: string;
  score: number;
  diameter_km: number;
  total_route_km: number;
  covered_queries: string[];
  recommended_order: RankedStop[];
  hops: ClusterHop[];
  from_start?: { km: number; options: TravelOption[] };
}

const DEFAULT_EPS_KM = 1.8;
const DEFAULT_MIN_PTS = 2;
const DEFAULT_MAX_CLUSTERS = 3;
const DEFAULT_MAX_STOPS = 6;
const PAIR_BONUS = 15;
const ORIGIN_WEIGHT = 20;
const ORIGIN_REACH_KM = 8;
const PICK_PAIR_BONUS = 8;
const PICK_CLOSENESS_WEIGHT = 6;
const PICK_NEARBY_KM = 4;
const RICH_TAG_KEYS = [
  "wikidata",
  "wikipedia",
  "wikimedia_commons",
  "image",
  "website",
  "opening_hours",
  "cuisine",
  "diet:vegetarian",
  "diet:vegan",
  "wheelchair",
];
const CONFIRMED = new Set(["yes", "only"]);
const OUTDOOR_CATEGORIES = new Set(["park", "garden", "viewpoint", "beach", "nature_reserve", "playground", "picnic_site", "zoo", "theme_park", "marketplace"]);
const FOOD_CATEGORIES = new Set(["restaurant", "cafe", "fast_food", "food_court", "bakery", "ice_cream", "bar", "pub"]);
const MORNING_CATEGORIES = new Set(["cafe", "bakery", "park", "garden"]);

const SENTENCE_END = /(?<!\b(?:Dr|St|Mt|Sr|Jr|Rd|No|Mr|Mrs|Ms|[A-Z]))\.(?=\s+[A-Z]|\s*$)/;
const DIFFERENT_PLACES = /different places from:\s*([^\n]+)/i;
const REPLACE_AT = /replace\s+"[^"]+"\s+at\s+(.+?)(?=\s+because:|\.\s+use a different place|\s*$)/i;

/** Venue names in older or typed refinements; the app itself now sends swapped-out place ids. */
export function extractExcludedNames(clarifications: { answer: string }[]): string[] {
  const names: string[] = [];
  for (const { answer } of clarifications) {
    const listMatch = DIFFERENT_PLACES.exec(answer);
    if (listMatch) {
      for (const part of listMatch[1].split(SENTENCE_END)[0].split(/[,;]/)) {
        const clean = part.trim();
        if (clean.length >= 3) names.push(clean);
      }
    }
    const replaceAt = REPLACE_AT.exec(answer);
    if (replaceAt) {
      const clean = replaceAt[1].trim().replace(/\.$/, "");
      if (clean.length >= 3) names.push(clean);
    }
  }
  return [...new Set(names)];
}

export function clusterPlaces({
  day,
  places,
  placeQueries,
  constraints = [],
  weather = [],
  departAt = "11:00",
  excludeNames = [],
  excludeIds = [],
  diet,
  origin,
  countryCode,
  epsKm = DEFAULT_EPS_KM,
  minPts = DEFAULT_MIN_PTS,
  maxClusters = DEFAULT_MAX_CLUSTERS,
  maxStopsPerCluster = DEFAULT_MAX_STOPS,
}: ClusterOptions): NeighborhoodCluster[] {
  const allPlaces = [...places];
  if (allPlaces.length === 0) return [];

  const normalizedExcludes = excludeNames.map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 3);
  const excludedIds = new Set(excludeIds);
  const isExcluded = (place: Place) =>
    excludedIds.has(place.id) ||
    normalizedExcludes.some(
      (ex) => place.name.toLowerCase().includes(ex) || (place.name.trim().length >= 3 && ex.includes(place.name.toLowerCase())),
    );

  const eligible = allPlaces.filter((place) => !isExcluded(place));
  const pool = eligible.length > 0 ? eligible : allPlaces;

  const allQueries = new Set<string>();
  for (const place of pool) {
    for (const q of placeQueries.get(place.id) ?? []) allQueries.add(q);
  }
  const totalQueries = allQueries.size;

  const constraintSpec = parseConstraints(constraints, diet);
  const rainLikely = weather.some((h) => h.rain_chance_pct >= LIKELY_RAIN_PCT);
  const departRainPct = rainChanceAt(weather, departAt);

  const { clusters, noise } = dbscan(pool, epsKm, minPts);
  const groups: Place[][] = [...clusters];

  if (groups.length < maxClusters && noise.length > 0) {
    const rankedNoise = [...noise].sort((a, b) => placeQuality(b, placeQueries, constraintSpec) - placeQuality(a, placeQueries, constraintSpec));
    for (const solo of rankedNoise) {
      if (groups.length >= maxClusters) break;
      groups.push([solo]);
    }
  }

  const scored = groups.map((group) => {
    const selected = selectCandidates(group, placeQueries, constraintSpec, maxStopsPerCluster, origin);
    const ordered = shortestPathOrder(selected, origin);
    const diameter = clusterDiameter(ordered);
    const covered = new Set<string>();
    for (const place of ordered) {
      for (const q of placeQueries.get(place.id) ?? []) covered.add(q);
    }

    const score = scoreCluster({
      places: ordered,
      coveredCount: covered.size,
      totalQueries,
      diameterKm: diameter,
      constraintSpec,
      rainLikely,
      excludedPenalty: ordered.some(isExcluded) ? 25 : 0,
      pairBonus: hasColocatedPair(ordered, placeQueries) ? PAIR_BONUS : 0,
      originKm: origin && Math.min(...ordered.map((place) => distanceKm(origin, place))),
    });

    const travel = (km: number) => travelOptions({ day, km, departAt, rainChancePct: departRainPct, countryCode });
    const hops: ClusterHop[] = ordered.slice(1).map((to, i) => {
      const from = ordered[i];
      const km = round2(distanceKm(from, to));
      const { options, traffic } = travel(km);
      return { from_id: from.id, to_id: to.id, km, options, traffic: traffic.level, traffic_label: traffic.label };
    });
    const startKm = origin && round2(distanceKm(origin, ordered[0]));

    const totalRouteKm = round2(hops.reduce((sum, hop) => sum + hop.km, 0));
    return {
      rank: 0,
      label: dominantLabel(ordered),
      score,
      diameter_km: round2(diameter),
      total_route_km: totalRouteKm,
      covered_queries: [...covered],
      recommended_order: ordered.map((place) => {
        const host = enclosingPlace(place, ordered);
        return {
          id: place.id,
          name: place.name,
          category: place.category,
          ...(place.address ? { address: place.address } : {}),
          ...(host ? { inside: host.name } : {}),
          queries: [...(placeQueries.get(place.id) ?? [])],
        };
      }),
      hops,
      ...(startKm !== undefined && { from_start: { km: startKm, options: travel(startKm).options } }),
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || a.total_route_km - b.total_route_km)
    .slice(0, maxClusters)
    .map((cluster, i) => ({ ...cluster, rank: i + 1 }));
}

function dbscan(places: Place[], epsKm: number, minPts: number): { clusters: Place[][]; noise: Place[] } {
  const n = places.length;
  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : distanceKm(places[i], places[j]))),
  );
  const region = (index: number) => {
    const neighbors: number[] = [];
    for (let j = 0; j < n; j++) {
      if (dist[index][j] <= epsKm) neighbors.push(j);
    }
    return neighbors;
  };

  const visited = new Uint8Array(n);
  const assigned = new Int32Array(n).fill(-1);
  const clusters: Place[][] = [];

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    visited[i] = 1;
    const neighbors = region(i);
    if (neighbors.length < minPts) continue;

    const clusterId = clusters.length;
    const members: Place[] = [];
    const queue = [...neighbors];
    const inQueue = new Set(neighbors);
    assigned[i] = clusterId;
    members.push(places[i]);

    for (let q = 0; q < queue.length; q++) {
      const idx = queue[q];
      if (!visited[idx]) {
        visited[idx] = 1;
        const nextNeighbors = region(idx);
        if (nextNeighbors.length >= minPts) {
          for (const candidate of nextNeighbors) {
            if (!inQueue.has(candidate)) {
              inQueue.add(candidate);
              queue.push(candidate);
            }
          }
        }
      }
      if (assigned[idx] === -1) {
        assigned[idx] = clusterId;
        members.push(places[idx]);
      }
    }
    clusters.push(members);
  }

  const noise = places.filter((_, i) => assigned[i] === -1);
  return { clusters, noise };
}

interface ConstraintSpec {
  wheelchair: boolean;
  diet?: "vegetarian" | "vegan";
}

function parseConstraints(constraints: string[], picked?: Diet): ConstraintSpec {
  const joined = constraints.join(" ").toLowerCase();
  const diet = resolveDiet(picked, constraints);
  return {
    wheelchair: joined.includes("wheelchair"),
    diet: diet ? dietTag(diet).strict : undefined,
  };
}

function selectCandidates(
  group: Place[],
  placeQueries: ReadonlyMap<string, ReadonlySet<string>>,
  spec: ConstraintSpec,
  limit: number,
  origin?: Point,
): Place[] {
  if (group.length <= limit) return group;
  const chosen: Place[] = [];
  const remaining = [...group];
  const covered = new Set<string>();

  while (chosen.length < limit && remaining.length > 0) {
    let bestIdx = 0;
    let bestValue = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const place = remaining[i];
      const queries = placeQueries.get(place.id) ?? new Set<string>();
      let newQueries = 0;
      for (const q of queries) if (!covered.has(q)) newQueries++;
      const paired = group.some((other) => enclosingPlace(place, [other]) || enclosingPlace(other, [place]));
      const closeness = origin ? Math.max(0, 1 - distanceKm(origin, place) / PICK_NEARBY_KM) * PICK_CLOSENESS_WEIGHT : 0;
      const value = newQueries * 10 + placeQuality(place, placeQueries, spec) + (paired ? PICK_PAIR_BONUS : 0) + closeness;
      if (value > bestValue) {
        bestValue = value;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    chosen.push(picked);
    for (const q of placeQueries.get(picked.id) ?? []) covered.add(q);
  }
  return chosen;
}

export function shortestPathOrder(places: Place[], origin?: Point): Place[] {
  const n = places.length;
  if (n <= 1) return places;
  if (n === 2) return preferDirection(places, origin);

  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : distanceKm(places[i], places[j]))),
  );

  let bestCost = Infinity;
  let bestPath: number[] = [];
  const used = new Uint8Array(n);
  const current: number[] = [];

  function dfs(depth: number, cost: number) {
    if (cost >= bestCost) return;
    if (depth === n) {
      bestCost = cost;
      bestPath = [...current];
      return;
    }
    const prev = current[depth - 1];
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      used[i] = 1;
      current.push(i);
      dfs(depth + 1, depth === 0 ? 0 : cost + dist[prev][i]);
      current.pop();
      used[i] = 0;
    }
  }

  dfs(0, 0);
  return preferDirection(
    bestPath.map((i) => places[i]),
    origin,
  );
}

function preferDirection(order: Place[], origin?: Point): Place[] {
  const first = order[0];
  const last = order[order.length - 1];
  if (origin) return distanceKm(origin, last) < distanceKm(origin, first) ? [...order].reverse() : order;
  const scoreStart = (p: Place) => (MORNING_CATEGORIES.has(p.category) ? 1 : 0) + prominence(p);
  return scoreStart(last) > scoreStart(first) ? [...order].reverse() : order;
}

function scoreCluster({
  places,
  coveredCount,
  totalQueries,
  diameterKm,
  constraintSpec,
  rainLikely,
  excludedPenalty,
  pairBonus,
  originKm,
}: {
  places: Place[];
  coveredCount: number;
  totalQueries: number;
  diameterKm: number;
  constraintSpec: ConstraintSpec;
  rainLikely: boolean;
  excludedPenalty: number;
  pairBonus: number;
  originKm?: number;
}): number {
  const coverageScore = (totalQueries > 0 ? coveredCount / totalQueries : 1) * 45;
  const meanProminence = places.reduce((sum, p) => sum + prominence(p), 0) / places.length;
  const prominenceScore = meanProminence * 20;
  const compactnessFactor = places.length === 1 ? 0.65 : Math.max(0, 1 - diameterKm / 4);
  const compactnessScore = compactnessFactor * 20;
  const constraintScore = constraintAlignment(places, constraintSpec) * 10;

  let weatherScore = 5;
  if (rainLikely) {
    const allOutdoor = places.every((p) => OUTDOOR_CATEGORIES.has(p.category));
    const hasIndoor = places.some((p) => !OUTDOOR_CATEGORIES.has(p.category));
    weatherScore = allOutdoor ? -15 : hasIndoor ? 5 : 0;
  }

  const originScore = originKm === undefined ? 0 : Math.max(0, 1 - originKm / ORIGIN_REACH_KM) * ORIGIN_WEIGHT;
  const total =
    coverageScore + prominenceScore + compactnessScore + constraintScore + weatherScore + pairBonus + originScore - excludedPenalty;
  return round2(Math.max(0, total));
}

function enclosingPlace(place: Place, others: Place[]): Place | undefined {
  return others.find((other) => other !== place && other.bounds && contains(other.bounds, place));
}

function contains({ south, north, west, east }: Bounds, { lat, lon }: Point): boolean {
  return lat >= south && lat <= north && lon >= west && lon <= east;
}

function hasColocatedPair(places: Place[], placeQueries: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  return places.some((place) => {
    const host = enclosingPlace(place, places);
    if (!host) return false;
    const queries = new Set([...(placeQueries.get(place.id) ?? []), ...(placeQueries.get(host.id) ?? [])]);
    return queries.size >= 2;
  });
}

function prominence(place: Place): number {
  let hits = place.address ? 1 : 0;
  for (const key of RICH_TAG_KEYS) {
    if (place.details[key]) hits++;
  }
  return Math.min(1, hits / 5);
}

function constraintAlignment(places: Place[], spec: ConstraintSpec): number {
  if (!spec.wheelchair && !spec.diet) return 0.5;
  let score = 0;
  let checks = 0;
  for (const place of places) {
    if (spec.wheelchair) {
      checks++;
      if (place.details.wheelchair === "yes") score += 1;
      else if (place.details.wheelchair === "no") score -= 2;
      else score += 0.3;
    }
    if (spec.diet && FOOD_CATEGORIES.has(place.category)) {
      checks++;
      const tag = place.details[`diet:${spec.diet}`];
      if (CONFIRMED.has(tag)) score += 1;
      else if (tag === "no" || place.details["diet:vegetarian"] === "no") score -= 2;
      else score += 0.3;
    }
  }
  return checks === 0 ? 0.5 : Math.max(-1, Math.min(1, score / checks));
}

function placeQuality(place: Place, placeQueries: ReadonlyMap<string, ReadonlySet<string>>, spec: ConstraintSpec): number {
  const queryCount = placeQueries.get(place.id)?.size ?? 0;
  return queryCount * 2 + prominence(place) * 3 + constraintAlignment([place], spec) * 2;
}

function clusterDiameter(places: Place[]): number {
  let maxKm = 0;
  for (let i = 0; i < places.length; i++) {
    for (let j = i + 1; j < places.length; j++) {
      maxKm = Math.max(maxKm, distanceKm(places[i], places[j]));
    }
  }
  return maxKm;
}

function dominantLabel(places: Place[]): string {
  const counts = new Map<string, number>();
  for (const place of places) {
    if (!place.address) continue;
    counts.set(place.address, (counts.get(place.address) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [address, count] of counts) {
    if (count > bestCount) {
      best = address;
      bestCount = count;
    }
  }
  return best || places[0]?.address || places[0]?.name || "Neighborhood";
}

export function rainChanceAt(hours: HourForecast[], time: string): number {
  if (hours.length === 0) return 0;
  const mins = clockMinutes(time);
  const match = hours.find((h) => clockMinutes(h.time) <= mins && mins < clockMinutes(h.time) + 60);
  return match?.rain_chance_pct ?? 0;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
