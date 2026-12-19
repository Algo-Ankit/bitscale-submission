const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const TTL_MS = {
  city: 24 * HOUR,
  area: 24 * HOUR,
  places: 6 * HOUR,
  weather: 30 * MINUTE,
} as const;

export type LookupKind = keyof typeof TTL_MS;

const DEFAULT_MAX_ENTRIES = 500;
const MAX_KEY_LENGTH = 300;

export interface LookupCache {
  get<T>(kind: LookupKind, parts: (string | number)[], load: () => Promise<T>, keep?: () => boolean): Promise<T>;
  size(): number;
}

interface Entry {
  expires: number;
  value: Promise<unknown>;
  kept: Promise<boolean>;
}

export function lookupKey(parts: (string | number)[]): string {
  return JSON.stringify(parts.map((part) => (typeof part === "string" ? part.trim().replace(/\s+/g, " ").toLowerCase() : part)));
}

function worthKeeping(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  return !Array.isArray(value) || value.length > 0;
}

export function createLookupCache({ maxEntries = DEFAULT_MAX_ENTRIES, now = Date.now } = {}): LookupCache {
  const entries = new Map<string, Entry>();

  async function get<T>(kind: LookupKind, parts: (string | number)[], load: () => Promise<T>, keep = () => true): Promise<T> {
    const key = `${kind}:${lookupKey(parts)}`;
    if (key.length > MAX_KEY_LENGTH) return load();

    const found = entries.get(key);
    if (found && found.expires > now()) {
      entries.delete(key);
      entries.set(key, found);
      if (await found.kept) return structuredClone((await found.value) as T);
      return get(kind, parts, load, keep);
    }
    if (found) entries.delete(key);

    const value = load();
    let settle!: (kept: boolean) => void;
    const entry: Entry = { expires: now() + TTL_MS[kind], value, kept: new Promise((resolve) => (settle = resolve)) };
    entries.set(key, entry);
    while (entries.size > maxEntries) entries.delete(entries.keys().next().value as string);

    const forget = () => {
      if (entries.get(key) === entry) entries.delete(key);
    };
    try {
      const result = await value;
      const kept = worthKeeping(result) && keep();
      if (!kept) forget();
      settle(kept);
      return structuredClone(result);
    } catch (error) {
      forget();
      settle(false);
      throw error;
    }
  }

  return { get, size: () => entries.size };
}
