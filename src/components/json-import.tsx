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
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-ink-soft">Paste JSON instead</summary>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={7}
        aria-label="Preferences as JSON"
        placeholder='{ "city": "Bangalore", "budget": 2000, "available_time": "4 hours", ... }'
        className="mt-2 w-full rounded-xl border border-ink/15 bg-haze/50 p-3 font-mono text-xs"
      />
      {error && <p className="mt-1 text-brick">{error}</p>}
      <button type="button" onClick={importJson} className="mt-2 rounded-full border border-ink/20 px-3 py-1 hover:border-ink/50">
        Fill the form
      </button>
    </details>
  );
}
