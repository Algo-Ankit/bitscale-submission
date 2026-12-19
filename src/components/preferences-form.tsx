"use client";

import { useState, useSyncExternalStore } from "react";
import { MAX_PEOPLE, parsePeople, type Preferences } from "@/lib/domain";
import { DEFAULT_TIMEZONE, dayChoicesFrom, defaultPlanDate, isTimeZone, todayIn } from "@/lib/plan-day";
import { moodOf, skyScene } from "@/lib/sky";
import { clockMinutes } from "@/lib/time";
import { JsonImport } from "./json-import";
import { PRESETS } from "./presets";

export interface FormValues {
  city: string;
  area: string;
  origin: string;
  budget: string;
  people: string;
  available_time: string;
  mood: string;
  interests: string;
  constraints: string;
  start_time: string;
  date: string;
}

export const EMPTY_FORM: FormValues = {
  city: "",
  area: "",
  origin: "",
  budget: "",
  people: "",
  available_time: "",
  mood: "",
  interests: "",
  constraints: "",
  start_time: "",
  date: "",
};

export function toFormValues(p: Preferences): FormValues {
  return {
    ...p,
    budget: String(p.budget),
    people: p.people > 1 ? String(p.people) : "",
    interests: p.interests.join(", "),
    constraints: p.constraints.join(", "),
    start_time: p.start_time ?? "",
    date: p.date ?? "",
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
    people: parsePeople(v.people),
    interests: list(v.interests),
    constraints: list(v.constraints),
    start_time: v.start_time || undefined,
    date: v.date || undefined,
    area: v.area.trim() || undefined,
    origin: parseOrigin(v.origin),
  };
}

function browserZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isTimeZone(zone) ? zone : DEFAULT_TIMEZONE;
}

/** Fills in the day and time zone where the person is, so the server never has to guess. */
export function withPlanDay(preferences: Preferences, now = new Date()): Preferences {
  const timezone = browserZone();
  const stale = !preferences.date || preferences.date < todayIn(timezone, now);
  return { ...preferences, date: stale ? defaultPlanDate(now, timezone) : preferences.date, timezone };
}

const noSubscribe = () => () => undefined;

function dayKey(): string {
  const zone = browserZone();
  const now = new Date();
  return `${todayIn(zone, now)} ${defaultPlanDate(now, zone)}`;
}

interface Field {
  name: keyof FormValues;
  label: string;
  placeholder: string;
  note?: string;
  required?: boolean;
  type?: string;
  span?: boolean;
}

const WHERE: Field[] = [
  { name: "city", label: "City", placeholder: "Bangalore, Paris, Tokyo…", required: true, span: true },
];

const WHEN: Field[] = [
  { name: "available_time", label: "Time you have", placeholder: "4 hours", required: true },
  { name: "start_time", label: "Start around", placeholder: "10:00", type: "time" },
  {
    name: "budget",
    label: "Budget",
    placeholder: "2000",
    note: "Per person",
    required: true,
    type: "number",
  },
  { name: "people", label: "People", placeholder: "1", note: "Including you", type: "number" },
];

const ABOUT_YOU: Field[] = [
  { name: "mood", label: "Mood", placeholder: "Tired but wants something fun", span: true },
  { name: "interests", label: "Interests", placeholder: "food, live music, walks", note: "Comma separated", span: true },
  { name: "constraints", label: "Constraints", placeholder: "vegetarian, avoid crowds", note: "Comma separated", span: true },
];

const MOODS = ["tired", "chill", "curious", "energetic", "romantic"];

interface Props {
  values: FormValues;
  disabled: boolean;
  onChange(values: FormValues): void;
  onPreview(values?: FormValues): void;
  onSubmit(): void;
}

function sameValues(a: FormValues, b: FormValues): boolean {
  return (Object.keys(EMPTY_FORM) as (keyof FormValues)[]).every((key) => key === "date" || a[key] === b[key]);
}

function skySwatch(values: FormValues): string {
  const hour = values.start_time ? clockMinutes(values.start_time) / 60 : 10;
  const { top, horizon } = skyScene({ hour, mood: moodOf(values.mood) });
  return `linear-gradient(160deg, ${top}, ${horizon})`;
}

export function PreferencesForm({ values, disabled, onChange, onPreview, onSubmit }: Props) {
  const hasText = Object.entries(values).some(([key, v]) => key !== "date" && v.trim() !== "");

  const previewProps = (next: FormValues) => ({
    onPointerEnter: () => onPreview(next),
    onPointerLeave: () => onPreview(undefined),
    onFocus: () => onPreview(next),
    onBlur: () => onPreview(undefined),
  });

  const renderField = (field: Field) => (
    <label key={field.name} className={`field-cell ${field.span ? "col-span-2" : ""}`}>
      <span className="field-label flex items-baseline justify-between gap-2">
        <span className="whitespace-nowrap">
          {field.label}
          {field.required && <span aria-hidden className="ml-1 inline-block size-1.5 rounded-full bg-sun align-middle" />}
        </span>
        {field.note && (
          <span className="truncate font-normal normal-case tracking-normal text-muted/70">{field.note}</span>
        )}
      </span>
      <input
        name={field.name}
        type={field.type ?? "text"}
        value={values[field.name]}
        required={field.required}
        min={field.name === "people" ? 1 : field.type === "number" ? 0 : undefined}
        max={field.name === "people" ? MAX_PEOPLE : undefined}
        inputMode={field.type === "number" ? "numeric" : undefined}
        placeholder={field.placeholder}
        onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
        className="mt-0.5 w-full bg-transparent text-[0.97rem] text-ink placeholder:text-muted/40 focus:outline-none"
      />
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
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Start from an example</p>
        {hasText && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...EMPTY_FORM, date: values.date })}
            className="rounded-full px-2 py-0.5 text-xs font-medium text-muted transition-colors hover:bg-white/60 hover:text-ink disabled:opacity-40"
          >
            Clear
          </button>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => {
          const presetValues = { ...toFormValues(preset.preferences), date: values.date };
          const active = sameValues(values, presetValues);
          return (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(presetValues)}
              {...previewProps(presetValues)}
              className={`flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-xs font-medium transition-[color,background-color,box-shadow,transform] active:scale-[0.96] disabled:opacity-50 ${
                active
                  ? "bg-white text-ink shadow-[0_0_0_2px_var(--color-sun),0_4px_12px_-4px_rgb(60_40_110/0.3)]"
                  : "bg-white/40 text-ink-2 hover:bg-white/75 hover:text-ink"
              }`}
            >
              <span
                aria-hidden
                className="size-5 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.8)]"
                style={{ background: skySwatch(presetValues) }}
              />
              {preset.label}
            </button>
          );
        })}
      </div>

      <fieldset disabled={disabled} className="mt-5">
        <legend className="flex w-full items-center justify-between font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
          Where and when
          <span className="flex items-center gap-1 normal-case tracking-normal">
            <span aria-hidden className="size-1.5 rounded-full bg-sun" />
            required
          </span>
        </legend>
        <div className="field-group mt-2 grid-cols-2">
          {WHERE.map(renderField)}
          <StartingPoint values={values} onChange={onChange} />
          <DayPicker values={values} onChange={onChange} />
          {WHEN.map(renderField)}
        </div>
      </fieldset>

      <fieldset disabled={disabled} className="mt-5">
        <legend className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted">About you</legend>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Quick moods">
          {MOODS.map((mood) => {
            const next = { ...values, mood };
            const active = values.mood.trim().toLowerCase() === mood;
            return (
              <button
                key={mood}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(next)}
                {...previewProps(next)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-[color,background-color,transform] active:scale-[0.94] ${
                  active ? "bg-ink text-white" : "bg-white/40 text-ink-2 hover:bg-white/75 hover:text-ink"
                }`}
              >
                {mood}
              </button>
            );
          })}
        </div>
        <div className="field-group mt-2.5 grid-cols-2">{ABOUT_YOU.map(renderField)}</div>
      </fieldset>

      <button
        type="submit"
        disabled={disabled}
        className="submit-sheen mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3.5 font-display text-base font-semibold text-white shadow-[0_10px_24px_-10px_rgb(29_26_51/0.7)] transition-[background-color,transform,box-shadow] hover:shadow-[0_14px_30px_-10px_rgb(29_26_51/0.8)] active:scale-[0.97] disabled:opacity-60"
      >
        {disabled ? (
          <>
            <span aria-hidden className="relative grid size-4 place-items-center">
              <span className="animate-ripple absolute inset-0 rounded-full bg-sun/60" />
              <span className="size-3 rounded-full bg-sun" />
            </span>
            Planning your day…
          </>
        ) : (
          <>
            <span aria-hidden className="size-3 rounded-full bg-sun shadow-[0_0_12px_2px_rgb(240_176_44/0.7)]" />
            Plan my day
          </>
        )}
      </button>
      <JsonImport onImport={(preferences) => onChange(toFormValues(preferences))} />
    </form>
  );
}

function DayPicker({ values, onChange }: { values: FormValues; onChange(values: FormValues): void }) {
  const key = useSyncExternalStore(noSubscribe, dayKey, () => "");
  const [today, fallback] = key.split(" ");
  const choices = today ? dayChoicesFrom(today) : [];
  const picked = choices.some((choice) => choice.date === values.date) ? values.date : fallback;
  return (
    <div className="field-cell col-span-2">
      <span id="day-label" className="field-label">
        Day
      </span>
      <div role="group" aria-labelledby="day-label" className="-mx-1 mt-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
        {choices.map((choice) => {
          const active = choice.date === picked;
          return (
            <button
              key={choice.date}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...values, date: choice.date })}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-[color,background-color,transform] active:scale-[0.94] ${
                active ? "bg-ink text-white" : "bg-white/40 text-ink-2 hover:bg-white/75 hover:text-ink"
              }`}
            >
              {choice.label}
            </button>
          );
        })}
      </div>
    </div>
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
    <div className="field-cell col-span-2">
      <label htmlFor="area" className="field-label flex items-baseline justify-between gap-2">
        <span className="whitespace-nowrap">Starting from</span>
        <span className="truncate font-normal normal-case tracking-normal text-muted/70">Optional</span>
      </label>
      <input
        id="area"
        name="area"
        value={values.area}
        placeholder="Sector 57, Indiranagar, Le Marais…"
        onChange={(event) => onChange({ ...values, area: event.target.value })}
        className="mt-0.5 w-full bg-transparent text-[0.97rem] text-ink placeholder:text-muted/40 focus:outline-none"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        {usingDevice ? (
          <>
            <span className="font-medium text-ink">Using your current location</span>
            <button
              type="button"
              onClick={() => onChange({ ...values, origin: "" })}
              className="rounded-full px-2 py-0.5 font-medium transition-colors hover:bg-white/60 hover:text-ink"
            >
              Stop using it
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locate.status === "locating"}
            className="rounded-full bg-white/40 px-2.5 py-0.5 font-medium text-ink-2 transition-colors hover:bg-white/75 hover:text-ink disabled:opacity-60"
          >
            {locate.status === "locating" ? "Finding you…" : "Use my location"}
          </button>
        )}
        <span>Stops stay near here; getting there counts in your time.</span>
      </div>
      {locate.status === "error" && <p className="mt-1 text-xs text-ink">{locate.message}</p>}
    </div>
  );
}
