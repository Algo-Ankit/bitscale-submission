import type { PlanRequest } from "@/lib/domain";
import { requestSummary } from "@/lib/request-summary";

interface Props {
  request: PlanRequest;
  disabled: boolean;
  onEdit: () => void;
}

/** On wide screens a finished plan gets the room: the form folds into this short card beside it. */
export function RequestCard({ request, disabled, onEdit }: Props) {
  const summary = requestSummary(request.preferences, request.clarifications);
  const rows: [string, string | undefined][] = [
    ["When", summary.when],
    ["Who", summary.party],
    ["Budget", summary.spend],
    ["Mood", summary.mood],
    ["Changed", summary.change],
  ];
  return (
    <section aria-label="Your request" className="glass animate-rise p-5">
      <p className="text-[13px] text-muted">You asked for</p>
      <h2 className="mt-0.5 font-display text-xl font-semibold tracking-[-0.01em] text-ink">
        {summary.place}
      </h2>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map(([term, value]) =>
          value ? (
            <div key={term} className="grid grid-cols-[4.5rem_1fr] gap-2">
              <dt className="text-muted">{term}</dt>
              <dd className="line-clamp-3 text-ink-2">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <button type="button" onClick={onEdit} disabled={disabled} className="btn btn-secondary btn-sm mt-4">
        Change details
      </button>
    </section>
  );
}
