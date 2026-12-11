"use client";

import type { Preferences } from "@/lib/domain";
import { JsonImport } from "./json-import";
import { PRESETS } from "./presets";

export interface FormValues {
  city: string;
  budget: string;
  available_time: string;
  mood: string;
  interests: string;
  constraints: string;
}

export function toFormValues(p: Preferences): FormValues {
  return { ...p, budget: String(p.budget), interests: p.interests.join(", "), constraints: p.constraints.join(", ") };
}

export function toPreferences(v: FormValues): Preferences {
  const list = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean);
  return { ...v, budget: Number(v.budget), interests: list(v.interests), constraints: list(v.constraints) };
}

const FIELDS: { name: keyof FormValues; label: string; hint?: string; type?: string }[] = [
  { name: "city", label: "City" },
  { name: "budget", label: "Budget", hint: "Per person, in local currency", type: "number" },
  { name: "available_time", label: "Time you have", hint: "e.g. 4 hours" },
  { name: "mood", label: "Mood", hint: "e.g. tired but wants to do something fun" },
  { name: "interests", label: "Interests", hint: "Comma separated" },
  { name: "constraints", label: "Constraints", hint: "Comma separated, e.g. vegetarian" },
];

interface Props {
  values: FormValues;
  disabled: boolean;
  onChange(values: FormValues): void;
  onSubmit(): void;
}

export function PreferencesForm({ values, disabled, onChange, onSubmit }: Props) {
  return (
    <form
      className="rounded-3xl bg-white p-6 shadow-[0_1px_0_#c9d5e0]"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-sm text-ink-soft">Try one</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange(toFormValues(preset.preferences))}
            className="rounded-full border border-ink/15 px-3 py-1 text-sm hover:border-ink/40 disabled:opacity-50"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <JsonImport onImport={(preferences) => onChange(toFormValues(preferences))} />

      <div className="mt-6 space-y-4">
        {FIELDS.map((field) => (
          <label key={field.name} className="block">
            <span className="font-medium">{field.label}</span>
            <input
              name={field.name}
              type={field.type ?? "text"}
              value={values[field.name]}
              required={field.name !== "mood" && field.name !== "interests" && field.name !== "constraints"}
              min={field.type === "number" ? 1 : undefined}
              placeholder={field.hint}
              onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
              className="mt-1 w-full rounded-xl border border-ink/15 bg-haze/50 px-3 py-2 placeholder:text-ink-soft/70"
            />
          </label>
        ))}
      </div>

      <button
        type="submit"
        disabled={disabled}
        className="mt-6 w-full rounded-full bg-ink px-5 py-3 font-display text-lg font-semibold text-white disabled:opacity-60"
      >
        {disabled ? "Planning…" : "Plan my Saturday"}
      </button>
    </form>
  );
}
