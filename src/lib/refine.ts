export const REFINE_QUESTION = "How should the plan change?";
export const MAX_ANSWERS = 6;
export const MAX_EXCLUDED_PLACES = 40;

interface Answer {
  question: string;
  answer: string;
}

interface Feedback {
  stop: { title: string; place_id?: string };
  place?: { id: string; name: string };
  reason: string;
}

/** Keeps the answers to the planner's own questions and only the newest refinements, in the order they were given. */
export function mergeAnswers<T extends Answer>(previous: T[], more: T[]): T[] {
  const all = [...previous, ...more];
  const refines = all.filter((item) => item.question === REFINE_QUESTION);
  const asks = all.filter((item) => item.question !== REFINE_QUESTION);
  const keptAsks = asks.slice(0, MAX_ANSWERS - (refines.length > 0 ? 1 : 0));
  const room = MAX_ANSWERS - keptAsks.length;
  const kept = new Set<T>([...keptAsks, ...(room > 0 ? refines.slice(-room) : [])]);
  return all.filter((item) => kept.has(item));
}

/** Every place the user swapped out, once each, newest last. */
export function mergeExcluded(previous: string[], more: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const id of [...previous, ...more].reverse()) {
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged.slice(0, MAX_EXCLUDED_PLACES).reverse();
}

export function replaceRequest({ stop, place, reason }: Feedback): { answer: string; exclude: string[] } {
  const what = place ? `"${stop.title}" at ${place.name}` : `"${stop.title}"`;
  const id = place?.id ?? stop.place_id;
  return {
    answer: `Replace ${what}${reason ? ` because: ${reason}` : ""}. Use a different place there and keep the other stops if they still fit.`,
    exclude: id ? [id] : [],
  };
}
