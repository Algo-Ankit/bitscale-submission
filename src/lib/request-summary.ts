import { displayTime } from "./display-time";
import { budgetLabel, usesRupees } from "./quick-picks";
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
}

/** The short "what you asked for" card shown beside a finished plan on wide screens. */
export function requestSummary(request: Request): RequestSummary {
  const day = dayLabel(request.date);
  const mood = request.mood.trim();
  const from = request.start_time ? `${request.available_time} from ${displayTime(request.start_time)}` : request.available_time;
  return {
    place: request.city.trim(),
    when: day ? `${day} · ${from}` : from,
    party: request.people === 1 ? "Just you" : `${request.people} people`,
    spend: `${budgetLabel(request.budget, usesRupees(request.city))} per person`,
    ...(mood && { mood }),
  };
}
