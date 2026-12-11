"use client";

import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import { type Leg, type Route, walkingRoute } from "@/lib/data/route";
import type { Weather } from "@/lib/data/weather";
import type { Place, Plan, PlanCheck } from "@/lib/domain";
import type { TrafficLevel } from "@/lib/intelligence/traffic";
import { type TravelOption, travelOptions } from "@/lib/intelligence/travel-modes";
import { skyScene } from "@/lib/sky";
import { clockMinutes, formatClock, formatSpan } from "@/lib/time";
import { hoursDuring, type StopForecast, stopForecast } from "@/lib/weather-advice";
import { RiseWords } from "./rise-words";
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

const PATH_GRID = "grid grid-cols-[2.5rem_1fr] gap-3 sm:gap-4";

const SEGMENT_COLORS = ["bg-ink/85", "bg-ink/65", "bg-ink/45", "bg-ink/30"];

const STOP_STAGGER_MS = 140;

const delayStyle = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

function skyFor(start: string | undefined): string {
  const minutes = start ? clockMinutes(start) : 12 * 60;
  if (minutes < 11 * 60) return "#fff4dc";
  if (minutes < 16 * 60) return "#f3eee3";
  if (minutes < 19 * 60) return "#fce3b8";
  return "#e9e4f0";
}

function lightAt(start: string, weather?: Weather): string {
  return skyScene({ hour: clockMinutes(start) / 60, mood: "neutral", weather }).glow;
}

export function PlanView({ result, budget, city, onFeedback }: Props) {
  const { plan, check, places, weather, start, country_code: countryCode } = result;
  const mapStops = useMemo(
    () =>
      plan.stops.flatMap((stop): MapStop[] =>
        places[stop.place_id ?? ""]
          ? [{ stop, place: places[stop.place_id ?? ""], light: lightAt(stop.start, weather) }]
          : [],
      ),
    [plan, places, weather],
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
    <article data-section="Itinerary" className="glass animate-rise overflow-clip">
      <header
        className="sky-band p-6 sm:p-8"
        style={{ "--sky": skyFor(plan.stops[0]?.start) } as CSSProperties}
      >
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">Your Saturday itinerary</p>
        <h2 className="mt-1.5 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          <RiseWords text={plan.headline} delay={80} />
        </h2>
        <p className="animate-rise mt-3 max-w-prose text-[0.98rem] leading-relaxed text-ink-2 [--delay:420ms]">
          {plan.summary}
        </p>
      </header>

      <div className="border-y border-ink/10 bg-white/35">
        <dl className="grid grid-cols-1 divide-y divide-ink/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Stat
            label="Estimated spend"
            value={
              <>
                <CountUp to={check.total_cost} />
                <span className="text-muted"> / {budget}</span>
              </>
            }
            detail={
              budget > 0
                ? overBudget
                  ? `${Math.abs(delta)} over budget`
                  : delta === 0
                    ? "Exact budget fit"
                    : `${delta} under budget`
                : undefined
            }
            detailTone={overBudget ? "alert" : "ok"}
          >
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden>
              <div
                className={`animate-fill-x h-full rounded-full ${overBudget ? "bg-alert" : "bg-ok"}`}
                style={{ width: `${spentShare}%` }}
              />
            </div>
          </Stat>
          <Stat
            label="Duration"
            value={<CountUp to={check.total_minutes} format={formatSpan} />}
            detail={`${plan.stops.length} ${plan.stops.length === 1 ? "stop" : "stops"}`}
          />
          <Stat
            label="Getting around"
            value={plan.travel_cost === 0 ? "Free" : String(plan.travel_cost)}
            detail={plan.travel_breakdown}
          />
        </dl>
      </div>

      <div className="p-6 sm:p-8">
        {check.issues.length > 0 && (
          <ul className="mb-6 space-y-2">
            {check.issues.map((issue) => (
              <li
                key={issue.message}
                className={`rounded-xl border px-4 py-2.5 text-sm ${
                  issue.severity === "error"
                    ? "border-alert/25 bg-alert/8 text-alert"
                    : "border-sun/40 bg-white/50 text-ink"
                }`}
              >
                {issue.message}
              </li>
            ))}
          </ul>
        )}

        <div className="relative">
          <span aria-hidden className="day-spine" />
          <span aria-hidden className="day-spine-fill" />
          <ol className="relative">
          {plan.stops.map((stop, i) => (
            <li key={`${i}-${stop.start}-${stop.title}`}>
              {i === 0 && start && startLeg && (
                <StartHop label={start.label} first={stop} leg={startLeg} weather={weather} countryCode={countryCode} />
              )}
              {i > 0 && (
                <Hop
                  index={i}
                  previous={plan.stops[i - 1]}
                  next={stop}
                  leg={legBetween(plan.stops[i - 1], stop)}
                  weather={weather}
                  countryCode={countryCode}
                />
              )}
              <Stop
                index={i}
                stop={stop}
                place={places[stop.place_id ?? ""]}
                city={city}
                forecast={weather && stopForecast(weather, stop.start, stop.end)}
                light={lightAt(stop.start, weather)}
                onFeedback={onFeedback}
              />
            </li>
          ))}
          </ol>
        </div>

        {mapStops.length > 0 && externalMap && (
          <section data-section="Map" className="mt-8 border-t border-ink/8 pt-7">
            <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold tracking-tight">Your stops on the map</h3>
                <p className="text-sm text-muted">
                  Click any pin for photos, local tips, menu &amp; costs, and the walk to the next stop.
                </p>
              </div>
              <a
                className="text-sm font-medium text-ink underline decoration-sun decoration-2 underline-offset-3 transition-colors hover:decoration-ink"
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
              <div className="h-96 rounded-xl border border-ink/10 bg-white/50 motion-safe:animate-pulse" />
            )}
          </section>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {plan.tradeoffs.length > 0 && (
            <section className="rounded-xl border border-ink/10 bg-white/45 p-5">
              <h3 className="font-display text-base font-semibold tracking-tight">Trade-offs I made</h3>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                {plan.tradeoffs.map((tradeoff) => (
                  <li key={tradeoff} className="text-ink">
                    {tradeoff}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="rounded-xl border border-ink/8 bg-white/35 p-5">
            <h3 className="font-display text-base font-semibold tracking-tight">If plans change</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink">{plan.backup_plan}</p>
          </section>
        </div>
      </div>

      <BudgetProof plan={plan} check={check} budget={budget} places={places} />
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
      ? [{ key: "travel", label: "Transport", amount: plan.travel_cost, color: "bg-muted/50" }]
      : []),
  ].filter((segment) => segment.amount > 0);

  return (
    <details open data-section="Budget" className="group border-t border-ink/10 bg-white/20">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm select-none hover:bg-white/35 sm:px-8">
        <span className="flex items-center gap-2 font-display font-semibold text-ink">
          <span aria-hidden className="size-2 rounded-full bg-ok" />
          How this budget adds up
        </span>
        <span className="flex items-center gap-2.5 text-xs text-muted">
          <span className="tabular-nums">
            {plan.stops.length} {plan.stops.length === 1 ? "stop" : "stops"} + travel ={" "}
            <strong className="font-semibold text-ink">{check.total_cost}</strong>
          </span>
          <span
            aria-hidden
            className="text-base leading-none text-muted transition-transform duration-200 group-open:rotate-90"
          >
            ›
          </span>
        </span>
      </summary>

      <div className="border-t border-ink/8 bg-white/45 px-4 py-4 sm:px-8">
        {segments.length > 0 && (
          <div className="mb-4">
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-sun/25"
              role="img"
              aria-label={`Cost split across ${segments.map((s) => `${s.label} ${s.amount}`).join(", ")} out of ${budget}`}
            >
              <div className="animate-fill-x flex h-full w-full">
                {segments.map((segment) => (
                  <div
                    key={segment.key}
                    className={`${segment.color} h-full border-r border-white/60 last:border-r-0`}
                    style={{ width: `${(segment.amount / scale) * 100}%` }}
                    title={`${segment.label}: ${segment.amount}`}
                  />
                ))}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-muted">
              {segments.map((segment) => (
                <span key={segment.key} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden className={`size-2 rounded-full ${segment.color}`} />
                  {segment.label}: {segment.amount}
                </span>
              ))}
              {remaining > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden className="size-2 rounded-full bg-sun/60" />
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
                    <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-white/50 font-display text-[11px] font-bold text-ink">
                      {i + 1}
                    </span>
                    {stop.title}
                    {venue && <span className="font-normal text-muted"> · {venue}</span>}
                  </p>
                  {breakdown.length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-6 text-xs text-muted">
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
              {plan.travel_breakdown && <p className="mt-0.5 text-xs text-muted">{plan.travel_breakdown}</p>}
            </div>
            <span className="shrink-0 font-medium tabular-nums text-ink">
              {plan.travel_cost === 0 ? "Free" : plan.travel_cost}
            </span>
          </li>
        </ul>

        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t border-ink/15 pt-2.5 text-sm">
          <span className="font-display font-semibold text-ink">Total estimated vs. budget</span>
          <span className="tabular-nums">
            <strong className={`font-display text-base font-bold ${overBudget ? "text-alert" : "text-ok"}`}>
              {check.total_cost}
            </strong>
            <span className="text-muted"> / {budget}</span>
            {budget > 0 && (
              <span className={`ml-2 text-xs font-medium ${overBudget ? "text-alert" : "text-ok"}`}>
                ({overBudget ? `${check.total_cost - budget} over` : `${remaining} left`})
              </span>
            )}
          </span>
        </div>

        {plan.budget_note && (
          <p className="mt-3 rounded-lg bg-white/35 px-3 py-2 text-xs leading-relaxed text-muted">
            <strong className="font-semibold text-ink">Estimate note:</strong> {plan.budget_note}
          </p>
        )}
      </div>
    </details>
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
  value: ReactNode;
  detail?: string;
  detailTone?: "ok" | "alert";
  children?: ReactNode;
}) {
  const detailClass = detailTone === "alert" ? "text-alert" : detailTone === "ok" ? "text-ok" : "text-muted";
  return (
    <div className="px-4 py-4 sm:px-6 lg:px-7">
      <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{label}</dt>
      <dd className="mt-1 font-mono text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{value}</dd>
      {children}
      {detail && <p className={`mt-1 truncate text-xs font-medium ${detailClass}`}>{detail}</p>}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function CountUp({ to, format = String }: { to: number; format?(value: number): string }) {
  const [still] = useState(prefersReducedMotion);
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (still) return;
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - started) / 760);
      setValue(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, still]);
  return format(still ? to : value);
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
  index: number;
  stop: PlanStop;
  place?: Place;
  city?: string;
  forecast?: StopForecast;
  light: string;
  onFeedback(feedback: StopFeedback): void;
}

const FORECAST_STYLE: Record<StopForecast["tone"], string> = {
  rain: "bg-rain/10 text-rain border-rain/25",
  showers: "bg-rain/5 text-rain border-rain/15",
  dry: "bg-white/50 text-muted border-line",
  sunset: "bg-sun/15 text-sun-deep border-sun/40",
};

function Stop({ index, stop, place, city, forecast, light, onFeedback }: StopProps) {
  const breakdown = stop.cost_breakdown ?? [];
  const mustTry = (stop.must_try ?? []).map((item) => item.trim()).filter(Boolean);
  const famousFor = stop.famous_for?.trim();
  const hasInsiderTips = Boolean(famousFor) || mustTry.length > 0;
  const facts = place ? extractPlaceFacts(place.details) : [];
  const address = place?.address?.trim();
  const showAddress = Boolean(address && address.toLowerCase() !== place?.name.trim().toLowerCase());
  const arrives = index * STOP_STAGGER_MS;

  return (
    <div className={`group ${PATH_GRID}`} data-sky-time={stop.start}>
      <div className="relative">
        <span
          className="stop-sun animate-stamp sticky top-28 mt-4 grid size-10 place-items-center rounded-full font-mono text-sm font-bold text-ink"
          style={{ "--light": light, ...delayStyle(arrives + 80) } as CSSProperties}
        >
          {index + 1}
        </span>
      </div>

      <div className="stop-card mb-1 p-4 sm:p-5" style={delayStyle(arrives + 80)}>
        <div className="flex items-start justify-between gap-3">
          <p className="flex flex-wrap items-baseline gap-x-2 font-mono tabular-nums">
            <span className="font-display text-2xl font-bold tracking-tight text-ink">{stop.start}</span>
            <span className="text-xs text-muted">
              to {stop.end} · {formatSpan(clockMinutes(stop.end) - clockMinutes(stop.start))}
            </span>
          </p>
          <span className="shrink-0 rounded-full bg-ink px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-white">
            {stop.estimated_cost === 0 ? "Free" : `~${stop.estimated_cost}`}
          </span>
        </div>

        <h4 className="mt-1.5 font-display text-lg font-semibold leading-snug tracking-tight sm:text-xl">{stop.title}</h4>

        <p className="mt-1 text-sm text-muted">
          {place ? (
            <>
              <span className="font-medium text-ink/90">{place.name}</span> · {place.category.replaceAll("_", " ")}
              {showAddress && <> · {address}</>} ·{" "}
              <a
                className="font-medium text-ink underline decoration-sun decoration-2 underline-offset-2 transition-colors hover:decoration-ink"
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

        {(forecast || facts.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {forecast && (
              <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${FORECAST_STYLE[forecast.tone]}`}>
                {forecast.text}
              </span>
            )}
            {facts.length > 0 && <PlaceFacts facts={facts} />}
          </div>
        )}

        <p className="mt-3 text-[0.95rem] leading-relaxed text-ink/95">{stop.why}</p>

        {hasInsiderTips && (
          <div className="mt-3.5 space-y-2.5 rounded-2xl bg-white/55 px-4 py-3 text-sm shadow-[inset_0_0_0_1px_rgb(255_255_255/0.8)]">
            {famousFor && (
              <p className="leading-relaxed text-ink">
                <span className="mr-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Known for</span>
                {famousFor}
              </p>
            )}
            {mustTry.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Try</span>
                {mustTry.map((item, idx) => (
                  <span
                    key={`${item}-${idx}`}
                    className="rounded-full bg-sun/20 px-2.5 py-0.5 text-xs font-semibold text-sun-deep"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {breakdown.length > 0 ? (
            <ul aria-label="Itemized cost estimate" className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs text-muted">
              {breakdown.map((entry, idx) => (
                <li key={`${entry.item}-${idx}`} className="tabular-nums">
                  {entry.item} <strong className="font-semibold text-ink">{entry.amount === 0 ? "Free" : entry.amount}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <span />
          )}
          <NotForMe onSubmit={(reason) => onFeedback({ stop, place, reason })} />
        </div>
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
        <li key={fact} className="rounded-full border border-ok/20 bg-ok/8 px-2.5 py-0.5 font-medium text-ok">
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
        className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-[background-color,color,opacity,transform] hover:bg-white/70 hover:text-ink active:scale-[0.96] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        Not for me, swap it
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-wrap gap-2"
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
        className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-white/70 px-3 py-1.5 text-sm placeholder:text-muted/45 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-sun/50"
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
        className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
      >
        Cancel
      </button>
    </form>
  );
}

const TRAFFIC_STYLE: Record<TrafficLevel, string> = {
  light: "border-ok/25 bg-ok/8 text-ok",
  moderate: "border-sun/45 bg-sun/15 text-sun-deep",
  heavy: "border-alert/25 bg-alert/8 text-alert",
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

function TravelPill({ index, children }: { index: number; children: ReactNode }) {
  return (
    <div className={PATH_GRID}>
      <span aria-hidden />
      <div className="animate-rise py-2.5" style={delayStyle(index * STOP_STAGGER_MS)}>
        <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-white/30 px-3 py-1.5 font-mono text-xs text-muted">
          <span aria-hidden className="trail" />
          {children}
        </div>
      </div>
    </div>
  );
}

function TravelModes({
  leg,
  departAt,
  gap,
  rainChancePct,
  countryCode,
  suffix,
}: {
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
    <>
      <span className="tabular-nums">{leg.km} km</span>
      {options.map((option) => (
        <span key={option.mode} className="flex items-center gap-2">
          <span aria-hidden className="text-ink/25">/</span>
          <span className={option === suggested ? "font-semibold text-ink tabular-nums" : "tabular-nums"}>
            {option.label} {option.minutes} min
          </span>
        </span>
      ))}
      {suffix && <span className="font-semibold text-ink tabular-nums">{suffix(suggested)}</span>}
      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight ${TRAFFIC_STYLE[traffic.level]}`}>
        {traffic.label}
      </span>
    </>
  );
}

function Hop({
  index,
  previous,
  next,
  leg,
  weather,
  countryCode,
}: {
  index: number;
  previous: PlanStop;
  next: PlanStop;
  leg?: Leg;
  weather?: Weather;
  countryCode?: string;
}) {
  return (
    <TravelPill index={index}>
      {leg && leg.km > 0 ? (
        <TravelModes
          leg={leg}
          departAt={previous.end}
          gap={clockMinutes(next.start) - clockMinutes(previous.end)}
          rainChancePct={maxRainChance(weather, previous.end, next.start)}
          countryCode={countryCode}
        />
      ) : (
        <span className="tabular-nums">
          {previous.end} to {next.start}
        </span>
      )}
    </TravelPill>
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
    `leave by ${formatClock(Math.floor((clockMinutes(first.start) - option.minutes) / 5) * 5)}`;
  return (
    <TravelPill index={0}>
      <span className="text-ink">From {label}</span>
      <span aria-hidden className="text-ink/25">/</span>
      <TravelModes
        leg={leg}
        departAt={first.start}
        rainChancePct={maxRainChance(weather, first.start, first.end)}
        countryCode={countryCode}
        suffix={leaveBy}
      />
    </TravelPill>
  );
}
