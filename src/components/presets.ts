import type { Preferences } from "@/lib/domain";

export const PRESETS: { label: string; preferences: Preferences }[] = [
  {
    label: "Tired foodie in Bangalore",
    preferences: {
      city: "Bangalore",
      budget: 2000,
      available_time: "4 hours",
      mood: "tired but wants to do something fun",
      interests: ["food", "music", "walks"],
      constraints: ["vegetarian", "avoid crowded places"],
    },
  },
  {
    label: "Vague request",
    preferences: { city: "Springfield", budget: 60, available_time: "3 hours", mood: "", interests: [], constraints: [] },
  },
  {
    label: "Tiny budget in Paris",
    preferences: {
      city: "Paris, France",
      budget: 15,
      available_time: "5 hours",
      mood: "curious and restless",
      interests: ["art", "coffee", "bookshops"],
      constraints: ["no long queues"],
    },
  },
];
