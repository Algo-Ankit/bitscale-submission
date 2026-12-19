import { MAX_SHOWN_ISSUES, type Place, type Plan, type PlanCheck, type StartPoint } from "./domain";
import { type Diet, dietTag, resolveDiet } from "./diet";
import { distanceKm } from "./geo";
import type { HourForecast } from "./data/weather";
import { rainChanceAt } from "./intelligence/cluster-places";
import { estimateRideTraffic } from "./intelligence/traffic";
import { openStatus, type Weekday } from "./intelligence/opening-hours";
import { LAST_STOP_END, nameOfDay } from "./plan-day";
import { clockMinutes, formatClock } from "./time";
import { hoursDuring, LIKELY_RAIN_PCT } from "./weather-advice";

export interface CheckIssue {
  severity: "error" | "warning";
  message: string;
  user_message: string;
}

export interface PlanReview {
  total_cost: number;
  total_minutes: number;
  issues: CheckIssue[];
}

interface Rules {
  budget: number;
  availableMinutes: number;
  places: ReadonlyMap<string, Place>;
  constraints: string[];
  mood?: string;
  interests?: string[];
  startTime?: string;
  weather?: HourForecast[];
  origin?: StartPoint;
  day: Weekday;
  notBefore?: string;
  diet?: Diet;
  excludedPlaceIds?: ReadonlySet<string>;
}

const BUDGET_TOLERANCE = 1.1;
const TRAVEL_BUFFER_MINUTES = 10;
const CITY_MINUTES_PER_KM = 4;
const WALK_MINUTES_PER_KM = 12;
const WALK_ONLY_KM = 0.8;
const TRAFFIC_BUFFER_MINUTES = 5;
const UNUSED_MINUTES_ALLOWED = 15;
const MAX_MINUTES_PER_STOP = 90;
const MIN_MINUTES_PER_STOP = 60;
const SHORTEST_STOP_MINUTES = 30;
const CLOCK_STEP_MINUTES = 5;
const START_WINDOW_MINUTES = 30;
const LAST_CLOCK_SLOT = 23 * 60 + 55;
const HALF_DAY_MINUTES = 12 * 60;
const DAY_MINUTES = 24 * 60;
const DEFAULT_MAX_HOP_KM = 3.5;
const WALKABLE_MAX_HOP_KM = 2.5;
const LOW_ENERGY_MOOD = /\b(tired|slow|relaxed|low energy|chill|exhausted)\b/i;
const HIGH_ENERGY_MOOD = /\b(energetic|restless|curious|adventurous)\b/i;
const PACE_OVERRIDE = /\b(relax\w*|slower|fewer|more stops|faster|packed|energetic|restless)\b/i;
const WALK_INTEREST = /\b(walk\w*|stroll\w*)\b/i;
const FOOD_CATEGORIES = new Set(["restaurant", "cafe", "fast_food", "food_court", "bakery", "ice_cream", "bar", "pub"]);
const CONFIRMED = new Set(["yes", "only"]);
const USUALLY_PAID = new Set([
  "museum", "zoo", "aquarium", "theme_park", "water_park", "cinema", "theatre",
  "planetarium", "escape_game", "bowling_alley", "amusement_arcade",
]);
const FREE_FEES = new Set(["no", "free", "none", "0", "donation", "donations"]);
const FREE_CHARGE = /^(?:0|free|none|no)(?:\s*[a-z₹€$£]{1,3})?$|^[a-z₹€$£]{1,3}\s*0$/i;
const APPOINTMENT_WORDS = /\b(?:(?:only )?by appointment|appointment only|on request|by arrangement|nach vereinbarung|sur rendez-vous|su appuntamento)\b/i;
const CLOSED_RULE = /^(?:[A-Za-z ,-]*\s)?(?:off|closed)$/i;
const BOOKING_NEEDED = new Set(["required", "only"]);
const SAYS_BOOK = /\bbook (?:ahead|in advance|a slot|a visit|a table|tickets?)\b|\b(?:reserve|reservation|booking) (?:ahead|required|needed)\b|\bappointment\b/i;
const SAYS_NO_BOOKING = /\bno (?:booking|reservation|appointment)s? (?:needed|required)\b/i;
const SAYS_FREE = /\bfree (?:entry|admission)\b|\b(?:entry|admission) is free\b|\bno entry fee\b/i;

/** True when every rule of the opening_hours tag is "by appointment" (or a day off): no walk-in hours at all. */
function byAppointmentOnly(hours: string): boolean {
  const rules = hours.split(";").map((rule) => rule.trim().replace(/"/g, "")).filter(Boolean);
  return rules.some((rule) => APPOINTMENT_WORDS.test(rule)) && rules.every((rule) => APPOINTMENT_WORDS.test(rule) || CLOSED_RULE.test(rule));
}
const OUTDOOR_CATEGORIES = new Set([
  "park",
  "garden",
  "viewpoint",
  "beach",
  "nature_reserve",
  "playground",
  "picnic_site",
  "zoo",
  "theme_park",
  "marketplace",
]);

export function validatePlan(plan: Plan, rules: Rules): PlanReview {
  const { stops } = plan;
  const total_cost = stops.reduce((sum, stop) => sum + stop.estimated_cost, plan.travel_cost);
  const firstLeg = firstLegMinutes(stops[0], rules);
  const span = clockMinutes(stops[stops.length - 1].end) - clockMinutes(stops[0].start);
  const crossesMidnight = stops.some(
    (stop, i) =>
      clockMinutes(stop.start) - clockMinutes(stop.end) > HALF_DAY_MINUTES ||
      (i > 0 && clockMinutes(stops[i - 1].end) - clockMinutes(stop.start) > HALF_DAY_MINUTES),
  );
  const outOfOrder = span < 0 && !crossesMidnight;
  const total_minutes = (crossesMidnight && span < 0 ? span + DAY_MINUTES : outOfOrder ? 0 : span) + firstLeg;
  return {
    total_cost,
    total_minutes,
    issues: [
      ...budgetIssues(total_cost, rules.budget),
      ...costBreakdownIssues(stops),
      ...(crossesMidnight || outOfOrder ? [] : durationIssues(stops, total_minutes, rules.availableMinutes, firstLeg)),
      ...startIssues(stops[0], rules.startTime, firstLeg, rules.availableMinutes),
      ...stopCountIssues(stops.length, rules.availableMinutes, rules.mood),
      ...timelineIssues(stops),
      ...todayIssues(stops[0], rules.notBefore, firstLeg),
      ...placeIssues(stops, rules.places, rules.day, rules.excludedPlaceIds),
      ...travelIssues(stops, rules),
      ...constraintIssues(stops, rules),
      ...rainIssues(stops, rules),
      ...entryIssues(stops, rules.places),
    ],
  };
}

function budgetIssues(cost: number, budget: number): CheckIssue[] {
  if (cost <= budget) return [];
  if (cost <= budget * BUDGET_TOLERANCE) {
    return [
      {
        severity: "warning",
        message: `Plan costs ${cost}, slightly over the ${budget} budget. Explain why in tradeoffs.`,
        user_message: `This plan costs ${cost}, a little over your ${budget} budget.`,
      },
    ];
  }
  return [
    {
      severity: "error",
      message: `Plan costs ${cost} but the budget is ${budget}. Cut ${cost - budget}.`,
      user_message: `This plan costs ${cost}, which is ${cost - budget} over your ${budget} budget.`,
    },
  ];
}

function costBreakdownIssues(stops: Plan["stops"]): CheckIssue[] {
  return stops.flatMap((stop) => {
    const items = stop.cost_breakdown ?? [];
    if (items.length === 0) {
      if (stop.estimated_cost > 0) {
        return [
          {
            severity: "error",
            message: `"${stop.title}" has estimated_cost ${stop.estimated_cost} without a cost_breakdown. Add itemized cost_breakdown entries that sum to ${stop.estimated_cost}.`,
            user_message: `"${stop.title}" has a price with no breakdown of what it pays for.`,
          },
        ];
      }
      return [];
    }
    const sum = items.reduce((total, entry) => total + entry.amount, 0);
    if (Math.round(sum * 100) !== Math.round(stop.estimated_cost * 100)) {
      return [
        {
          severity: "error",
          message: `"${stop.title}" cost_breakdown sums to ${Number(sum.toFixed(2))}, which doesn't match estimated_cost ${stop.estimated_cost}.`,
          user_message: `The price items for "${stop.title}" don't add up to its total.`,
        },
      ];
    }
    return [];
  });
}

function firstLegMinutes(first: Plan["stops"][number], rules: Rules): number {
  const { origin, places, startTime, weather = [] } = rules;
  const place = first.place_id && places.get(first.place_id);
  if (!origin || !place) return 0;
  return travelAllowance(distanceKm(origin, place), startTime ?? first.start, weather, rules.day).minutes;
}

function durationIssues(stops: Plan["stops"], minutes: number, available: number, firstLeg: number): CheckIssue[] {
  const lastEnd = stops[stops.length - 1].end;
  const startMin = clockMinutes(stops[0].start) - firstLeg;
  const from = formatClock(startMin);
  const span =
    firstLeg > 0 ? `leave ${from}, ${firstLeg} min to reach "${stops[0].title}", last stop ends ${lastEnd}` : `${from}–${lastEnd}`;
  const maxEnd = formatClock(Math.min(startMin + available, LAST_CLOCK_SLOT));
  if (minutes > available) {
    return [
      {
        severity: "error",
        message: `Plan spans ${minutes} min (${span}) but the user only has ${available} min. End the last stop by ${maxEnd} (trim ${minutes - available} min).`,
        user_message: `This plan takes ${minutes} min, more than the ${available} min you have.`,
      },
    ];
  }
  if (minutes < available - UNUSED_MINUTES_ALLOWED) {
    const shortfall = available - UNUSED_MINUTES_ALLOWED - minutes;
    if (startMin + available - UNUSED_MINUTES_ALLOWED > LAST_CLOCK_SLOT) {
      const startBy = formatClock(LAST_CLOCK_SLOT - Math.max(available - UNUSED_MINUTES_ALLOWED - firstLeg, SHORTEST_STOP_MINUTES));
      return [
        {
          severity: "error",
          message: `Plan spans ${minutes} min (${span}) but the user has ${available} min, and stops can't run past ${formatClock(LAST_CLOCK_SLOT)}. Start the first stop earlier, by ${startBy}, and fill the time (add at least ${shortfall} min).`,
          user_message: `This plan fills only ${minutes} of your ${available} min.`,
        },
      ];
    }
    const minEnd = formatClock(startMin + available - UNUSED_MINUTES_ALLOWED);
    return [
      {
        severity: "error",
        message: `Plan spans ${minutes} min (${span}) but the user has ${available} min. Extend stops so the last stop ends between ${minEnd} and ${maxEnd} (add at least ${shortfall} min).`,
        user_message: `This plan fills only ${minutes} of your ${available} min.`,
      },
    ];
  }
  return [];
}

const MAX_SHOWN_LINE = 300;

function clip(text: string): string {
  const characters = Array.from(text);
  return characters.length > MAX_SHOWN_LINE ? `${characters.slice(0, MAX_SHOWN_LINE - 1).join("")}…` : text;
}

export function toPlanCheck({ total_cost, total_minutes, issues }: PlanReview): PlanCheck {
  const lines = new Map<string, "error" | "warning">();
  for (const severity of ["error", "warning"] as const) {
    for (const issue of issues) {
      const line = clip(issue.user_message);
      if (issue.severity === severity && !lines.has(line)) lines.set(line, severity);
    }
  }
  return {
    total_cost,
    total_minutes,
    passed: !issues.some((issue) => issue.severity === "error"),
    issues: [...lines].slice(0, MAX_SHOWN_ISSUES).map(([message, severity]) => ({ severity, message })),
  };
}

export function moodForStopCount(mood: string, clarifications: { answer: string }[] = []): string {
  return clarifications.some((c) => PACE_OVERRIDE.test(c.answer)) ? "" : mood;
}

export function stopRange(availableMinutes: number, mood = ""): { min: number; max: number } {
  const min = Math.max(1, Math.ceil(availableMinutes / MAX_MINUTES_PER_STOP));
  const max = Math.max(min, Math.floor(availableMinutes / MIN_MINUTES_PER_STOP));
  if (min === max || !mood) return { min, max };
  if (LOW_ENERGY_MOOD.test(mood)) return { min, max: min };
  if (HIGH_ENERGY_MOOD.test(mood)) return { min: max, max };
  return { min, max };
}

function stopCountIssues(count: number, available: number, mood?: string): CheckIssue[] {
  const base = stopRange(available);
  const { min, max } = stopRange(available, mood);
  if (count >= min && count <= max) return [];
  const needed = min === max ? `${min}` : `${min} to ${max}`;
  const reason = min === max && base.min !== base.max ? " for this mood" : "";
  const fix = count < min ? "Add a stop." : "Merge or drop a stop.";
  return [
    {
      severity: "error",
      message: `Plan has ${count} stops but ${available} min${reason} needs ${needed}. ${fix}`,
      user_message: `This plan has ${count} ${count === 1 ? "stop" : "stops"}, but ${needed} would suit ${available} min better.`,
    },
  ];
}

/** When the first stop may start: from arrival to 30 min later, but never so late the day can't fit before 23:55. */
export function firstStopWindow(wanted: string, available: number, firstLeg = 0): { early: number; latest: number } {
  const early = Math.min(clockMinutes(wanted) + firstLeg, LAST_CLOCK_SLOT);
  const lastThatFits = LAST_CLOCK_SLOT - Math.max(available - UNUSED_MINUTES_ALLOWED - firstLeg, SHORTEST_STOP_MINUTES);
  const latest = Math.max(early, Math.min(early + START_WINDOW_MINUTES, LAST_CLOCK_SLOT, lastThatFits));
  return { early, latest };
}

function startIssues(first: Plan["stops"][number], wanted: string | undefined, firstLeg: number, available: number): CheckIssue[] {
  if (!wanted) return [];
  const { early, latest } = firstStopWindow(wanted, available, firstLeg);
  const actual = clockMinutes(first.start);
  if (actual >= early && actual <= latest) return [];
  const reason =
    firstLeg > 0
      ? `The user leaves around ${wanted} and needs ${firstLeg} min to reach "${first.title}".`
      : `The user wants to start around ${wanted}.`;
  return [
    {
      severity: "error",
      message: `${reason} Start the first stop between ${formatClock(early)} and ${formatClock(latest)}.`,
      user_message: `The first stop starts at ${first.start}, but you wanted to start around ${wanted}${firstLeg > 0 ? ` (plus ${firstLeg} min to get there)` : ""}.`,
    },
  ];
}

function todayIssues(first: Plan["stops"][number], notBefore: string | undefined, firstLeg: number): CheckIssue[] {
  if (!notBefore) return [];
  const earliest = roundUpToClockStep(clockMinutes(notBefore) + firstLeg);
  if (clockMinutes(first.start) >= earliest) return [];
  return [
    {
      severity: "error",
      message: `This plan is for today, so the first stop must start at ${formatClock(earliest)} or later, not ${first.start}.`,
      user_message: `The first stop starts at ${first.start}, too soon to get there today. ${formatClock(earliest)} or later works.`,
    },
  ];
}

function timelineIssues(stops: Plan["stops"]): CheckIssue[] {
  return stops.flatMap((stop, i) => {
    const issues: CheckIssue[] = [];
    const startMin = clockMinutes(stop.start);
    const endMin = clockMinutes(stop.end);
    if (startMin % CLOCK_STEP_MINUTES !== 0 || endMin % CLOCK_STEP_MINUTES !== 0) {
      const roundedStart = formatClock(roundToClockStep(startMin));
      const roundedEnd = formatClock(roundToClockStep(endMin));
      issues.push({
        severity: "error",
        message: `"${stop.title}" uses unrounded times (${stop.start}–${stop.end}). Round every start and end to 5 minutes (e.g. ${roundedStart}–${roundedEnd}).`,
        user_message: `"${stop.title}" has times that aren't rounded (${stop.start} to ${stop.end}).`,
      });
    }
    const length = endMin - startMin;
    if (-length > HALF_DAY_MINUTES) {
      issues.push({
        severity: "error",
        message: `"${stop.title}" runs past midnight (${stop.start} to ${stop.end}). Every stop must end by ${LAST_STOP_END} on the same day.`,
        user_message: `"${stop.title}" runs past midnight, and the last stop has to end by 11:55 PM.`,
      });
    } else if (length <= 0) {
      issues.push({
        severity: "error",
        message: `"${stop.title}" ends before it starts.`,
        user_message: `"${stop.title}" ends before it starts.`,
      });
    } else if (length < SHORTEST_STOP_MINUTES) {
      const deficit = SHORTEST_STOP_MINUTES - length;
      issues.push({
        severity: "error",
        message: `"${stop.title}" lasts only ${length} min (${stop.start}–${stop.end}). Give every stop at least ${SHORTEST_STOP_MINUTES} min — shorten earlier stops by at least ${deficit} min and shift later stops earlier so the plan still finishes on time.`,
        user_message: `"${stop.title}" is only ${length} min long, too short to enjoy.`,
      });
    }
    const previous = stops[i - 1];
    if (previous && clockMinutes(previous.end) - startMin > HALF_DAY_MINUTES) {
      issues.push({
        severity: "error",
        message: `"${stop.title}" starts at ${stop.start}, after midnight. Every stop must end by ${LAST_STOP_END} on the same day.`,
        user_message: `"${stop.title}" starts after midnight, and the last stop has to end by 11:55 PM.`,
      });
    } else if (previous && startMin < clockMinutes(previous.end)) {
      issues.push({
        severity: "error",
        message: `"${stop.title}" starts before "${previous.title}" ends.`,
        user_message: `"${stop.title}" starts before "${previous.title}" ends.`,
      });
    }
    return issues;
  });
}

function placeIssues(stops: Plan["stops"], places: Rules["places"], day: Weekday, excluded: ReadonlySet<string> = new Set()): CheckIssue[] {
  const seen = new Set<string>();
  return stops.flatMap((stop) => {
    if (!stop.place_id) return [];
    if (!places.has(stop.place_id)) {
      return [
        {
          severity: "error",
          message: `"${stop.title}" uses unknown place_id "${stop.place_id}". Only use ids returned by search_places.`,
          user_message: `We couldn't confirm the place for "${stop.title}" on the map.`,
        },
      ];
    }
    if (excluded.has(stop.place_id)) {
      const name = places.get(stop.place_id)?.name ?? stop.place_id;
      return [
        {
          severity: "error",
          message: `"${stop.title}" uses ${name}, which the user asked to swap out. Pick a different place.`,
          user_message: `${name} is back in this plan, though you asked to swap it out.`,
        },
      ];
    }
    if (seen.has(stop.place_id)) {
      const name = places.get(stop.place_id)?.name ?? stop.place_id;
      return [
        {
          severity: "error",
          message: `"${stop.title}" repeats ${name} (${stop.place_id}). Use each place at most once.`,
          user_message: `${name} appears more than once in this plan.`,
        },
      ];
    }
    seen.add(stop.place_id);
    const place = places.get(stop.place_id);
    const hours = place?.details.opening_hours;
    const status = openStatus(hours, day, clockMinutes(stop.start), clockMinutes(stop.end));
    if (status === "closed") {
      return [
        {
          severity: "error",
          message: `"${stop.title}" (${place?.name}) is closed on ${nameOfDay(day)} ${stop.start}-${stop.end} (hours: ${hours}). Move it to an open slot or pick another place.`,
          user_message: `${place?.name} looks closed from ${stop.start} to ${stop.end}.`,
        },
      ];
    }
    if (status === "partial") {
      return [
        {
          severity: "error",
          message: `"${stop.title}" (${place?.name}) is only open for part of ${stop.start}-${stop.end} on ${nameOfDay(day)} (hours: ${hours}). Fit the stop inside its hours.`,
          user_message: `${place?.name} is open for only part of ${stop.start} to ${stop.end}.`,
        },
      ];
    }
    return [];
  });
}

function travelIssues(stops: Plan["stops"], { places, mood = "", interests = [], weather = [], day }: Rules): CheckIssue[] {
  const walkable = LOW_ENERGY_MOOD.test(mood) || WALK_INTEREST.test(interests.join(" "));
  const maxHopKm = walkable ? WALKABLE_MAX_HOP_KM : DEFAULT_MAX_HOP_KM;
  return stops.slice(1).flatMap((stop, i) => {
    const previous = stops[i];
    const from = previous.place_id && places.get(previous.place_id);
    const to = stop.place_id && places.get(stop.place_id);
    if (!from || !to || from === to) return [];
    const km = distanceKm(from, to);
    if (km > maxHopKm) {
      return [
        {
          severity: "error",
          message: `"${previous.title}" (${from.name}) and "${stop.title}" (${to.name}) are ${km.toFixed(1)} km apart — too spread out. Call search_places near ${from.name} (lat ${from.lat.toFixed(4)}, lon ${from.lon.toFixed(4)}, radius_km: 1.5) to pick a stop in the same walkable neighborhood.`,
          user_message: `${from.name} and ${to.name} are ${km.toFixed(1)} km apart, which is a long trip between stops.`,
        },
      ];
    }
    const { minutes: needed, trafficNote } = travelAllowance(km, previous.end, weather, day);
    const gap = clockMinutes(stop.start) - clockMinutes(previous.end);
    if (gap >= needed) return [];
    const earliest = formatClock(clockMinutes(previous.end) + needed);
    return [
      {
        severity: "error",
        message: `Only ${gap} min to get from "${previous.title}" to "${stop.title}" (${km.toFixed(1)} km${trafficNote}). Allow ${needed} min: start "${stop.title}" at ${earliest} or later.`,
        user_message:
          gap > 0
            ? `There are only ${gap} min to get from "${previous.title}" to "${stop.title}", and the trip needs about ${needed} min.`
            : `There's no time to get from "${previous.title}" to "${stop.title}", and the trip needs about ${needed} min.`,
      },
    ];
  });
}

function travelAllowance(
  km: number,
  departAt: string,
  weather: HourForecast[],
  day: Weekday,
): { minutes: number; trafficNote: string } {
  const ride = estimateRideTraffic({ day, km, departAt, rainChancePct: rainChanceAt(weather, departAt) });
  const walkMin = Math.ceil(km * WALK_MINUTES_PER_KM);
  const trafficMin = (km <= WALK_ONLY_KM ? walkMin : Math.min(walkMin, ride.minutes)) + TRAFFIC_BUFFER_MINUTES;
  const baseline = TRAVEL_BUFFER_MINUTES + km * CITY_MINUTES_PER_KM;
  return {
    minutes: roundUpToClockStep(Math.max(baseline, trafficMin)),
    trafficNote: trafficMin > baseline ? `, ${ride.label.toLowerCase()}` : "",
  };
}

const roundUpToClockStep = (minutes: number) => Math.ceil(minutes / CLOCK_STEP_MINUTES) * CLOCK_STEP_MINUTES;
const roundToClockStep = (minutes: number) => Math.min(LAST_CLOCK_SLOT, Math.round(minutes / CLOCK_STEP_MINUTES) * CLOCK_STEP_MINUTES);

function constraintIssues(stops: Plan["stops"], { places, constraints, diet: picked }: Rules): CheckIssue[] {
  const wanted = constraints.join(" ").toLowerCase();
  const diet = resolveDiet(picked, constraints);
  const rule = diet ? dietTag(diet) : undefined;
  return stops.flatMap((stop) => {
    const place = stop.place_id ? places.get(stop.place_id) : undefined;
    if (!place) return [];
    const issues: CheckIssue[] = [];
    if (wanted.includes("wheelchair")) {
      if (place.details.wheelchair === "no") {
        issues.push({
          severity: "error",
          message: `"${stop.title}": ${place.name} is tagged wheelchair=no (not wheelchair accessible). Pick an accessible place instead.`,
          user_message: `${place.name} is listed as not wheelchair accessible.`,
        });
      } else if (place.details.wheelchair !== "yes" && !/check ahead/i.test(stop.why)) {
        issues.push({
          severity: "error",
          message: `"${stop.title}": ${place.name} is not tagged wheelchair accessible. Say "check ahead" in its why.`,
          user_message: `${place.name} isn't listed as wheelchair accessible. Check ahead before you go.`,
        });
      }
    }
    if (rule && FOOD_CATEGORIES.has(place.category)) {
      if (rule.strict === "vegan" && place.details["diet:vegan"] === "no") {
        issues.push({
          severity: "error",
          message: `"${stop.title}": ${place.name} is tagged diet:vegan=no. Pick a vegan-friendly place instead.`,
          user_message: `${place.name} is listed as having no vegan food.`,
        });
      } else if (place.details["diet:vegetarian"] === "no") {
        issues.push({
          severity: "error",
          message: `"${stop.title}": ${place.name} is tagged diet:vegetarian=no. Pick a ${rule.label}-friendly place instead.`,
          user_message: `${place.name} is listed as having no vegetarian food.`,
        });
      } else if (!CONFIRMED.has(place.details[rule.tag]) && !/check/i.test(stop.why)) {
        issues.push({
          severity: "error",
          message: `"${stop.title}": ${place.name} is not tagged ${rule.tag}. Say "check the menu" in its why.`,
          user_message: `${place.name} isn't listed as ${rule.label}-friendly. Check the menu before you go.`,
        });
      }
    }
    return issues;
  });
}

function rainIssues(stops: Plan["stops"], { places, weather = [] }: Rules): CheckIssue[] {
  return stops.flatMap((stop) => {
    const place = stop.place_id ? places.get(stop.place_id) : undefined;
    if (!place || !OUTDOOR_CATEGORIES.has(place.category)) return [];
    const wet = hoursDuring(weather, stop.start, stop.end).find((hour) => hour.rain_chance_pct >= LIKELY_RAIN_PCT);
    if (!wet) return [];
    return [
      {
        severity: "error",
        message: `"${stop.title}" at ${place.name} is outdoors while rain is likely (${wet.rain_chance_pct}% at ${wet.time}). Move it to a dry hour or pick an indoor place.`,
        user_message: `${place.name} is outdoors, and rain is likely (${wet.rain_chance_pct}% at ${wet.time}).`,
      },
    ];
  });
}

function entryIssues(stops: Plan["stops"], places: Rules["places"]): CheckIssue[] {
  return stops.flatMap((stop) => {
    const place = stop.place_id ? places.get(stop.place_id) : undefined;
    if (!place) return [];
    const { fee, charge, opening_hours: hours = "", reservation } = place.details;
    const issues: CheckIssue[] = [];
    const feeValue = fee?.trim().toLowerCase();
    const feeKnown = Boolean(feeValue) && feeValue !== "unknown";
    const freeByTag = feeKnown ? FREE_FEES.has(feeValue ?? "") : FREE_CHARGE.test(charge?.trim() ?? "");
    const chargeValue = charge?.trim() ?? "";
    const chargeFree = FREE_CHARGE.test(chargeValue);
    const tagged = feeKnown ? !freeByTag : Boolean(chargeValue) && !chargeFree;
    if (stop.estimated_cost === 0 && tagged) {
      issues.push({
        severity: "error",
        message: `"${stop.title}": ${place.name} is tagged as charging entry (${fee ? `fee=${fee}` : `charge=${charge}`}), but estimated_cost is 0. Add the adult ticket price to cost_breakdown.`,
        user_message: `${place.name} charges for entry, but this plan lists it as free.`,
      });
    } else if (stop.estimated_cost === 0 && USUALLY_PAID.has(place.category) && !freeByTag) {
      issues.push(
        SAYS_FREE.test(stop.why)
          ? {
              severity: "warning",
              message: `"${stop.title}": ${place.name} is listed as free without a tag confirming it.`,
              user_message: `${place.name} is listed as free. Entry may cost money, so check before you go.`,
            }
          : {
              severity: "error",
              message: `"${stop.title}": ${place.name} is a ${place.category.replace(/_/g, " ")}, which usually charges entry, but estimated_cost is 0. Add the adult ticket price, or say "free entry" in its why only if entry really is free.`,
              user_message: `${place.name} usually charges for entry, but this plan lists it as free.`,
            },
      );
    }
    const booked = SAYS_BOOK.test(stop.why) && !SAYS_NO_BOOKING.test(stop.why);
    if (byAppointmentOnly(hours)) {
      issues.push(
        booked
          ? {
              severity: "warning",
              message: `"${stop.title}": ${place.name} opens only by appointment.`,
              user_message: `${place.name} opens only by appointment. Book before you go.`,
            }
          : {
              severity: "error",
              message: `"${stop.title}": ${place.name} opens only by appointment (hours: ${hours}). Pick a walk-in place, or say "book ahead" in its why.`,
              user_message: `${place.name} opens only by appointment.`,
            },
      );
    } else if (reservation && BOOKING_NEEDED.has(reservation.trim().toLowerCase())) {
      issues.push(
        booked
          ? {
              severity: "warning",
              message: `"${stop.title}": ${place.name} needs a booking.`,
              user_message: `${place.name} needs a booking. Book before you go.`,
            }
          : {
              severity: "error",
              message: `"${stop.title}": ${place.name} needs a booking (reservation=${reservation}). Say "book ahead" in its why.`,
              user_message: `${place.name} needs a booking.`,
            },
      );
    }
    return issues;
  });
}
