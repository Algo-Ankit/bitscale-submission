"use client";

import { useEffect, useState } from "react";
import type { Weather } from "@/lib/data/weather";
import { dayPaperTint, PAPER_TINTS, planIsNight } from "@/lib/paper-tint";
import type { Mood } from "@/lib/sky";
import { clockMinutes } from "@/lib/time";

export interface SkyProps {
  hour: number;
  mood: Mood;
  weather?: Weather;
  window?: { from: number; to: number };
  marks: number[];
  lit: number;
  followStops: boolean;
}

export function useStopInView(enabled: boolean): number | undefined {
  const [hour, setHour] = useState<number>();
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const pick = () => {
      frame = 0;
      const middle = window.innerHeight / 2;
      let best: { distance: number; hour: number } | undefined;
      for (const node of document.querySelectorAll<HTMLElement>("[data-sky-time]")) {
        const rect = node.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
        const distance = Math.abs(rect.top + rect.height / 2 - middle);
        if (!best || distance < best.distance) {
          best = { distance, hour: clockMinutes(node.dataset.skyTime ?? "00:00") / 60 };
        }
      }
      setHour(best?.hour);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(pick);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [enabled]);
  return enabled ? hour : undefined;
}

/**
 * The page's paper follows the time of day: warm in the morning, neutral at noon, amber in the evening.
 * While a day plan is on screen it follows the stop in the middle of the screen as you scroll.
 * A plan that mostly happens after dark switches the whole page to the night theme. The theme keys off
 * a marker rendered here, so a shared night plan is dark from the first paint, before any script runs.
 */
export function Sky({ hour, window: span, followStops, night: keepNight }: SkyProps & { night?: boolean }) {
  const night = keepNight ?? (followStops && planIsNight(span));
  const focus = useStopInView(followStops && !night);
  const tint = night ? PAPER_TINTS.night : dayPaperTint(focus ?? hour);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--tint", tint);
    return () => {
      root.style.removeProperty("--tint");
    };
  }, [tint]);
  useEffect(() => {
    document.documentElement.removeAttribute("data-night");
  }, []);
  return night ? <span data-night hidden /> : null;
}
