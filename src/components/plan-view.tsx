import type { AgentEvent } from "@/lib/agent/events";
import type { Place, Plan } from "@/lib/domain";
import { distanceKm } from "@/lib/geo";

type PlanEvent = Extract<AgentEvent, { type: "plan" }>;

export function PlanView({ result, budget }: { result: PlanEvent; budget: number }) {
  const { plan, check, places } = result;
  return (
    <article className="rounded-3xl bg-white p-6 sm:p-8">
      <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">{plan.headline}</h2>
      <p className="mt-3 max-w-prose text-lg text-ink-soft">{plan.summary}</p>

      <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
        <Stat label="Estimated spend" value={`${check.total_cost} of ${budget}`} />
        <Stat label="Duration" value={`${Math.floor(check.total_minutes / 60)}h ${check.total_minutes % 60}m`} />
        <Stat label="Getting around" value={String(plan.travel_cost)} />
      </dl>

      {check.issues.length > 0 && (
        <ul className="mt-6 space-y-2">
          {check.issues.map((issue) => (
            <li
              key={issue.message}
              className={`rounded-xl px-4 py-2 text-sm ${issue.severity === "error" ? "bg-brick/10 text-brick" : "bg-marigold/20"}`}
            >
              {issue.message}
            </li>
          ))}
        </ul>
      )}

      <ol className="mt-8">
        {plan.stops.map((stop, i) => (
          <li key={`${stop.start}-${stop.title}`}>
            {i > 0 && <Hop from={places[plan.stops[i - 1].place_id ?? ""]} to={places[stop.place_id ?? ""]} />}
            <Stop stop={stop} place={places[stop.place_id ?? ""]} />
          </li>
        ))}
      </ol>

      {plan.tradeoffs.length > 0 && (
        <section className="mt-8">
          <h3 className="font-display text-xl font-semibold">Trade-offs I made</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {plan.tradeoffs.map((tradeoff) => (
              <li key={tradeoff}>{tradeoff}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-2xl bg-haze p-4">
        <h3 className="font-display text-xl font-semibold">If plans change</h3>
        <p className="mt-1">{plan.backup_plan}</p>
      </section>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="font-display text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Stop({ stop, place }: { stop: Plan["stops"][number]; place?: Place }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-4 sm:grid-cols-[7rem_1fr]">
      <div className="text-right">
        <span className="inline-block rounded-lg bg-marigold px-2 py-1 font-display text-xl font-bold tabular-nums sm:text-2xl">
          {stop.start}
        </span>
        <p className="mt-1 text-sm tabular-nums text-ink-soft">to {stop.end}</p>
      </div>
      <div className="border-l-2 border-ink/10 pb-2 pl-5">
        <h4 className="font-display text-xl font-semibold">{stop.title}</h4>
        <p className="mt-1 text-sm text-ink-soft">
          {place ? (
            <>
              {place.name}, {place.category.replaceAll("_", " ")}{" "}
              <a
                className="underline decoration-marigold decoration-2 underline-offset-2"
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
        <p className="mt-2">{stop.why}</p>
        <p className="mt-1 text-sm font-medium tabular-nums">Spend about {stop.estimated_cost}</p>
      </div>
    </div>
  );
}

const WHEELCHAIR: Record<string, string> = { yes: "Wheelchair accessible", limited: "Limited wheelchair access", no: "Not wheelchair accessible" };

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
      <p className="border-l-2 border-dashed border-ink/20 py-3 pl-5 text-sm text-ink-soft">
        {from && to && from !== to ? `${distanceKm(from, to).toFixed(1)} km hop` : "Short break"}
      </p>
    </div>
  );
}
