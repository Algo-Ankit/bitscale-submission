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

  return {
    async get<T>(kind: LookupKind, parts: (string | number)[], load: () => Promise<T>, keep = () => true): Promise<T> {
      const key = `${kind}:${lookupKey(parts)}`;
      if (key.length > MAX_KEY_LENGTH) return load();

      const found = entries.get(key);
      if (found && found.expires > now()) {
        entries.delete(key);
        entries.set(key, found);
        return structuredClone((await found.value) as T);
      }
      if (found) entries.delete(key);

      const value = load();
      const entry: Entry = { expires: now() + TTL_MS[kind], value };
      entries.set(key, entry);
      while (entries.size > maxEntries) entries.delete(entries.keys().next().value as string);

      const forget = () => {
        if (entries.get(key) === entry) entries.delete(key);
      };
      try {
        const result = await value;
        if (!worthKeeping(result) || !keep()) forget();
        return structuredClone(result);
      } catch (error) {
        forget();
        throw error;
      }
    },
    size: () => entries.size,
  };
}
