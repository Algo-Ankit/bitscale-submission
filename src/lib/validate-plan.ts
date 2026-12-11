import type { Issue, Place, Plan, PlanCheck } from "./domain";
import { distanceKm } from "./geo";
import { clockMinutes } from "./time";

interface Rules {
  budget: number;
  availableMinutes: number;
  places: ReadonlyMap<string, Place>;
}

const BUDGET_TOLERANCE = 1.1;
const TRAVEL_BUFFER_MINUTES = 10;
const CITY_MINUTES_PER_KM = 4;
const UNUSED_MINUTES_ALLOWED = 15;
const MAX_MINUTES_PER_STOP = 90;
const MIN_MINUTES_PER_STOP = 60;
const SHORTEST_STOP_MINUTES = 30;

export function validatePlan(plan: Plan, rules: Rules): PlanCheck {
  const { stops } = plan;
  const total_cost = stops.reduce((sum, stop) => sum + stop.estimated_cost, plan.travel_cost);
  const total_minutes = clockMinutes(stops[stops.length - 1].end) - clockMinutes(stops[0].start);
  return {
    total_cost,
    total_minutes,
    issues: [
      ...budgetIssues(total_cost, rules.budget),
      ...durationIssues(total_minutes, rules.availableMinutes),
      ...stopCountIssues(stops.length, rules.availableMinutes),
      ...timelineIssues(stops),
      ...placeIssues(stops, rules.places),
      ...travelIssues(stops, rules.places),
    ],
  };
}

function budgetIssues(cost: number, budget: number): Issue[] {
  if (cost <= budget) return [];
  if (cost <= budget * BUDGET_TOLERANCE) {
    return [{ severity: "warning", message: `Plan costs ${cost}, slightly over the ${budget} budget. Explain why in tradeoffs.` }];
  }
  return [{ severity: "error", message: `Plan costs ${cost} but the budget is ${budget}. Cut ${cost - budget}.` }];
}

function durationIssues(minutes: number, available: number): Issue[] {
  if (minutes > available) {
    return [{ severity: "error", message: `Plan spans ${minutes} min but the user only has ${available} min.` }];
  }
  if (minutes < available - UNUSED_MINUTES_ALLOWED) {
    return [{ severity: "error", message: `Plan spans ${minutes} min but the user has ${available} min. Fill the time: extend stops or add one.` }];
  }
  return [];
}

export function stopRange(availableMinutes: number): { min: number; max: number } {
  return {
    min: Math.max(1, Math.ceil(availableMinutes / MAX_MINUTES_PER_STOP)),
    max: Math.max(1, Math.floor(availableMinutes / MIN_MINUTES_PER_STOP)),
  };
}

function stopCountIssues(count: number, available: number): Issue[] {
  const { min, max } = stopRange(available);
  if (count >= min && count <= max) return [];
  const needed = min === max ? `${min}` : `${min} to ${max}`;
  const fix = count < min ? "Add a stop." : "Merge or drop a stop.";
  return [{ severity: "error", message: `Plan has ${count} stops but ${available} min needs ${needed}. ${fix}` }];
}

function timelineIssues(stops: Plan["stops"]): Issue[] {
  return stops.flatMap((stop, i) => {
    const issues: Issue[] = [];
    const length = clockMinutes(stop.end) - clockMinutes(stop.start);
    if (length <= 0) {
      issues.push({ severity: "error", message: `"${stop.title}" ends before it starts.` });
    } else if (length < SHORTEST_STOP_MINUTES) {
      issues.push({ severity: "error", message: `"${stop.title}" lasts only ${length} min. Give every stop at least ${SHORTEST_STOP_MINUTES} min.` });
    }
    const previous = stops[i - 1];
    if (previous && clockMinutes(stop.start) < clockMinutes(previous.end)) {
      issues.push({ severity: "error", message: `"${stop.title}" starts before "${previous.title}" ends.` });
    }
    return issues;
  });
}

function placeIssues(stops: Plan["stops"], places: Rules["places"]): Issue[] {
  return stops
    .filter((stop) => stop.place_id && !places.has(stop.place_id))
    .map((stop) => ({
      severity: "error",
      message: `"${stop.title}" uses unknown place_id "${stop.place_id}". Only use ids returned by search_places.`,
    }));
}

function travelIssues(stops: Plan["stops"], places: Rules["places"]): Issue[] {
  return stops.slice(1).flatMap((stop, i) => {
    const previous = stops[i];
    const from = previous.place_id && places.get(previous.place_id);
    const to = stop.place_id && places.get(stop.place_id);
    if (!from || !to || from === to) return [];
    const km = distanceKm(from, to);
    const needed = Math.ceil(TRAVEL_BUFFER_MINUTES + km * CITY_MINUTES_PER_KM);
    const gap = clockMinutes(stop.start) - clockMinutes(previous.end);
    if (gap >= needed) return [];
    return [
      {
        severity: "error",
        message: `Only ${gap} min to get from "${previous.title}" to "${stop.title}" (${km.toFixed(1)} km). Allow about ${needed} min.`,
      },
    ];
  });
}
