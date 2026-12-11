/** Currencies for the countries people plan in most. Anything else shows a plain number. */
const CURRENCY_BY_COUNTRY: Record<string, string> = {
  in: "INR", np: "NPR", lk: "LKR", bd: "BDT", pk: "PKR",
  ae: "AED", sa: "SAR", qa: "QAR", sg: "SGD", my: "MYR", th: "THB", id: "IDR", vn: "VND", ph: "PHP",
  jp: "JPY", kr: "KRW", cn: "CNY", hk: "HKD", tw: "TWD", au: "AUD", nz: "NZD",
  us: "USD", ca: "CAD", mx: "MXN", br: "BRL", gb: "GBP", ch: "CHF", se: "SEK", no: "NOK", dk: "DKK",
  fr: "EUR", de: "EUR", es: "EUR", it: "EUR", nl: "EUR", pt: "EUR", ie: "EUR", be: "EUR", at: "EUR",
  fi: "EUR", gr: "EUR",
};

export function currencyFor(countryCode?: string): string | undefined {
  return countryCode ? CURRENCY_BY_COUNTRY[countryCode.toLowerCase()] : undefined;
}

/** Formats an amount the way people read prices where they are: "₹4,800", "€12", or "4,800" when unsure. */
export function money(amount: number, countryCode?: string): string {
  const currency = currencyFor(countryCode);
  const rounded = Math.round(amount);
  const locale = currency === "INR" ? "en-IN" : undefined;
  return currency
    ? new Intl.NumberFormat(locale ?? "en", { style: "currency", currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(rounded)
    : new Intl.NumberFormat("en").format(rounded);
}
