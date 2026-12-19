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
      <summary className="cursor-pointer select-none text-sm font-medium text-muted transition-colors hover:text-ink">
        Paste JSON preferences instead
      </summary>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={6}
        aria-label="Preferences as JSON"
        placeholder='{ "city": "Bangalore", "budget": 2000, "available_time": "4 hours", ... }'
        className="field mt-2.5 font-mono text-sm"
      />
      {error && <p className="mt-1.5 text-xs text-alert">{error}</p>}
      <button
        type="button"
        onClick={importJson}
        className="btn btn-secondary btn-sm mt-2"
      >
        Fill the form
      </button>
    </details>
  );
}
