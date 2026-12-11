import type { Preferences } from "@/lib/domain";

export const PRESETS: { label: string; preferences: Preferences }[] = [
  {
    label: "Tired foodie in Bangalore",
    preferences: {
      city: "Bangalore",
      budget: 2000, people: 1,
      available_time: "4 hours",
      mood: "tired but wants to do something fun",
      interests: ["food", "music", "walks"],
      constraints: ["vegetarian", "avoid crowded places"],
    },
  },
  {
    label: "Vague request",
    preferences: { city: "Springfield", budget: 60, people: 1, available_time: "3 hours", mood: "", interests: [], constraints: [] },
  },
  {
    label: "Tiny budget in Paris",
    preferences: {
      city: "Paris, France",
      budget: 15, people: 1,
      available_time: "5 hours",
      mood: "curious and restless",
      interests: ["art", "coffee", "bookshops"],
      constraints: ["no long queues"],
    },
  },
  {
    label: "Four friends in Mumbai",
    preferences: {
      city: "Mumbai",
      budget: 1200,
      people: 4,
      available_time: "5 hours",
      start_time: "16:00",
      mood: "social and up for anything",
      interests: ["street food", "sea views", "live music"],
      constraints: [],
    },
  },
];
