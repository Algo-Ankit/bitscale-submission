"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { encodeShare, shareMessage, whatsappLink } from "@/lib/share";
import type { PlanEvent } from "./plan-view";

interface Props {
  result: PlanEvent;
  budget: number;
  people: number;
  city?: string;
}

const BUTTON =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-[background-color,transform] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const noSubscribe = () => () => undefined;

export function ShareBar({ result, budget, people, city }: Props) {
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const encoded = useMemo(() => encodeShare({ result, budget, people, city }), [result, budget, people, city]);
  if (!encoded) return null;

  const link = `${origin}/p?d=${encoded}`;
  const message = shareMessage({
    headline: result.plan.headline,
    perPerson: result.check.total_cost,
    people,
    countryCode: result.country_code ?? result.start?.country_code,
    date: result.date ?? result.weather?.date,
  });

  async function copy() {
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: result.plan.headline, text: message, url: link }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={origin ? whatsappLink(message, link) : undefined}
        target="_blank"
        rel="noopener noreferrer"
        className={`${BUTTON} bg-ink text-white hover:bg-ink/85`}
      >
        Send on WhatsApp
      </a>
      <button type="button" onClick={copy} className={`${BUTTON} bg-white/70 text-ink hover:bg-white`}>
        {copied ? "Link copied" : "Copy link"}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}
