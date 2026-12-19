"use client";

import type { CSSProperties } from "react";
import { displayTime } from "@/lib/display-time";
import { dayPaperTint } from "@/lib/paper-tint";
import { arcPoint, arcProgress } from "@/lib/sun-arc";
import { clockMinutes } from "@/lib/time";
import { useStopInView } from "./sky";

const SAMPLES = 32;

interface Props {
  stops: { start: string; end: string }[];
  countryCode?: string;
}

/**
 * The plan's day as an arc: a gold sun sits at the time of the stop in the middle of the screen
 * and slides to the next one as you scroll. Ticks mark each stop. The band's paper follows the hour.
 */
export function SunArc({ stops, countryCode }: Props) {
  const focus = useStopInView(true);
  const first = stops[0];
  const last = stops.at(-1) ?? first;
  const from = clockMinutes(first.start);
  const to = clockMinutes(last.end);
  const at = focus !== undefined ? Math.round(focus * 60) : from;
  const sun = arcPoint(arcProgress(at, from, to));
  const path = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const { x, y } = arcPoint(i / SAMPLES);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");

  return (
    <div
      aria-hidden
      className="sun-arc relative h-[76px] overflow-hidden border-b border-ink/8"
      style={{ "--arc-tint": dayPaperTint(at / 60) } as CSSProperties}
    >
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline points={path} className="sun-arc-line" />
      </svg>
      {stops.map((stop, i) => {
        const { x, y } = arcPoint(arcProgress(clockMinutes(stop.start), from, to));
        return <span key={`${i}-${stop.start}`} className="sun-arc-tick" style={{ left: `${x}%`, top: `${y}%` }} />;
      })}
      <span className="sun-arc-sun" style={{ left: `${sun.x}%`, top: `${sun.y}%` }} />
      <span className="absolute bottom-1.5 left-3 text-[11px] font-medium text-muted tabular-nums">
        {displayTime(first.start, countryCode)}
      </span>
      <span className="absolute right-3 bottom-1.5 text-[11px] font-medium text-muted tabular-nums">
        {displayTime(last.end, countryCode)}
      </span>
    </div>
  );
}
