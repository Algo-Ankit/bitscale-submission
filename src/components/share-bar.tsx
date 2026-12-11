"use client";

import { useState } from "react";
import { encodeShare, whatsappLink } from "@/lib/share";
import type { PlanEvent } from "./plan-view";

interface Props {
  result: PlanEvent;
  budget: number;
  people: number;
  city?: string;
}

const BUTTON =
  "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-[background-color,transform] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export function ShareBar({ result, budget, people, city }: Props) {
  const [copied, setCopied] = useState(false);
  const encoded = encodeShare({ result, budget, people, city });
  if (!encoded) return null;

  const url = () => `${window.location.origin}/p?d=${encoded}`;

  async function copy() {
    const link = url();
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: result.plan.headline, url: link }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className={`${BUTTON} bg-ink text-white hover:bg-ink/85`}>
        {copied ? "Link copied" : "Share this plan"}
      </button>
      <a
        href="#"
        onClick={(event) => {
          event.preventDefault();
          window.open(whatsappLink(result.plan.headline, url()), "_blank", "noopener");
        }}
        className={`${BUTTON} bg-white/70 text-ink hover:bg-white`}
      >
        Send on WhatsApp
      </a>
      <span aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}
