"use client";

import { useEffect, useMemo, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import { type Leg, type Route, walkingRoute } from "@/lib/data/route";
import type { Weather } from "@/lib/data/weather";
import type { Place, Plan, PlanCheck } from "@/lib/domain";
import type { TrafficLevel } from "@/lib/intelligence/traffic";
import { type TravelOption, travelOptions } from "@/lib/intelligence/travel-modes";
import { clockMinutes, formatClock } from "@/lib/time";
import { hoursDuring, type StopForecast, stopForecast } from "@/lib/weather-advice";
import { type MapStop, RouteMap } from "./route-map";

type PlanStop = Plan["stops"][number];

export interface StopFeedback {
  stop: PlanStop;
  place?: Place;
  reason: string;
}

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

interface Props {
  result: PlanEvent;
  budget: number;
  city?: string;
  onFeedback(feedback: StopFeedback): void;
}

const TIMELINE_GRID = "grid grid-cols-[5rem_1fr] gap-4 sm:grid-cols-[6.25rem_1fr]";

const SEGMENT_COLORS = [
  "bg-marigold",
  "bg-park",
  "bg-[#d47a44]",
  "bg-[#3b6e8c]",
  "bg-[#8b6d52]",
  "bg-[#6d8c52]",
];

export function PlanView({ result, budget, city, onFeedback }: Props) {
  const { plan, check, places, weather, start, country_code: countryCode } = result;
  const mapStops = useMemo(
    () =>
      plan.stops.flatMap((stop): MapStop[] =>
        places[stop.place_id ?? ""] ? [{ stop, place: places[stop.place_id ?? ""] }] : [],
      ),
    [plan, places],
  );
  const routeKey = useMemo(
    () => mapStops.map(({ place }) => `${place.id}:${place.lat},${place.lon}`).join("|"),
    [mapStops],
  );
  const [loadedRoute, setLoadedRoute] = useState<{ key: string; route: Route }>();
  const route = loadedRoute?.key === routeKey ? loadedRoute.route : undefined;

  useEffect(() => {
    if (mapStops.length === 0) return;
    let cancelled = false;
    walkingRoute(mapStops.map(({ place }) => place)).then((found) => {
      if (!cancelled) setLoadedRoute({ key: routeKey, route: found });
    });
    return () => {
      cancelled = true;
    };
  }, [mapStops, routeKey]);

  const firstPlace = places[plan.stops[0].place_id ?? ""];
  const startKey = start && firstPlace ? `${start.lat},${start.lon}>${firstPlace.id}` : "";
  const [loadedStartLeg, setLoadedStartLeg] = useState<{ key: string; leg: Leg }>();
  const startLeg = loadedStartLeg?.key === startKey ? loadedStartLeg.leg : undefined;

  useEffect(() => {
    if (!start || !firstPlace) return;
    let cancelled = false;
    walkingRoute([start, firstPlace]).then((found) => {
      if (!cancelled && found.legs[0]) setLoadedStartLeg({ key: startKey, leg: found.legs[0] });
    });
    return () => {
      cancelled = true;
    };
  }, [start, firstPlace, startKey]);

  const legBetween = (previous: PlanStop, next: PlanStop) => {
    const i = mapStops.findIndex(({ stop }) => stop === previous);
    return i >= 0 && mapStops[i + 1]?.stop === next ? route?.legs[i] : undefined;
  };

  const spentShare = budget > 0 ? Math.min(100, Math.round((check.total_cost / budget) * 100)) : 0;
  const delta = budget - check.total_cost;
  const overBudget = budget > 0 && check.total_cost > budget;
  const externalMap = mapStops.length > 0 ? mapsLink(mapStops, city) : undefined;

  return (
    <article className="animate-fade-up overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-[0_14px_42px_rgb(26_40_54/0.07)]">
      <header className="bg-gradient-to-br from-amber-wash/80 via-paper to-paper p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Your Saturday itinerary</p>
        <h2 className="mt-1.5 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          {plan.headline}
        </h2>
        <p className="mt-3 max-w-prose text-[0.98rem] leading-relaxed text-ink-soft">{plan.summary}</p>
      </header>

      <div className="border-y border-ink/10 bg-haze/55">
        <dl className="grid grid-cols-1 divide-y divide-ink/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Stat
            label="Estimated spend"
            value={`${check.total_cost} / ${budget}`}
            detail={
              budget > 0
                ? overBudget
                  ? `${Math.abs(delta)} over budget`
                  : delta === 0
                    ? "Exact budget fit"
                    : `${delta} under budget`
                : undefined
            }
            detailTone={overBudget ? "brick" : "park"}
          >
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden>
              <div
                className={`h-full rounded-full transition-all duration-300 ${overBudget ? "bg-brick" : "bg-park"}`}
                style={{ width: `${spentShare}%` }}
              />
            </div>
          </Stat>
          <Stat
            label="Duration"
            value={`${Math.floor(check.total_minutes / 60)}h ${check.total_minutes % 60}m`}
            detail={`${plan.stops.length} ${plan.stops.length === 1 ? "stop" : "stops"}`}
          />
          <Stat
            label="Getting around"
            value={plan.travel_cost === 0 ? "Free" : String(plan.travel_cost)}
            detail={plan.travel_breakdown}
          />
        </dl>

        <BudgetProof plan={plan} check={check} budget={budget} places={places} />
      </div>

      <div className="p-6 sm:p-8">
        {check.issues.length > 0 && (
          <ul className="mb-6 space-y-2">
            {check.issues.map((issue) => (
              <li
                key={issue.message}
                className={`rounded-xl border px-4 py-2.5 text-sm ${
                  issue.severity === "error"
                    ? "border-brick/25 bg-brick/8 text-brick"
                    : "border-marigold/40 bg-amber-wash text-ink"
                }`}
              >
                {issue.message}
              </li>
            ))}
          </ul>
        )}

        <ol>
          {plan.stops.map((stop, i) => (
            <li key={`${i}-${stop.start}-${stop.title}`}>
              {i === 0 && start && startLeg && (
                <StartHop label={start.label} first={stop} leg={startLeg} weather={weather} countryCode={countryCode} />
              )}
              {i > 0 && (
                <Hop
                  previous={plan.stops[i - 1]}
                  next={stop}
                  leg={legBetween(plan.stops[i - 1], stop)}
                  weather={weather}
                  countryCode={countryCode}
                />
              )}
              <Stop
                number={i + 1}
                stop={stop}
                place={places[stop.place_id ?? ""]}
                city={city}
                forecast={weather && stopForecast(weather, stop.start, stop.end)}
                onFeedback={onFeedback}
              />
            </li>
          ))}
        </ol>

        {mapStops.length > 0 && externalMap && (
          <section className="mt-8 border-t border-ink/8 pt-7">
            <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold tracking-tight">Your stops on the map</h3>
                <p className="text-sm text-ink-soft">
                  Click any pin for photos, local tips, menu &amp; costs, and the walk to the next stop.
                </p>
              </div>
              <a
                className="text-sm font-medium text-ink underline decoration-marigold decoration-2 underline-offset-3 transition-colors hover:decoration-ink"
                href={externalMap.href}
                target="_blank"
                rel="noreferrer"
              >
                {externalMap.label}
              </a>
            </div>
            {route ? (
              <RouteMap stops={mapStops} route={route} city={city} />
            ) : (
              <div className="h-96 rounded-xl border border-ink/10 bg-haze motion-safe:animate-pulse" />
            )}
          </section>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {plan.tradeoffs.length > 0 && (
            <section className="rounded-xl border border-ink/10 bg-white/80 p-5">
              <h3 className="font-display text-base font-semibold tracking-tight">Trade-offs I made</h3>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
                {plan.tradeoffs.map((tradeoff) => (
                  <li key={tradeoff} className="text-ink">
                    {tradeoff}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="rounded-xl border border-ink/8 bg-haze/75 p-5">
            <h3 className="font-display text-base font-semibold tracking-tight">If plans change</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink">{plan.backup_plan}</p>
          </section>
        </div>
      </div>
    </article>
  );
}

function BudgetProof({
  plan,
  check,
  budget,
  places,
}: {
  plan: Plan;
  check: PlanCheck;
  budget: number;
  places: Record<string, Place>;
}) {
  const scale = Math.max(budget, check.total_cost, 1);
  const remaining = Math.max(0, budget - check.total_cost);
  const overBudget = budget > 0 && check.total_cost > budget;

  const segments = [
    ...plan.stops.map((stop, i) => ({
      key: `stop-${i}`,
      label: `Stop ${i + 1}`,
      amount: stop.estimated_cost,
      color: SEGMENT_COLORS[i % SEGMENT_COLORS.length],
    })),
    ...(plan.travel_cost > 0
      ? [{ key: "travel", label: "Transport", amount: plan.travel_cost, color: "bg-ink-soft/75" }]
      : []),
  ].filter((segment) => segment.amount > 0);

  return (
    <details open className="group border-t border-ink/10 bg-paper/75">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm select-none hover:bg-amber-wash/50 sm:px-8">
        <span className="flex items-center gap-2 font-display font-semibold text-ink">
          <span aria-hidden className="size-2 rounded-full bg-park" />
          How this budget adds up
        </span>
        <span className="flex items-center gap-2.5 text-xs text-ink-soft">
          <span className="tabular-nums">
            {plan.stops.length} {plan.stops.length === 1 ? "stop" : "stops"} + travel ={" "}
            <strong className="font-semibold text-ink">{check.total_cost}</strong>
          </span>
          <span
            aria-hidden
            className="text-base leading-none text-ink-soft transition-transform duration-200 group-open:rotate-90"
          >
            ›
          </span>
        </span>
      </summary>

      <div className="border-t border-ink/8 bg-white/80 px-4 py-4 sm:px-8">
        {segments.length > 0 && (
          <div className="mb-4">
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-ink/8"
              role="img"
              aria-label={`Cost split across ${segments.map((s) => `${s.label} ${s.amount}`).join(", ")} out of ${budget}`}
            >
              {segments.map((segment) => (
                <div
                  key={segment.key}
                  className={`${segment.color} h-full border-r border-white/60 last:border-r-0`}
                  style={{ width: `${(segment.amount / scale) * 100}%` }}
                  title={`${segment.label}: ${segment.amount}`}
                />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-ink-soft">
              {segments.map((segment) => (
                <span key={segment.key} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden className={`size-2 rounded-full ${segment.color}`} />
                  {segment.label}: {segment.amount}
                </span>
              ))}
              {remaining > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden className="size-2 rounded-full bg-ink/15" />
                  Unspent: {remaining}
                </span>
              )}
            </div>
          </div>
        )}

        <ul className="divide-y divide-ink/8 text-sm">
          {plan.stops.map((stop, i) => {
            const venue = places[stop.place_id ?? ""]?.name;
            const breakdown = stop.cost_breakdown ?? [];
            return (
              <li key={`${i}-${stop.title}`} className="flex items-start justify-between gap-4 py-2.5 first:pt-0">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-haze font-display text-[11px] font-bold text-ink">
                      {i + 1}
                    </span>
                    {stop.title}
                    {venue && <span className="font-normal text-ink-soft"> · {venue}</span>}
                  </p>
                  {breakdown.length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-6 text-xs text-ink-soft">
                      {breakdown.map((entry, idx) => (
                        <span key={`${entry.item}-${idx}`} className="tabular-nums">
                          {entry.item} ({entry.amount === 0 ? "Free" : entry.amount})
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-medium tabular-nums text-ink">
                  {stop.estimated_cost === 0 ? "Free" : stop.estimated_cost}
                </span>
              </li>
            );
          })}

          <li className="flex items-start justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="font-medium text-ink">Getting around</p>
              {plan.travel_breakdown && <p className="mt-0.5 text-xs text-ink-soft">{plan.travel_breakdown}</p>}
            </div>
            <span className="shrink-0 font-medium tabular-nums text-ink">
              {plan.travel_cost === 0 ? "Free" : plan.travel_cost}
            </span>
          </li>
        </ul>

        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t border-ink/15 pt-2.5 text-sm">
          <span className="font-display font-semibold text-ink">Total estimated vs. budget</span>
          <span className="tabular-nums">
            <strong className={`font-display text-base font-bold ${overBudget ? "text-brick" : "text-park"}`}>
              {check.total_cost}
            </strong>
            <span className="text-ink-soft"> / {budget}</span>
            {budget > 0 && (
              <span className={`ml-2 text-xs font-medium ${overBudget ? "text-brick" : "text-park"}`}>
                ({overBudget ? `${check.total_cost - budget} over` : `${remaining} left`})
              </span>
            )}
          </span>
        </div>

        {plan.budget_note && (
          <p className="mt-3 rounded-lg bg-haze/70 px-3 py-2 text-xs leading-relaxed text-ink-soft">
            <strong className="font-semibold text-ink">Estimate note:</strong> {plan.budget_note}
          </p>
        )}
      </div>
    </details>
  );
}

export function PlanSkeleton() {
  return (
    <div
      aria-hidden
      className="space-y-5 rounded-2xl border border-ink/10 bg-paper p-6 shadow-xs motion-safe:animate-pulse sm:p-8"
    >
      <div className="space-y-2.5">
        <div className="h-3 w-32 rounded bg-sand" />
        <div className="h-8 w-2/3 rounded-lg bg-sand" />
        <div className="h-4 w-full rounded bg-haze" />
        <div className="h-4 w-4/5 rounded bg-haze" />
      </div>
      <div className="grid grid-cols-3 gap-3 rounded-xl bg-haze/70 p-4">
        <div className="h-10 rounded bg-sand/70" />
        <div className="h-10 rounded bg-sand/70" />
        <div className="h-10 rounded bg-sand/70" />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-4 pt-3">
          <div className="h-10 w-20 rounded-xl bg-marigold/25" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-1/2 rounded bg-sand" />
            <div className="h-4 w-3/4 rounded bg-haze" />
            <div className="h-12 w-full rounded-xl bg-amber-wash/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Stat({
  label,
  value,
  detail,
  detailTone,
  children,
}: {
  label: string;
  value: string;
  detail?: string;
  detailTone?: "park" | "brick";
  children?: React.ReactNode;
}) {
  const detailClass =
    detailTone === "brick" ? "text-brick" : detailTone === "park" ? "text-park" : "text-ink-soft";
  return (
    <div className="px-4 py-4 sm:px-6 lg:px-7">
      <dt className="text-xs font-medium text-ink-soft">{label}</dt>
      <dd className="mt-0.5 font-display text-xl font-bold tabular-nums tracking-tight sm:text-2xl">{value}</dd>
      {children}
      {detail && <p className={`mt-1 truncate text-xs font-medium ${detailClass}`}>{detail}</p>}
    </div>
  );
}

function placeMapsUrl(place: Place, city?: string): string {
  const parts = [place.name, place.address, city]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  const unique = parts.filter(
    (part, i) => parts.findIndex((p) => p.toLowerCase() === part.toLowerCase()) === i,
  );
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(unique.join(", ") || `${place.lat},${place.lon}`)}`;
}

function mapsLink(stops: MapStop[], city?: string): { href: string; label: string } {
  if (stops.length === 1) {
    return {
      href: placeMapsUrl(stops[0].place, city),
      label: "Open stop in Google Maps",
    };
  }
  const at = ({ place }: MapStop) => `${place.lat},${place.lon}`;
  const params = new URLSearchParams({ api: "1", origin: at(stops[0]), destination: at(stops[stops.length - 1]) });
  if (stops.length > 2) params.set("waypoints", stops.slice(1, -1).map(at).join("|"));
  return {
    href: `https://www.google.com/maps/dir/?${params}`,
    label: "Open route in Google Maps",
  };
}

interface StopProps {
  number: number;
  stop: PlanStop;
  place?: Place;
  city?: string;
  forecast?: StopForecast;
  onFeedback(feedback: StopFeedback): void;
}

const FORECAST_STYLE: Record<StopForecast["tone"], string> = {
  rain: "bg-sky-100/90 text-sky-900 border-sky-200",
  showers: "bg-sky-50 text-sky-800 border-sky-200/70",
  dry: "bg-haze text-ink-soft border-ink/10",
  sunset: "bg-amber-wash text-ink border-marigold/40",
};

function Stop({ number, stop, place, city, forecast, onFeedback }: StopProps) {
  const breakdown = stop.cost_breakdown ?? [];
  const mustTry = (stop.must_try ?? []).map((item) => item.trim()).filter(Boolean);
  const famousFor = stop.famous_for?.trim();
  const hasInsiderTips = Boolean(famousFor) || mustTry.length > 0;
  const facts = place ? extractPlaceFacts(place.details) : [];
  const address = place?.address?.trim();
  const showAddress = Boolean(address && address.toLowerCase() !== place?.name.trim().toLowerCase());

  return (
    <div className={TIMELINE_GRID}>
      <div className="pt-0.5 text-right">
        <span className="inline-block rounded-xl bg-marigold px-2.5 py-1 font-display text-base font-bold tabular-nums text-ink shadow-2xs sm:text-lg">
          {stop.start}
        </span>
        <p className="mt-1 text-xs tabular-nums text-ink-soft">until {stop.end}</p>
      </div>

      <div className="relative border-l-2 border-ink/15 pb-3 pl-5">
        <span
          aria-hidden
          className="absolute -left-[5px] top-3 size-2 rounded-full bg-marigold ring-4 ring-paper"
        />

        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h4 className="font-display text-lg font-semibold tracking-tight sm:text-xl">
            <span className="mr-1.5 text-sm font-medium text-ink-soft">#{number}</span>
            {stop.title}
          </h4>
          <span className="rounded-full bg-haze px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink">
            {stop.estimated_cost === 0 ? "Free" : `~${stop.estimated_cost}`}
          </span>
        </div>

        <p className="mt-0.5 text-sm text-ink-soft">
          {place ? (
            <>
              <span className="font-medium text-ink/90">{place.name}</span> · {place.category.replaceAll("_", " ")}
              {showAddress && <> · {address}</>} ·{" "}
              <a
                className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-2 transition-colors hover:decoration-ink"
                href={placeMapsUrl(place, city)}
                target="_blank"
                rel="noreferrer"
              >
                Open in Maps
              </a>
            </>
          ) : (
            "General idea, no verified venue"
          )}
        </p>

        {breakdown.length > 0 && (
          <ul
            aria-label="Itemized cost estimate"
            className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-soft"
          >
            {breakdown.map((entry, idx) => (
              <li
                key={`${entry.item}-${idx}`}
                className="rounded-md border border-ink/10 bg-white px-2 py-0.5 tabular-nums"
              >
                {entry.item} · <strong className="font-semibold text-ink">{entry.amount === 0 ? "Free" : entry.amount}</strong>
              </li>
            ))}
          </ul>
        )}

        {(forecast || facts.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {forecast && (
              <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${FORECAST_STYLE[forecast.tone]}`}>
                Forecast: {forecast.text}
              </span>
            )}
            {facts.length > 0 && <PlaceFacts facts={facts} />}
          </div>
        )}

        <p className="mt-2.5 text-[0.94rem] leading-relaxed text-ink/95">{stop.why}</p>

        {hasInsiderTips && (
          <div className="mt-3 space-y-2 rounded-xl border border-marigold/30 bg-amber-wash/75 px-3.5 py-3 text-sm">
            {famousFor && (
              <p className="leading-relaxed text-ink">
                <span className="mr-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Known for</span>
                {famousFor}
              </p>
            )}
            {mustTry.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">What to try</span>
                {mustTry.map((item, idx) => (
                  <span
                    key={`${item}-${idx}`}
                    className="rounded-full border border-marigold/40 bg-marigold/20 px-2.5 py-0.5 text-xs font-medium text-ink"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <NotForMe onSubmit={(reason) => onFeedback({ stop, place, reason })} />
      </div>
    </div>
  );
}

const VEGETARIAN: Record<string, string> = { only: "Vegetarian only", yes: "Vegetarian options" };
const VEGAN: Record<string, string> = { only: "Vegan only", yes: "Vegan options" };
const WHEELCHAIR: Record<string, string> = { yes: "Wheelchair accessible", limited: "Limited wheelchair access" };

const FACT_LABELS: Record<string, (value: string) => string | undefined> = {
  "diet:vegetarian": (v) => VEGETARIAN[v.trim().toLowerCase()],
  "diet:vegan": (v) => VEGAN[v.trim().toLowerCase()],
  cuisine: (v) => v.replaceAll(";", ", ").replaceAll("_", " "),
  opening_hours: (v) => `Hours: ${v}`,
  wheelchair: (v) => WHEELCHAIR[v.trim().toLowerCase()],
};

function extractPlaceFacts(details: Record<string, string>): string[] {
  return Object.entries(details).flatMap(([key, value]) => FACT_LABELS[key]?.(value) ?? []);
}

function PlaceFacts({ facts }: { facts: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="From OpenStreetMap">
      {facts.map((fact) => (
        <li key={fact} className="rounded-full border border-park/20 bg-park/8 px-2.5 py-0.5 font-medium text-park">
          {fact}
        </li>
      ))}
    </ul>
  );
}

function NotForMe({ onSubmit }: { onSubmit(reason: string): void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2.5 text-xs font-medium text-ink-soft underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink"
      >
        Not for me
      </button>
    );
  }
  return (
    <form
      className="mt-2.5 flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = reason.trim();
        setOpen(false);
        setReason("");
        onSubmit(trimmed);
      }}
    >
      <input
        autoFocus
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="What didn't you like? (optional)"
        aria-label="What didn't you like about this stop?"
        className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-3 py-1.5 text-sm placeholder:text-ink-soft/45 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-marigold/50"
      />
      <button
        type="submit"
        className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink/90"
      >
        Replace it
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setReason("");
        }}
        className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:text-ink"
      >
        Cancel
      </button>
    </form>
  );
}

const TRAFFIC_STYLE: Record<TrafficLevel, string> = {
  light: "border-park/25 bg-park/8 text-park",
  moderate: "border-marigold/45 bg-amber-wash text-ink",
  heavy: "border-brick/25 bg-brick/8 text-brick",
};

const EASY_WALK_KM = 1.2;

function maxRainChance(weather: Weather | undefined, from: string, to: string): number | undefined {
  if (!weather) return undefined;
  const windowEnd = clockMinutes(to) > clockMinutes(from) ? to : formatClock(clockMinutes(from) + 1);
  const during = hoursDuring(weather.hours, from, windowEnd);
  return during.length > 0 ? Math.max(...during.map((hour) => hour.rain_chance_pct)) : undefined;
}

function suggestedOption(options: TravelOption[], km: number, gap?: number): TravelOption {
  const walk = options[0];
  if (km <= EASY_WALK_KM && (gap === undefined || walk.minutes <= gap)) return walk;
  const rides = options.slice(1).sort((a, b) => a.minutes - b.minutes);
  return rides.find((ride) => gap === undefined || ride.minutes <= gap) ?? rides[0];
}

function TravelLine({
  heading,
  leg,
  departAt,
  gap,
  rainChancePct,
  countryCode,
  suffix,
}: {
  heading: string;
  leg: Leg;
  departAt: string;
  gap?: number;
  rainChancePct?: number;
  countryCode?: string;
  suffix?(suggested: TravelOption): string;
}) {
  const { options, traffic } = travelOptions({
    km: leg.km,
    walkMinutes: leg.minutes,
    baseDriveMinutes: leg.driveMinutes,
    departAt,
    rainChancePct,
    countryCode,
  });
  const suggested = suggestedOption(options, leg.km, gap);

  return (
    <div className={TIMELINE_GRID}>
      <span aria-hidden />
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-l-2 border-dashed border-ink/20 py-3 pl-5 text-xs font-medium text-ink-soft">
        <span className="tabular-nums">{heading}</span>
        <span aria-hidden>·</span>
        <span className="tabular-nums">{leg.km} km</span>
        {options.map((option) => (
          <span key={option.mode} className="flex items-center gap-1.5">
            <span aria-hidden>·</span>
            <span className={option === suggested ? "font-semibold text-ink tabular-nums" : "tabular-nums"}>
              {option.label} {option.minutes} min
            </span>
          </span>
        ))}
        {suffix && <span className="font-semibold text-ink">{suffix(suggested)}</span>}
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight ${TRAFFIC_STYLE[traffic.level]}`}
        >
          {traffic.label}
        </span>
      </div>
    </div>
  );
}

function Hop({
  previous,
  next,
  leg,
  weather,
  countryCode,
}: {
  previous: PlanStop;
  next: PlanStop;
  leg?: Leg;
  weather?: Weather;
  countryCode?: string;
}) {
  const heading = `Travel ${previous.end}–${next.start}`;
  if (!leg || leg.km <= 0) {
    return (
      <div className={TIMELINE_GRID}>
        <span aria-hidden />
        <div className="border-l-2 border-dashed border-ink/20 py-3 pl-5 text-xs font-medium text-ink-soft tabular-nums">
          {heading}
        </div>
      </div>
    );
  }
  return (
    <TravelLine
      heading={heading}
      leg={leg}
      departAt={previous.end}
      gap={clockMinutes(next.start) - clockMinutes(previous.end)}
      rainChancePct={maxRainChance(weather, previous.end, next.start)}
      countryCode={countryCode}
    />
  );
}

function StartHop({
  label,
  first,
  leg,
  weather,
  countryCode,
}: {
  label: string;
  first: PlanStop;
  leg: Leg;
  weather?: Weather;
  countryCode?: string;
}) {
  const leaveBy = (option: TravelOption) =>
    `· leave by ${formatClock(Math.floor((clockMinutes(first.start) - option.minutes) / 5) * 5)}`;
  return (
    <TravelLine
      heading={`From ${label}`}
      leg={leg}
      departAt={first.start}
      rainChancePct={maxRainChance(weather, first.start, first.end)}
      countryCode={countryCode}
      suffix={leaveBy}
    />
  );
}
