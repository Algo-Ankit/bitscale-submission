"use client";

import { useState } from "react";
import { type Preferences, preferencesSchema } from "@/lib/domain";

export function JsonImport({ onImport }: { onImport(preferences: Preferences): void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  function importJson() {
    try {
      const parsed = preferencesSchema.safeParse(JSON.parse(text));
      if (!parsed.success) return setError(parsed.error.issues[0].message);
      setError("");
      onImport(parsed.data);
    } catch {
      setError("That isn't valid JSON.");
    }
  }

  return (
    <details className="mt-5 border-t border-ink/8 pt-4 text-sm">
      <summary className="cursor-pointer select-none text-xs font-medium text-ink-soft transition-colors hover:text-ink">
        Paste JSON preferences instead
      </summary>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={6}
        aria-label="Preferences as JSON"
        placeholder='{ "city": "Bangalore", "budget": 2000, "available_time": "4 hours", ... }'
        className="mt-2.5 w-full rounded-xl border border-ink/15 bg-white p-3 font-mono text-xs placeholder:text-ink-soft/45 focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-marigold/50"
      />
      {error && <p className="mt-1.5 text-xs text-brick">{error}</p>}
      <button
        type="button"
        onClick={importJson}
        className="mt-2 rounded-full border border-ink/15 bg-haze/70 px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/35 hover:bg-sand"
      >
        Fill the form
      </button>
    </details>
  );
}
