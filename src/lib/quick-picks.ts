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
  madras: "chennai",
  calcutta: "kolkata",
  gurgaon: "gurugram",
  cochin: "kochi",
  trivandrum: "thiruvananthapuram",
  mysore: "mysuru",
  baroda: "vadodara",
};

/** Big Indian cities, so budget picks show rupees there too. Anything else shows plain numbers. */
const INDIAN_CITIES = new Set([
  "bengaluru", "mumbai", "delhi", "pune", "chennai", "hyderabad", "kolkata", "ahmedabad", "jaipur", "gurugram",
  "noida", "ghaziabad", "faridabad", "navi mumbai", "thane", "kochi", "goa", "panaji", "chandigarh", "lucknow",
  "indore", "bhopal", "nagpur", "surat", "vadodara", "mysuru", "coimbatore", "visakhapatnam", "thiruvananthapuram",
  "bhubaneswar", "guwahati", "dehradun", "amritsar", "udaipur", "varanasi", "pondicherry", "puducherry", "shillong",
]);

const normal = (city: string) => {
  const key = city.trim().toLowerCase().split(",")[0].trim();
  return OTHER_NAMES[key] ?? key;
};

export function sameCity(typed: string, pick: string): boolean {
  return typed.trim() !== "" && normal(typed) === normal(pick);
}

/** Budget picks are rupee amounts, shown only while the city is empty or in India. */
export function usesRupees(city: string): boolean {
  return city.trim() === "" || INDIAN_CITIES.has(normal(city)) || /\bindia\b/i.test(city);
}

export function budgetLabel(amount: number, rupees: boolean): string {
  const digits = new Intl.NumberFormat("en-IN").format(amount);
  return rupees ? `₹${digits}` : digits;
}
