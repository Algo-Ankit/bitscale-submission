/** Quick picks on the form: a tap fills the field, the field stays the source of truth. */
export const CITY_PICKS = ["Bengaluru", "Mumbai", "Delhi", "Pune"] as const;

export const TIME_PICKS = [
  { label: "2 hours", value: "2 hours" },
  { label: "4 hours", value: "4 hours" },
  { label: "Whole day", value: "8 hours" },
] as const;

export const BUDGET_PICKS = [800, 1500, 3000] as const;

const OTHER_NAMES: Record<string, string> = {
  bangalore: "bengaluru",
  bombay: "mumbai",
  "new delhi": "delhi",
  poona: "pune",
};

const normal = (city: string) => {
  const key = city.trim().toLowerCase().split(",")[0].trim();
  return OTHER_NAMES[key] ?? key;
};

export function sameCity(typed: string, pick: string): boolean {
  return typed.trim() !== "" && normal(typed) === normal(pick);
}

/** The budget chips show rupees until the person picks a city outside India's quick picks. */
export function usesRupees(city: string): boolean {
  return city.trim() === "" || CITY_PICKS.some((pick) => sameCity(city, pick));
}

export function budgetLabel(amount: number, rupees: boolean): string {
  const digits = new Intl.NumberFormat("en-IN").format(amount);
  return rupees ? `₹${digits}` : digits;
}
