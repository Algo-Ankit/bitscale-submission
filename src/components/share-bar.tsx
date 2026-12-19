"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { planIsNight, stopsWindow } from "@/lib/paper-tint";
import { encodeShare, shareMessage, whatsappLink } from "@/lib/share";
import type { PlanEvent } from "./plan-view";

interface Props {
  result: PlanEvent;
  budget: number;
  people: number;
  city?: string;
}

const noSubscribe = () => () => undefined;

export function ShareBar({ result, budget, people, city }: Props) {
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const encoded = useMemo(() => encodeShare({ result, budget, people, city }), [result, budget, people, city]);
  if (!encoded) return null;

  const link = `${origin}/p?d=${encoded}${planIsNight(stopsWindow(result.plan.stops)) ? "&n=1" : ""}`;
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
        className="btn btn-primary btn-sm"
      >
        Send on WhatsApp
      </a>
      <button type="button" onClick={copy} className="btn btn-secondary btn-sm">
        {copied ? "Link copied" : "Copy link"}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}
