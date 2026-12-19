import { budgetLabel, usesRupees } from "./quick-picks";
import { dayLabel } from "./share";

interface Request {
  city: string;
  date?: string;
  available_time: string;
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
  return {
    place: request.city.trim(),
    when: day ? `${day} · ${request.available_time}` : request.available_time,
    party: request.people === 1 ? "Just you" : `${request.people} people`,
    spend: `${budgetLabel(request.budget, usesRupees(request.city))} per person`,
    ...(mood && { mood }),
  };
}
