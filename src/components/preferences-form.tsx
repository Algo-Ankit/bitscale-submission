"use client";

import { useState } from "react";
import type { Preferences } from "@/lib/domain";
import { JsonImport } from "./json-import";
import { PRESETS } from "./presets";

export interface FormValues {
  city: string;
  area: string;
  origin: string;
  budget: string;
  available_time: string;
  mood: string;
  interests: string;
  constraints: string;
  start_time: string;
}

export const EMPTY_FORM: FormValues = {
  city: "",
  area: "",
  origin: "",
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
    area: p.area ?? "",
    origin: p.origin ? `${p.origin.lat},${p.origin.lon}` : "",
  };
}

function parseOrigin(text: string): Preferences["origin"] {
  const [lat, lon] = text.split(",").map(Number);
  return text && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined;
}

const COORDINATE_DECIMALS = 4;
const roundCoordinate = (value: number) => Number(value.toFixed(COORDINATE_DECIMALS));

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
    area: v.area.trim() || undefined,
    origin: parseOrigin(v.origin),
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

const WHERE: Field[] = [
  { name: "city", label: "City", placeholder: "e.g. Bangalore, Paris, Tokyo", required: true, span: true },
];

const WHEN: Field[] = [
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
  onSubmit(): void;
}

function sameValues(a: FormValues, b: FormValues): boolean {
  return (Object.keys(EMPTY_FORM) as (keyof FormValues)[]).every((key) => a[key] === b[key]);
}

export function PreferencesForm({ values, disabled, onChange, onSubmit }: Props) {
  const hasText = Object.values(values).some((v) => v.trim() !== "");

  const renderField = (field: Field) => (
    <label key={field.name} className={field.span ? "col-span-2 block" : "block"}>
      <span className="flex items-baseline justify-between text-sm font-medium text-ink">
        <span>{field.label}</span>
        {field.required && <span className="text-[11px] font-normal text-ink-soft">Required</span>}
      </span>
      <input
        name={field.name}
        type={field.type ?? "text"}
        value={values[field.name]}
        required={field.required}
        min={field.type === "number" ? 0 : undefined}
        placeholder={field.placeholder}
        onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
        className="mt-1.5 w-full rounded-xl border border-ink/14 bg-white px-3.5 py-2.5 text-[0.94rem] text-ink placeholder:text-ink-soft/45 transition-colors hover:border-ink/28 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-marigold/50 disabled:bg-haze/50"
      />
      {field.hint && <span className="mt-1 block text-xs text-ink-soft">{field.hint}</span>}
    </label>
  );

  return (
    <form
      className="rounded-2xl border border-ink/10 bg-paper p-5 shadow-[0_10px_34px_rgb(26_40_54/0.06)] sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Start from an example</p>
        {hasText && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(EMPTY_FORM)}
            className="text-xs font-medium text-ink-soft underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink disabled:opacity-40"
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
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                active
                  ? "border-marigold bg-amber-wash text-ink shadow-2xs"
                  : "border-ink/10 bg-haze/80 text-ink-soft hover:border-marigold/60 hover:bg-amber-wash/70 hover:text-ink"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <fieldset disabled={disabled} className="mt-5 border-t border-ink/8 pt-5">
        <legend className="font-display text-sm font-semibold tracking-tight text-ink">Where and when</legend>
        <div className="mt-2.5 grid grid-cols-2 gap-3">
          {WHERE.map(renderField)}
          <StartingPoint values={values} onChange={onChange} />
          {WHEN.map(renderField)}
        </div>
      </fieldset>

      <fieldset disabled={disabled} className="mt-5 border-t border-ink/8 pt-5">
        <legend className="font-display text-sm font-semibold tracking-tight text-ink">About you</legend>
        <div className="mt-2.5 space-y-3">{ABOUT_YOU.map(renderField)}</div>
      </fieldset>

      <button
        type="submit"
        disabled={disabled}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 font-display text-base font-semibold text-white shadow-[0_6px_18px_rgb(26_40_54/0.2)] transition-all hover:bg-ink/90 active:scale-[0.99] disabled:opacity-60"
      >
        {disabled ? (
          <>
            <span
              aria-hidden
              className="size-4 rounded-full border-2 border-marigold border-t-transparent motion-safe:animate-spin"
            />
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

type LocateState = { status: "idle" } | { status: "locating" } | { status: "error"; message: string };

function StartingPoint({ values, onChange }: { values: FormValues; onChange(values: FormValues): void }) {
  const [locate, setLocate] = useState<LocateState>({ status: "idle" });
  const usingDevice = values.origin !== "";

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocate({ status: "error", message: "This browser can't share your location. Type your area instead." });
      return;
    }
    setLocate({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocate({ status: "idle" });
        onChange({ ...values, origin: `${roundCoordinate(coords.latitude)},${roundCoordinate(coords.longitude)}` });
      },
      () => setLocate({ status: "error", message: "Couldn't get your location. Allow it in the browser or type your area." }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="col-span-2">
      <label className="block">
        <span className="flex items-baseline justify-between text-sm font-medium text-ink">
          <span>Starting from</span>
          <span className="text-[11px] font-normal text-ink-soft">Optional</span>
        </span>
        <input
          name="area"
          value={values.area}
          placeholder="e.g. Sector 57, Indiranagar, Le Marais"
          onChange={(event) => onChange({ ...values, area: event.target.value })}
          className="mt-1.5 w-full rounded-xl border border-ink/14 bg-white px-3.5 py-2.5 text-[0.94rem] text-ink placeholder:text-ink-soft/45 transition-colors hover:border-ink/28 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-marigold/50 disabled:bg-haze/50"
        />
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
        {usingDevice ? (
          <>
            <span className="font-medium text-park">Using your current location</span>
            <button
              type="button"
              onClick={() => onChange({ ...values, origin: "" })}
              className="underline decoration-ink/25 underline-offset-2 hover:text-ink"
            >
              Stop using it
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locate.status === "locating"}
            className="font-medium text-ink underline decoration-marigold underline-offset-2 hover:decoration-ink disabled:opacity-60"
          >
            {locate.status === "locating" ? "Finding you…" : "Use my location"}
          </button>
        )}
        <span>Stops stay near here, and getting there counts in your time.</span>
      </div>
      {locate.status === "error" && <p className="mt-1 text-xs text-brick">{locate.message}</p>}
    </div>
  );
}
