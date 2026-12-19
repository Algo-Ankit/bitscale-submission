import { displayTime } from "./display-time";
import { budgetLabel, usesRupees } from "./quick-picks";
import { REFINE_QUESTION } from "./refine";
import { dayLabel } from "./share";

interface Request {
  city: string;
  date?: string;
  available_time: string;
  start_time?: string;
  people: number;
  budget: number;
  mood: string;
}

export interface RequestSummary {
  place: string;
  when: string;
  party: string;
  spend: string;
  mood?: string;
  change?: string;
}

/** The last tweak asked for after the first plan, in short: "Make it cheaper", "start after lunch". */
function lastChange(clarifications: { question: string; answer: string }[]): string | undefined {
  const answer = clarifications.findLast((c) => c.question === REFINE_QUESTION)?.answer.trim();
  if (!answer) return undefined;
  const short = answer.split(/:|\. | because\b/)[0].trim();
  const chars = Array.from(short);
  return chars.length > 80 ? `${chars.slice(0, 79).join("")}…` : short;
}

/** The short "what you asked for" card shown beside a finished plan on wide screens. */
export function requestSummary(
  request: Request,
  clarifications: { question: string; answer: string }[] = [],
): RequestSummary {
  const change = lastChange(clarifications);
  const day = dayLabel(request.date);
  const mood = request.mood.trim();
  const from = request.start_time ? `${request.available_time} from ${displayTime(request.start_time)}` : request.available_time;
  return {
    place: request.city.trim(),
    when: day ? `${day} · ${from}` : from,
    party: request.people === 1 ? "Just you" : `${request.people} people`,
    spend: `${budgetLabel(request.budget, usesRupees(request.city))} per person`,
    ...(mood && { mood }),
    ...(change && { change }),
  };
}
