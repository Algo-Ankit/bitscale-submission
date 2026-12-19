"use client";

import { type CSSProperties, type ReactNode, useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import type { AgentEvent } from "@/lib/agent/events";
import { type Leg, type Route, walkingRoute } from "@/lib/data/route";
import type { Weather } from "@/lib/data/weather";
import type { Place, Plan, PlanCheck } from "@/lib/domain";
import { openStatus } from "@/lib/intelligence/opening-hours";
import type { TrafficLevel } from "@/lib/intelligence/traffic";
import { type TravelOption, travelOptions } from "@/lib/intelligence/travel-modes";
import { money } from "@/lib/money";
import { failedCheckNotice } from "@/lib/plan-notice";
import type { ReportReason } from "@/lib/report-handler";
import { countUpValue } from "@/lib/count-up";
import { displaySpan, displayTime } from "@/lib/display-time";
import { dayLabel } from "@/lib/share";
import { clockMinutes, formatClock, formatSpan } from "@/lib/time";
import { hoursDuring, type StopForecast, stopForecast } from "@/lib/weather-advice";
import { RiseWords } from "./rise-words";
import { type MapStop, RouteMap } from "./route-map";
import { SunArc } from "./sun-arc";
import type { Weekday } from "@/lib/intelligence/opening-hours";
import { plannedWeekday } from "@/lib/plan-day";

type PlanStop = Plan["stops"][number];

export interface StopFeedback {
  stop: PlanStop;
  place?: Place;
  reason: string;
}

export type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

interface Props {
  result: PlanEvent;
  budget: number;
  city?: string;
  people?: number;
  onFeedback?(feedback: StopFeedback): void;
  share?: ReactNode;
}

const SEGMENT_COLORS = ["bg-accent", "bg-gold", "bg-ink/60", "bg-ink/35"];


const delayStyle = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export function PlanView({ result, budget, city, people = 1, onFeedback, share }: Props) {
  const { plan, check, places, weather, start } = result;
  const countryCode = result.country_code ?? start?.country_code;
  const notice = failedCheckNotice(check);
  const day = plannedWeekday(result.date ?? weather?.date);
  const mapStops = useMemo(
    () =>
      plan.stops.flatMap((stop): MapStop[] =>
        places[stop.place_id ?? ""]
          ? [{ stop, place: places[stop.place_id ?? ""], when: displaySpan(stop.start, stop.end, countryCode) }]
          : [],
      ),
    [plan, places, countryCode],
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
  const overBudget = budget > 0 && check.total_cost > budget;
  const externalMap = mapStops.length > 0 ? mapsLink(mapStops, city) : undefined;
  const cash = (amount: number) => money(amount, countryCode);
  const first = plan.stops[0];
  const last = plan.stops.at(-1) ?? first;
  const dateLabel = dayLabel(result.date ?? weather?.date);
  const warnings = check.issues;

  return (
    <article data-section="Itinerary" className="glass animate-rise overflow-clip">
      <SunArc stops={plan.stops} countryCode={countryCode} />
      <header className="px-5 pt-5 pb-6 sm:px-8 sm:pt-7">
        <h2 className="font-display text-[2rem] leading-[1.08] font-semibold tracking-[-0.015em] text-balance sm:text-[2.6rem]">
          <RiseWords text={plan.headline} delay={80} />
        </h2>
        <p className="animate-rise mt-2.5 text-[0.98rem] leading-relaxed text-ink-2 tabular-nums [--delay:300ms]">
          {[dateLabel, displaySpan(first.start, last.end, countryCode)].filter(Boolean).join(" · ")} ·{" "}
          <strong className="font-semibold text-ink">
            <CountUp to={check.total_cost} format={cash} />
          </strong>
          {budget > 0 && <> of {cash(budget)}</>}
          {people > 1 && <> per person, {cash(check.total_cost * people)} for all {people}</>}
        </p>
        {budget > 0 && (
          <div
            className="mt-2.5 h-1 max-w-sm overflow-hidden rounded-full bg-ink/10"
            role="img"
            aria-label={
              overBudget
                ? `${cash(check.total_cost - budget)} over budget`
                : `${cash(budget - check.total_cost)} under budget`
            }
          >
            <div
              className={`animate-fill-x h-full rounded-full ${overBudget ? "bg-alert" : "bg-ink/70"}`}
              style={{ width: `${spentShare}%` }}
            />
          </div>
        )}
        {overBudget && (
          <p className="mt-1.5 text-sm font-medium text-alert">{cash(check.total_cost - budget)} over your budget</p>
        )}
        <p className="animate-rise mt-4 max-w-prose text-[0.95rem] leading-relaxed text-muted [--delay:420ms]">
          {plan.summary}
        </p>
        {share && <div className="animate-rise mt-5 [--delay:560ms]">{share}</div>}
      </header>

      {mapStops.length > 0 && externalMap && (
        <section data-section="Map" aria-label="Map" className="px-3 sm:px-5">
          {route ? (
            <RouteMap stops={mapStops} route={route} city={city} />
          ) : (
            <div className="route-map-skeleton h-72 rounded-[18px] sm:h-96" />
          )}
          <p className="mt-2 flex flex-wrap items-center justify-between gap-x-4 px-2 text-[13px] text-muted">
            <span>Tap a pin for photos, menu and the walk to the next stop.</span>
            <a className="btn-text btn-text-sm" href={externalMap.href} target="_blank" rel="noreferrer">
              {externalMap.label}
            </a>
          </p>
        </section>
      )}

      <div className="px-5 pt-6 pb-2 sm:px-8">
        {notice && (
          <div role="alert" className="mb-5 flex gap-3 rounded-[14px] border border-ink/12 bg-paper-2/60 px-4 py-3 text-sm text-ink">
            <ClockIcon />
            <div>
              <p className="font-semibold">{notice.title}</p>
              <p className="mt-0.5 text-ink-2">{notice.body}</p>
            </div>
          </div>
        )}

        <ol className="stop-list">
          {plan.stops.map((stop, i) => (
            <li key={`${i}-${stop.start}-${stop.title}`}>
              {i === 0 && start && startLeg && (
                <StartHop
                  label={start.label}
                  first={stop}
                  leg={startLeg}
                  weather={weather}
                  day={day}
                  countryCode={countryCode}
                />
              )}
              {i > 0 && (
                <Hop
                  index={i}
                  previous={plan.stops[i - 1]}
                  next={stop}
                  leg={legBetween(plan.stops[i - 1], stop)}
                  weather={weather}
                  day={day}
                  countryCode={countryCode}
                />
              )}
              <Stop
                index={i}
                count={plan.stops.length}
                stop={stop}
                place={places[stop.place_id ?? ""]}
                city={city}
                forecast={weather && stopForecast(weather, stop.start, stop.end)}
                day={day}
                people={people}
                cash={cash}
                countryCode={countryCode}
                onFeedback={onFeedback}
              />
            </li>
          ))}
        </ol>

        {warnings.length > 0 && (
          <section aria-label="Worth knowing" className="mt-6 border-t border-ink/10 pt-5">
            <h3 className="text-[13px] font-medium text-muted">Worth knowing</h3>
            <ul className="mt-2 space-y-2">
              {warnings.map((issue) => (
                <li key={issue.message} className="flex gap-2.5 text-sm leading-relaxed text-ink">
                  <span
                    aria-hidden
                    className={`mt-[7px] size-1.5 shrink-0 rounded-full ${issue.severity === "error" ? "bg-alert" : "bg-gold"}`}
                  />
                  <span>
                    {issue.severity === "error" && <strong className="font-semibold text-alert">Check this: </strong>}
                    {readableTimes(issue.message, countryCode)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-6 grid gap-x-8 gap-y-5 border-t border-ink/10 pt-5 pb-4 sm:grid-cols-2">
          <section>
            <h3 className="font-display text-base font-semibold">If plans change</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{plan.backup_plan}</p>
          </section>
          {plan.tradeoffs.length > 0 && (
            <section>
              <h3 className="font-display text-base font-semibold">Trade-offs I made</h3>
              <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-ink-2">
                {plan.tradeoffs.map((tradeoff) => (
                  <li key={tradeoff}>{tradeoff}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <BudgetProof plan={plan} check={check} budget={budget} people={people} places={places} cash={cash} />
    </article>
  );
}

/** The plan checker writes clock times as HH:MM; show them the way the rest of the plan does. */
function readableTimes(text: string, countryCode?: string): string {
  return text.replace(/\b([01]\d|2[0-3]):[0-5]\d\b/g, (time) => displayTime(time, countryCode));
}

function ClockIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-ink" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.75V8l2.25 1.5" />
    </svg>
  );
}

function BudgetProof({
  plan,
  check,
  budget,
  people,
  places,
  cash,
}: {
  plan: Plan;
  check: PlanCheck;
  budget: number;
  people: number;
  places: Record<string, Place>;
  cash(amount: number): string;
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
    <details data-section="Budget" className="group border-t border-ink/10 bg-paper-2/50">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm select-none hover:bg-paper-2 sm:px-8">
        <span className="flex items-center gap-2 font-display font-semibold text-ink">
          <span aria-hidden className="size-2 rounded-full bg-ok" />
          How this budget adds up
        </span>
        <span className="flex items-center gap-2.5 text-xs text-muted">
          <span className="tabular-nums">
            {plan.stops.length} {plan.stops.length === 1 ? "stop" : "stops"} + travel ={" "}
            <strong className="font-semibold text-ink">{cash(check.total_cost)}</strong>
          </span>
          <span
            aria-hidden
            className="text-base leading-none text-muted transition-transform duration-200 group-open:rotate-90"
          >
            ›
          </span>
        </span>
      </summary>

      <div className="border-t border-ink/8 bg-surface px-4 py-4 sm:px-8">
        {segments.length > 0 && (
          <div className="mb-4">
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-sun/25"
              role="img"
              aria-label={`Cost split across ${segments.map((s) => `${s.label} ${cash(s.amount)}`).join(", ")} out of ${cash(budget)}`}
            >
              <div className="animate-fill-x flex h-full w-full">
                {segments.map((segment) => (
                  <div
                    key={segment.key}
                    className={`${segment.color} h-full border-r border-ink/8 last:border-r-0`}
                    style={{ width: `${(segment.amount / scale) * 100}%` }}
                    title={`${segment.label}: ${cash(segment.amount)}`}
                  />
                ))}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-muted">
              {segments.map((segment) => (
                <span key={segment.key} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden className={`size-2 rounded-full ${segment.color}`} />
                  {segment.label}: {cash(segment.amount)}
                </span>
              ))}
              {remaining > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden className="size-2 rounded-full bg-sun/60" />
                  Unspent: {cash(remaining)}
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
                    <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-surface font-display text-[11px] font-bold text-ink">
                      {i + 1}
                    </span>
                    {stop.title}
                    {venue && <span className="font-normal text-muted"> · {venue}</span>}
                  </p>
                  {breakdown.length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-6 text-xs text-muted">
                      {breakdown.map((entry, idx) => (
                        <span key={`${entry.item}-${idx}`} className="tabular-nums">
                          {entry.item} ({entry.amount === 0 ? "Free" : cash(entry.amount)})
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-medium tabular-nums text-ink">
                  {stop.estimated_cost === 0 ? "Free" : cash(stop.estimated_cost)}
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
              {plan.travel_cost === 0 ? "Free" : cash(plan.travel_cost)}
            </span>
          </li>
        </ul>

        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t border-ink/15 pt-2.5 text-sm">
          <span className="font-display font-semibold text-ink">
            {people > 1 ? "Total per person vs. budget" : "Total estimated vs. budget"}
          </span>
          <span className="tabular-nums">
            <strong className={`font-display text-base font-bold ${overBudget ? "text-alert" : "text-ok"}`}>
              {cash(check.total_cost)}
            </strong>
            {budget > 0 && <span className="text-muted"> / {cash(budget)}</span>}
            {budget > 0 && (
              <span className={`ml-2 text-xs font-medium ${overBudget ? "text-alert" : "text-ok"}`}>
                ({overBudget ? `${cash(check.total_cost - budget)} over` : `${cash(remaining)} left`})
              </span>
            )}
          </span>
        </div>
        {people > 1 && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1.5 text-sm">
            <span className="text-ink-2">For all {people}</span>
            <strong className="font-semibold tabular-nums text-ink">{cash(check.total_cost * people)}</strong>
          </div>
        )}

        {plan.budget_note && (
          <p className="mt-3 rounded-lg bg-paper-2/50 px-3 py-2 text-xs leading-relaxed text-muted">
            <strong className="font-semibold text-ink">Estimate note:</strong> {plan.budget_note}
          </p>
        )}
      </div>
    </details>
  );
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const noSubscribe = () => () => undefined;

const COUNT_UP_MS = 760;

function CountUp({ to, format = String }: { to: number; format?(value: number): string }) {
  // A shared plan arrives as server HTML with the final number; only a card made in the browser counts up.
  const madeInBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [countUp] = useState(madeInBrowser);
  const [value, setValue] = useState(countUp ? 0 : to);
  useEffect(() => {
    if (!countUp || prefersReducedMotion()) {
      const frame = requestAnimationFrame(() => setValue(to));
      return () => cancelAnimationFrame(frame);
    }
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const elapsed = now - started;
      setValue(countUpValue(to, elapsed, COUNT_UP_MS));
      if (elapsed < COUNT_UP_MS) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, countUp]);
  return format(value);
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
  count: number;
  stop: PlanStop;
  place?: Place;
  city?: string;
  forecast?: StopForecast;
  day: Weekday;
  people: number;
  countryCode?: string;
  cash(amount: number): string;
  onFeedback?(feedback: StopFeedback): void;
}

const FORECAST_STYLE: Record<StopForecast["tone"], string> = {
  rain: "bg-rain/10 text-rain border-rain/25",
  showers: "bg-rain/5 text-rain border-rain/15",
  dry: "bg-surface text-muted border-line",
  sunset: "bg-gold/15 text-sun-deep border-gold/40",
};

/** Rows lift in with a short stagger, so the plan reads at once; the map's pins keep the long ink timing. */
function arrivalMs(index: number): number {
  return 120 + Math.min(index * 80, 320);
}

function Stop({ index, count, stop, place, city, forecast, day, people, countryCode, cash, onFeedback }: StopProps) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const breakdown = stop.cost_breakdown ?? [];
  const mustTry = (stop.must_try ?? []).map((item) => item.trim()).filter(Boolean);
  const famousFor = stop.famous_for?.trim();
  const facts = place ? extractPlaceFacts(place.details) : [];
  const address = place?.address?.trim();
  const showAddress = Boolean(address && address.toLowerCase() !== place?.name.trim().toLowerCase());
  const minutes = clockMinutes(stop.end) - clockMinutes(stop.start);
  const hours = openStatus(place?.details.opening_hours, day, clockMinutes(stop.start), clockMinutes(stop.end));
  const allIn = breakdown.some((entry) => ALL_IN_ITEM.test(entry.item));
  const cost = stop.estimated_cost === 0 ? "Free" : `${cash(stop.estimated_cost)}${people > 1 ? " per person" : ""}`;

  return (
    <div
      className="stop-row"
      data-sky-time={stop.start}
      data-open={open || undefined}
      data-first={index === 0 || undefined}
      data-last={index === count - 1 || undefined}
      style={delayStyle(arrivalMs(index))}
    >
      <div className="stop-rail">
        <span className="stop-pin">{index + 1}</span>
      </div>

      <div className="min-w-0 pb-2">
        <h3 className="m-0 font-sans font-normal">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((value) => !value)}
            className="stop-button"
          >
            <span className="block text-[1.06rem] leading-snug font-semibold text-ink">{stop.title}</span>
            <span className="mt-0.5 block text-[0.95rem] text-ink-2 tabular-nums">
              {displayTime(stop.start, countryCode)} · {formatSpan(minutes)} · {cost}
            </span>
            <span className="mt-0.5 block text-sm text-muted">
              {place ? place.name : "A general idea, no checked venue"}
            </span>
            {(hours === "closed" || hours === "partial") && (
              <span className="mt-1.5 flex items-center gap-1.5 text-sm text-ink">
                <ClockIcon />
                {hours === "closed" ? "Listed as closed at this time." : "Open for only part of this stop."}
              </span>
            )}
            <span className={`mt-1.5 text-[0.93rem] leading-relaxed text-ink-2 ${open ? "block" : "line-clamp-2"}`}>
              {stop.why}
            </span>
            <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-accent-text">
              {open ? "Less" : "More about this stop"}
              <span aria-hidden className="stop-chevron inline-block">
                ⌄
              </span>
            </span>
          </button>
        </h3>

        <div id={detailsId} className="stop-more" inert={!open}>
          <div className="min-h-0 overflow-hidden">
            <div className="mt-2 space-y-3.5 rounded-[14px] border border-ink/10 bg-paper-2/40 p-4 text-sm">
              {place && (
                <p className="text-muted">
                  {place.category.replaceAll("_", " ")}
                  {showAddress && <>, {address}</>}.{" "}
                  <a
                    className="font-semibold text-accent-text underline decoration-accent-text/35 decoration-[1.5px] underline-offset-4 hover:decoration-current"
                    href={placeMapsUrl(place, city)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in Maps
                  </a>
                </p>
              )}

              {(forecast || facts.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {forecast && (
                    <span className={`inline-block rounded-[8px] border px-2 py-0.5 text-xs font-medium ${FORECAST_STYLE[forecast.tone]}`}>
                      {forecast.text}
                    </span>
                  )}
                  {facts.length > 0 && <PlaceFacts facts={facts} />}
                </div>
              )}

              {famousFor && (
                <p className="leading-relaxed text-ink">
                  <span className="font-semibold">Known for </span>
                  {famousFor}
                </p>
              )}
              {mustTry.length > 0 && (
                <p className="leading-relaxed text-ink">
                  <span className="font-semibold">Try </span>
                  {mustTry.join(", ")}
                </p>
              )}

              {breakdown.length > 0 && (
                <ul aria-label="Itemized cost estimate" className="divide-y divide-ink/8 text-[13px]">
                  {breakdown.map((entry, idx) => (
                    <li key={`${entry.item}-${idx}`} className="flex justify-between gap-3 py-1.5 tabular-nums">
                      <span className="text-ink-2">{entry.item}</span>
                      <span className="font-semibold text-ink">{entry.amount === 0 ? "Free" : cash(entry.amount)}</span>
                    </li>
                  ))}
                  {people > 1 && stop.estimated_cost > 0 && (
                    <li className="flex justify-between gap-3 py-1.5 tabular-nums">
                      <span className="text-ink-2">For all {people}</span>
                      <span className="font-semibold text-ink">{cash(stop.estimated_cost * people)}</span>
                    </li>
                  )}
                  {allIn && <li className="py-1.5 text-muted">Includes taxes and service charges</li>}
                </ul>
              )}

              {(onFeedback || place) && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ink/8 pt-2">
                  {onFeedback && <NotForMe onSubmit={(reason) => onFeedback({ stop, place, reason })} />}
                  {place && <WrongInfo placeId={place.id} />}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const ALL_IN_ITEM = /tax|gst|vat|service|cover|entry|parking|surge/i;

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
        <li key={fact} className="rounded-[8px] border border-ink/12 px-2 py-0.5 font-medium text-ink-2">
          {fact}
        </li>
      ))}
    </ul>
  );
}

const WRONG_REASONS: { reason: ReportReason; label: string }[] = [
  { reason: "closed", label: "Was closed" },
  { reason: "gone", label: "Moved or gone" },
  { reason: "price", label: "Price is off" },
];

/** Tells us a place's facts are wrong. Sends only the place id and one reason, nothing about the person. */
function WrongInfo({ placeId }: { placeId: string }) {
  const [state, setState] = useState<"idle" | "open" | "sending" | "sent" | "failed">("idle");
  if (state === "sent") return <span className="inline-flex min-h-8 items-center text-sm text-muted">Thanks, noted</span>;
  if (state === "idle") {
    return (
      <button
        type="button"
        onClick={() => setState("open")}
        className="btn-text btn-text-sm text-muted decoration-ink/30"
      >
        Report wrong info
      </button>
    );
  }
  return (
    <span role="group" aria-label="What is wrong about this place?" className="flex flex-wrap items-center gap-1">
      {WRONG_REASONS.map(({ reason, label }) => (
        <button
          key={reason}
          type="button"
          disabled={state === "sending"}
          onClick={() => {
            setState("sending");
            fetch("/api/report", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ place_id: placeId, reason }),
              keepalive: true,
            }).then(
              (response) => setState(response.ok ? "sent" : "failed"),
              () => setState("failed"),
            );
          }}
          className="chip chip-sm"
        >
          {label}
        </button>
      ))}
      {state === "failed" && <span className="text-sm text-muted">Couldn&apos;t send that. Try again.</span>}
    </span>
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
        className="btn-text btn-text-sm"
      >
        Swap this stop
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
        className="field min-w-0 flex-1"
      />
      <button
        type="submit"
        className="btn btn-primary btn-sm"
      >
        Replace it
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setReason("");
        }}
        className="btn btn-secondary btn-sm"
      >
        Cancel
      </button>
    </form>
  );
}

const TRAFFIC_WORDS: Record<TrafficLevel, string> = {
  light: "light traffic",
  moderate: "some traffic",
  heavy: "heavy traffic",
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

/** The gap between two stops: one suggested way to get there, the rest one tap away (UX-04). */
function TravelRow({ index, children }: { index: number; children: ReactNode }) {
  return (
    <div className="hop-row" style={delayStyle(arrivalMs(index) - 40)}>
      <div className="hop-rail" aria-hidden />
      <div className="min-w-0 py-2 text-[13px] text-muted">{children}</div>
    </div>
  );
}

function modeWords(option: TravelOption): string {
  return option.mode === "walk" ? `${option.minutes} min walk` : `${option.minutes} min by ${option.label.toLowerCase()}`;
}

function TravelModes({
  leg,
  day,
  departAt,
  gap,
  rainChancePct,
  countryCode,
  lead,
  suffix,
}: {
  leg: Leg;
  day: Weekday;
  departAt: string;
  gap?: number;
  rainChancePct?: number;
  countryCode?: string;
  lead?: string;
  suffix?(suggested: TravelOption): string;
}) {
  const { options, traffic } = travelOptions({
    day,
    km: leg.km,
    walkMinutes: leg.minutes,
    baseDriveMinutes: leg.driveMinutes,
    departAt,
    rainChancePct,
    countryCode,
  });
  const suggested = suggestedOption(options, leg.km, gap);
  const others = options.filter((option) => option !== suggested);
  return (
    <details className="hop-details">
      <summary className="inline-flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 tabular-nums">
        {lead && <span className="text-ink-2">{lead} ·{" "}</span>}
        <span className="font-semibold text-ink">{modeWords(suggested)}</span>{" "}
        <span>· {leg.km} km</span>
        {suffix && <span className="text-ink-2"> · {suffix(suggested)}</span>}
        <span aria-hidden className="hop-chevron ml-0.5 text-accent-text">
          ⌄
        </span>
        <span className="sr-only">Other ways to get there</span>
      </summary>
      <p className="mt-1 tabular-nums">
        {others.map((option) => `${option.label} ${option.minutes} min`).join(" · ")} · {TRAFFIC_WORDS[traffic.level]}
      </p>
    </details>
  );
}

function Hop({
  index,
  previous,
  next,
  leg,
  weather,
  day,
  countryCode,
}: {
  index: number;
  previous: PlanStop;
  next: PlanStop;
  leg?: Leg;
  weather?: Weather;
  day: Weekday;
  countryCode?: string;
}) {
  return (
    <TravelRow index={index}>
      {leg && leg.km > 0 ? (
        <TravelModes
          leg={leg}
          day={day}
          departAt={previous.end}
          gap={clockMinutes(next.start) - clockMinutes(previous.end)}
          rainChancePct={maxRainChance(weather, previous.end, next.start)}
          countryCode={countryCode}
        />
      ) : (
        <span className="tabular-nums">{displaySpan(previous.end, next.start, countryCode)}</span>
      )}
    </TravelRow>
  );
}

function StartHop({
  label,
  first,
  leg,
  weather,
  day,
  countryCode,
}: {
  label: string;
  first: PlanStop;
  leg: Leg;
  weather?: Weather;
  day: Weekday;
  countryCode?: string;
}) {
  const leaveBy = (option: TravelOption) =>
    `leave by ${displayTime(formatClock(Math.floor((clockMinutes(first.start) - option.minutes) / 5) * 5), countryCode)}`;
  return (
    <TravelRow index={0}>
      <TravelModes
        leg={leg}
        day={day}
        departAt={first.start}
        rainChancePct={maxRainChance(weather, first.start, first.end)}
        countryCode={countryCode}
        lead={`From ${label}`}
        suffix={leaveBy}
      />
    </TravelRow>
  );
}
