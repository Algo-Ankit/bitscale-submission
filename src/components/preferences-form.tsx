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

interface Field {
  name: keyof FormValues;
  label: string;
  placeholder: string;
  hint?: string;
  required?: boolean;
  type?: string;
}

const WHERE_AND_WHEN: Field[] = [
  { name: "city", label: "City", placeholder: "Bangalore", required: true },
  { name: "available_time", label: "Time you have", placeholder: "4 hours", required: true },
  { name: "budget", label: "Budget", placeholder: "2000", hint: "Per person, local currency", required: true, type: "number" },
];

const ABOUT_YOU: Field[] = [
  { name: "mood", label: "Mood", placeholder: "Tired but wants to do something fun" },
  { name: "interests", label: "Interests", placeholder: "food, music, walks", hint: "Separate with commas" },
  { name: "constraints", label: "Constraints", placeholder: "vegetarian, avoid crowds", hint: "Separate with commas" },
];

interface Props {
  values: FormValues;
  disabled: boolean;
  onChange(values: FormValues): void;
  onSubmit(): void;
}

export function PreferencesForm({ values, disabled, onChange, onSubmit }: Props) {
  const input = (field: Field) => (
    <label key={field.name} className={field.name === "city" ? "col-span-2 block" : "block"}>
      <span className="text-sm font-medium">{field.label}</span>
      <input
        name={field.name}
        type={field.type ?? "text"}
        value={values[field.name]}
        required={field.required}
        min={field.type === "number" ? 0 : undefined}
        placeholder={field.placeholder}
        onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
        className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 placeholder:text-ink-soft/60 hover:border-ink/30"
      />
      {field.hint && <span className="mt-1 block text-xs text-ink-soft">{field.hint}</span>}
    </label>
  );

  return (
    <form
      className="rounded-2xl border border-ink/10 bg-white p-5 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-sm text-ink-soft">Start from an example</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange(toFormValues(preset.preferences))}
            className="rounded-full bg-haze px-3 py-1 text-sm hover:bg-marigold/30 disabled:opacity-50"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <fieldset disabled={disabled} className="mt-5">
        <legend className="font-display font-semibold">Where and when</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">{WHERE_AND_WHEN.map(input)}</div>
      </fieldset>

      <fieldset disabled={disabled} className="mt-5 space-y-3">
        <legend className="font-display font-semibold">About you</legend>
        <div className="mt-2 space-y-3">{ABOUT_YOU.map(input)}</div>
      </fieldset>

      <button
        type="submit"
        disabled={disabled}
        className="mt-6 w-full rounded-full bg-ink px-5 py-3 font-display text-lg font-semibold text-white hover:bg-ink/90 disabled:opacity-60"
      >
        {disabled ? "Planning your Saturday…" : "Plan my Saturday"}
      </button>
      <JsonImport onImport={(preferences) => onChange(toFormValues(preferences))} />
    </form>
  );
}
