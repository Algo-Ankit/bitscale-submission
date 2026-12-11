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
  start_time: string;
}

export const EMPTY_FORM: FormValues = {
  city: "",
  budget: "",
  available_time: "",
  mood: "",
  interests: "",
  constraints: "",
  start_time: "",
};

export function toFormValues(p: Preferences): FormValues {
  return {
    ...p,
    budget: String(p.budget),
    interests: p.interests.join(", "),
    constraints: p.constraints.join(", "),
    start_time: p.start_time ?? "",
  };
}

export function toPreferences(v: FormValues): Preferences {
  const list = (text: string) =>
    text
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  return {
    ...v,
    budget: Number(v.budget),
    interests: list(v.interests),
    constraints: list(v.constraints),
    start_time: v.start_time || undefined,
  };
}

interface Field {
  name: keyof FormValues;
  label: string;
  placeholder: string;
  hint?: string;
  required?: boolean;
  type?: string;
  span?: boolean;
}

const WHERE_AND_WHEN: Field[] = [
  { name: "city", label: "City", placeholder: "e.g. Bangalore, Paris, Tokyo", required: true, span: true },
  { name: "available_time", label: "Time you have", placeholder: "e.g. 4 hours", required: true },
  { name: "start_time", label: "Start around", placeholder: "10:00", hint: "Optional", type: "time" },
  {
    name: "budget",
    label: "Budget",
    placeholder: "e.g. 2000",
    hint: "Per person, local currency",
    required: true,
    type: "number",
    span: true,
  },
];

const ABOUT_YOU: Field[] = [
  { name: "mood", label: "Mood", placeholder: "e.g. Tired but wants something fun" },
  { name: "interests", label: "Interests", placeholder: "e.g. food, live music, walks", hint: "Separate with commas" },
  { name: "constraints", label: "Constraints", placeholder: "e.g. vegetarian, avoid crowds", hint: "Separate with commas" },
];

interface Props {
  values: FormValues;
  disabled: boolean;
  onChange(values: FormValues): void;
  onPreview(values?: FormValues): void;
  onSubmit(): void;
}

function sameValues(a: FormValues, b: FormValues): boolean {
  return (Object.keys(EMPTY_FORM) as (keyof FormValues)[]).every((key) => a[key] === b[key]);
}

export function PreferencesForm({ values, disabled, onChange, onPreview, onSubmit }: Props) {
  const hasText = Object.values(values).some((v) => v.trim() !== "");

  const renderField = (field: Field) => (
    <label key={field.name} className={field.span ? "col-span-2 block" : "block"}>
      <span className="flex items-baseline justify-between text-sm font-medium text-ink">
        <span>{field.label}</span>
        {field.required && <span className="text-[11px] font-normal text-muted">Required</span>}
      </span>
      <input
        name={field.name}
        type={field.type ?? "text"}
        value={values[field.name]}
        required={field.required}
        min={field.type === "number" ? 0 : undefined}
        placeholder={field.placeholder}
        onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
        className="mt-1.5 w-full rounded-xl border border-ink/14 bg-white/70 px-3.5 py-2.5 text-[0.94rem] text-ink placeholder:text-muted/45 transition-colors hover:border-ink/28 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-sun/50 disabled:bg-white/35"
      />
      {field.hint && <span className="mt-1 block text-xs text-muted">{field.hint}</span>}
    </label>
  );

  return (
    <form
      data-section="Plan"
      className="glass p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Start from an example</p>
        {hasText && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(EMPTY_FORM)}
            className="text-xs font-medium text-muted underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink disabled:opacity-40"
          >
            Clear form
          </button>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => {
          const presetValues = toFormValues(preset.preferences);
          const active = sameValues(values, presetValues);
          return (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(presetValues)}
              onPointerEnter={() => onPreview(presetValues)}
              onPointerLeave={() => onPreview(undefined)}
              onFocus={() => onPreview(presetValues)}
              onBlur={() => onPreview(undefined)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-[color,background-color,border-color,transform] active:scale-[0.97] disabled:opacity-50 ${
                active
                  ? "border-sun bg-white text-ink shadow-xs"
                  : "border-ink/10 bg-white/35 text-muted hover:border-sun/60 hover:bg-white/35 hover:text-ink"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <fieldset disabled={disabled} className="mt-5 border-t border-ink/8 pt-5">
        <legend className="font-display text-sm font-semibold tracking-tight text-ink">Where and when</legend>
        <div className="mt-2.5 grid grid-cols-2 gap-3">{WHERE_AND_WHEN.map(renderField)}</div>
      </fieldset>

      <fieldset disabled={disabled} className="mt-5 border-t border-ink/8 pt-5">
        <legend className="font-display text-sm font-semibold tracking-tight text-ink">About you</legend>
        <div className="mt-2.5 space-y-3">{ABOUT_YOU.map(renderField)}</div>
      </fieldset>

      <button
        type="submit"
        disabled={disabled}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 font-display text-base font-semibold text-white shadow-[0_6px_18px_rgb(28_36_48/0.2)] transition-all hover:bg-ink/90 active:scale-[0.97] disabled:opacity-60"
      >
        {disabled ? (
          <>
            <span aria-hidden className="relative grid size-4 place-items-center">
              <span className="animate-ripple absolute inset-0 rounded-full bg-sun/60" />
              <span className="size-3 rounded-full bg-sun" />
            </span>
            Planning your Saturday…
          </>
        ) : (
          "Plan my Saturday"
        )}
      </button>
      <JsonImport onImport={(preferences) => onChange(toFormValues(preferences))} />
    </form>
  );
}
