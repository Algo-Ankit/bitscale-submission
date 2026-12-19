"use client";

import { useState, useSyncExternalStore } from "react";
import { MAX_PEOPLE, parsePeople, type Preferences } from "@/lib/domain";
import { DEFAULT_TIMEZONE, dayChoicesFrom, defaultPlanDate, isTimeZone, pickPlanDate, todayIn } from "@/lib/plan-day";
import { JsonImport } from "./json-import";
import { BUDGET_PICKS, budgetLabel, CITY_PICKS, sameCity, TIME_PICKS, usesRupees } from "@/lib/quick-picks";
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
  return { ...preferences, date: pickPlanDate(preferences.date, timezone, now), timezone };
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
  picks?: Pick[];
  picksLabel?: string;
}

interface Pick {
  label: string;
  value: string;
  pressed(values: FormValues): boolean;
}

const WHERE: Field[] = [
  {
    name: "city",
    label: "City",
    placeholder: "Any city: Bengaluru, Pune, Paris…",
    required: true,
    span: true,
    picksLabel: "Popular places",
    picks: CITY_PICKS.map((city) => ({ label: city, value: city, pressed: (v) => sameCity(v.city, city) })),
  },
];

const TIME: Field = {
  name: "available_time",
  label: "Time you have",
  placeholder: "e.g. 3 hours",
  required: true,
  span: true,
  picksLabel: "Common lengths",
  picks: TIME_PICKS.map(({ label, value }) => ({
    label,
    value,
    pressed: (v) => v.available_time.trim().toLowerCase() === value,
  })),
};

const WHEN: Field[] = [
  { name: "start_time", label: "Start around", placeholder: "10:00", type: "time" },
  { name: "people", label: "People", placeholder: "1", note: "With you", type: "number" },
];

function budgetField(city: string): Field {
  const rupees = usesRupees(city);
  return {
    name: "budget",
    label: "Budget",
    placeholder: "e.g. 1200",
    note: "Per person",
    required: true,
    type: "number",
    span: true,
    picksLabel: "Typical amounts",
    picks: !rupees ? undefined : BUDGET_PICKS.map((amount) => ({
      label: budgetLabel(amount, rupees),
      value: String(amount),
      pressed: (v) => Number(v.budget) === amount && v.budget.trim() !== "",
    })),
  };
}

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

export function PreferencesForm({ values, disabled, onChange, onPreview, onSubmit }: Props) {
  const hasText = Object.entries(values).some(([key, v]) => key !== "date" && v.trim() !== "");

  const previewProps = (next: FormValues) => ({
    onPointerEnter: () => onPreview(next),
    onPointerLeave: () => onPreview(undefined),
    onFocus: () => onPreview(next),
    onBlur: () => onPreview(undefined),
  });

  const renderField = (field: Field) => (
    <div key={field.name} className={`field-cell ${field.span ? "col-span-2" : ""}`}>
      <label className="block">
        <span className="field-label flex items-baseline justify-between gap-2">
          <span className="whitespace-nowrap">
            {field.label}
            {field.required && <span aria-hidden className="ml-1 inline-block size-1.5 rounded-full bg-accent align-middle" />}
          </span>
          {field.note && (
            <span className="truncate font-normal normal-case tracking-normal text-muted">{field.note}</span>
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
          className="mt-0.5 w-full bg-transparent text-base text-ink placeholder:text-ink/65 focus:outline-none"
        />
      </label>
      {field.picks && (
        <div role="group" aria-label={field.picksLabel} className="mt-2 flex flex-wrap gap-1.5">
          {field.picks.map((pick) => (
            <button
              key={pick.value}
              type="button"
              aria-pressed={pick.pressed(values)}
              onClick={() => !pick.pressed(values) && onChange({ ...values, [field.name]: pick.value })}
              className="chip chip-sm"
            >
              {pick.label}
            </button>
          ))}
        </div>
      )}
    </div>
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
        <p className="text-[13px] font-medium text-muted">Try an example</p>
        {hasText && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...EMPTY_FORM, date: values.date })}
            className="btn-text btn-text-sm"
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
              className="chip chip-sm"
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <fieldset disabled={disabled} className="mt-5">
        <legend className="flex w-full items-center justify-between font-display text-lg font-semibold text-ink">
          Where and when
          <span aria-hidden className="flex items-center gap-1.5 font-sans text-[13px] font-medium text-muted">
            <span aria-hidden className="size-1.5 rounded-full bg-accent" />
            needed
          </span>
        </legend>
        <div className="field-group mt-2.5 grid-cols-2">
          {WHERE.map(renderField)}
          <StartingPoint values={values} onChange={onChange} />
          <DayPicker values={values} onChange={onChange} />
          {renderField(TIME)}
          {WHEN.map(renderField)}
          {renderField(budgetField(values.city))}
        </div>
      </fieldset>

      <fieldset disabled={disabled} className="mt-5">
        <legend className="font-display text-lg font-semibold text-ink">How you feel</legend>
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
                className="chip"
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
        aria-busy={disabled || undefined}
        className="btn btn-primary btn-block mt-6"
      >
        {disabled ? "Planning your day…" : "Plan my day"}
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
      <div role="group" aria-labelledby="day-label" className="mt-1.5 flex flex-wrap gap-1.5">
        {choices.map((choice) => {
          const active = choice.date === picked;
          return (
            <button
              key={choice.date}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...values, date: choice.date })}
              className="chip chip-sm"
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
        <span className="truncate font-normal normal-case tracking-normal text-muted">Optional</span>
      </label>
      <input
        id="area"
        name="area"
        value={values.area}
        placeholder="Sector 57, Indiranagar, Le Marais…"
        onChange={(event) => onChange({ ...values, area: event.target.value })}
        className="mt-0.5 w-full bg-transparent text-base text-ink placeholder:text-ink/65 focus:outline-none"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        {usingDevice ? (
          <>
            <span className="font-medium text-ink">Using your current location</span>
            <button
              type="button"
              onClick={() => onChange({ ...values, origin: "" })}
              className="btn-text btn-text-sm"
            >
              Stop using it
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locate.status === "locating"}
            className="chip chip-sm"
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
