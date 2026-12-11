import type { AgentEvent } from "@/lib/agent/events";
import type { Place, Plan } from "@/lib/domain";
import { distanceKm } from "@/lib/geo";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

export function PlanView({ result, budget }: { result: PlanEvent; budget: number }) {
  const { plan, check, places } = result;
  const spentShare = Math.min(100, Math.round((check.total_cost / budget) * 100));
  return (
    <article className="overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm">
      <header className="p-6 sm:p-8">
        <h2 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{plan.headline}</h2>
        <p className="mt-3 max-w-prose text-ink-soft">{plan.summary}</p>
      </header>

      <dl className="grid grid-cols-3 divide-x divide-ink/10 border-y border-ink/10 bg-haze/60">
        <Stat label="Estimated spend" value={`${check.total_cost} / ${budget}`}>
          <div className="mt-2 h-1.5 rounded-full bg-ink/10" aria-hidden>
            <div
              className={`h-full rounded-full ${check.total_cost > budget ? "bg-brick" : "bg-park"}`}
              style={{ width: `${spentShare}%` }}
            />
          </div>
        </Stat>
        <Stat label="Duration" value={`${Math.floor(check.total_minutes / 60)}h ${check.total_minutes % 60}m`} />
        <Stat label="Getting around" value={String(plan.travel_cost)} />
      </dl>

      <div className="p-6 sm:p-8">
        {check.issues.length > 0 && (
          <ul className="mb-6 space-y-2">
            {check.issues.map((issue) => (
              <li
                key={issue.message}
                className={`rounded-lg px-4 py-2 text-sm ${issue.severity === "error" ? "bg-brick/10 text-brick" : "bg-marigold/20"}`}
              >
                {issue.message}
              </li>
            ))}
          </ul>
        )}

        <ol>
          {plan.stops.map((stop, i) => (
            <li key={`${stop.start}-${stop.title}`}>
              {i > 0 && <Hop from={places[plan.stops[i - 1].place_id ?? ""]} to={places[stop.place_id ?? ""]} />}
              <Stop stop={stop} place={places[stop.place_id ?? ""]} />
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {plan.tradeoffs.length > 0 && (
            <section className="rounded-xl border border-ink/10 p-4">
              <h3 className="font-display font-semibold">Trade-offs I made</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {plan.tradeoffs.map((tradeoff) => (
                  <li key={tradeoff}>{tradeoff}</li>
                ))}
              </ul>
            </section>
          )}
          <section className="rounded-xl bg-haze p-4">
            <h3 className="font-display font-semibold">If plans change</h3>
            <p className="mt-2 text-sm">{plan.backup_plan}</p>
          </section>
        </div>
      </div>
    </article>
  );
}

export function PlanSkeleton() {
  return (
    <div aria-hidden className="space-y-4 rounded-2xl border border-ink/10 bg-white p-8 motion-safe:animate-pulse">
      <div className="h-8 w-2/3 rounded-lg bg-haze" />
      <div className="h-4 w-full rounded bg-haze" />
      <div className="h-4 w-4/5 rounded bg-haze" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-4 pt-4">
          <div className="h-9 w-20 rounded-lg bg-marigold/30" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-1/2 rounded bg-haze" />
            <div className="h-4 w-3/4 rounded bg-haze" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="px-4 py-4 sm:px-8">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-display text-xl font-semibold tabular-nums sm:text-2xl">{value}</dd>
      {children}
    </div>
  );
}

function Stop({ stop, place }: { stop: Plan["stops"][number]; place?: Place }) {
  return (
    <div className="grid grid-cols-[4.75rem_1fr] gap-4 sm:grid-cols-[6rem_1fr]">
      <div className="text-right">
        <span className="inline-block rounded-lg bg-marigold px-2 py-1 font-display text-lg font-bold tabular-nums sm:text-xl">
          {stop.start}
        </span>
        <p className="mt-1 text-xs tabular-nums text-ink-soft">until {stop.end}</p>
      </div>
      <div className="border-l-2 border-ink/10 pb-2 pl-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h4 className="font-display text-lg font-semibold sm:text-xl">{stop.title}</h4>
          <span className="text-sm tabular-nums text-ink-soft">{stop.estimated_cost === 0 ? "Free" : `~${stop.estimated_cost}`}</span>
        </div>
        <p className="mt-0.5 text-sm text-ink-soft">
          {place ? (
            <>
              {place.name} · {place.category.replaceAll("_", " ")} ·{" "}
              <a
                className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-2"
                href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`}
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
        {place && <PlaceFacts details={place.details} />}
        <p className="mt-2 text-[0.95rem] leading-relaxed">{stop.why}</p>
      </div>
    </div>
  );
}

const WHEELCHAIR: Record<string, string> = { yes: "Wheelchair accessible", limited: "Limited wheelchair access" };

const FACT_LABELS: Record<string, (value: string) => string | undefined> = {
  "diet:vegetarian": (v) => (v === "only" ? "Vegetarian only" : "Vegetarian options"),
  "diet:vegan": (v) => (v === "only" ? "Vegan only" : "Vegan options"),
  cuisine: (v) => v.replaceAll(";", ", ").replaceAll("_", " "),
  opening_hours: (v) => `Hours: ${v}`,
  wheelchair: (v) => WHEELCHAIR[v],
};

function PlaceFacts({ details }: { details: Record<string, string> }) {
  const facts = Object.entries(details).flatMap(([key, value]) => FACT_LABELS[key]?.(value) ?? []);
  if (facts.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label="From OpenStreetMap">
      {facts.map((fact) => (
        <li key={fact} className="rounded-full bg-park/10 px-2 py-0.5 text-park">
          {fact}
        </li>
      ))}
    </ul>
  );
}

function Hop({ from, to }: { from?: Place; to?: Place }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-4 sm:grid-cols-[7rem_1fr]">
      <span />
      <p className="border-l-2 border-dashed border-ink/20 py-3 pl-5 text-xs text-ink-soft">
        {from && to && from !== to ? `${distanceKm(from, to).toFixed(1)} km to the next stop` : "Short break"}
      </p>
    </div>
  );
}
