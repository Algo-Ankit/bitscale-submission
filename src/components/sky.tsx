"use client";

import { type CSSProperties, useEffect, useState } from "react";
import type { Weather } from "@/lib/data/weather";
import { type Mood, skyScene, sunAt } from "@/lib/sky";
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

const HORIZON_PCT = 78;
const PEAK_PCT = 16;
const SLOT_HOURS = 0.5;
const CLOUDS = [
  { top: 12, scale: 1.2, duration: 110, delay: -20 },
  { top: 26, scale: 0.8, duration: 85, delay: -60 },
  { top: 40, scale: 1, duration: 130, delay: -95 },
  { top: 55, scale: 0.7, duration: 95, delay: -10 },
];

function place({ x, altitude }: { x: number; altitude: number }) {
  return { left: `${6 + 88 * x}%`, top: `${HORIZON_PCT - (HORIZON_PCT - PEAK_PCT) * altitude}%` };
}

function useStopInView(enabled: boolean): number | undefined {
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

export function Sky({ hour, mood, weather, window: span, marks, lit, followStops }: SkyProps) {
  const focus = useStopInView(followStops);
  const scene = skyScene({ hour: focus ?? hour, mood, weather });
  const sunrise = weather ? clockMinutes(weather.sunrise) / 60 : 6.5;
  const sunset = weather ? clockMinutes(weather.sunset) / 60 : 18.5;
  const at = (h: number) => {
    const point = sunAt(h, sunrise, sunset);
    return place({ x: point.x, altitude: Math.max(-0.12, point.altitude) });
  };

  const slots = span
    ? Array.from({ length: Math.floor((span.to - span.from) / SLOT_HOURS) + 1 }, (_, i) => span.from + i * SLOT_HOURS)
    : [];
  const litUntil = span ? span.from + (span.to - span.from) * lit : 0;
  const arc = Array.from({ length: 41 }, (_, i) => {
    const { left, top } = at(sunrise + ((sunset - sunrise) * i) / 40);
    return `${parseFloat(left)},${parseFloat(top)}`;
  }).join(" ");

  return (
    <div
      aria-hidden
      className="sky"
      style={
        {
          "--sky-top": scene.top,
          "--sky-horizon": scene.horizon,
          "--sun-glow": scene.glow,
        } as CSSProperties
      }
    >
      <div className="sky-stars" style={{ opacity: scene.stars }} />
      <svg className="sky-arc" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline points={arc} />
      </svg>
      <div
        className="sky-sun"
        style={{ ...place(scene.sun), opacity: Math.min(1, Math.max(0, 1 + scene.sun.altitude * 4)) }}
      />
      {slots.map((slot, i) => (
        <span
          key={`${span?.from}-${slot}`}
          className={`sky-bead ${slot <= litUntil ? "is-lit" : ""}`}
          style={{ ...at(slot), animationDelay: `${i * 35}ms` }}
        />
      ))}
      {marks.map((mark) => (
        <span key={`mark-${mark}`} className="sky-mark" style={at(mark)} />
      ))}
      {CLOUDS.map((cloud, i) => (
        <span
          key={i}
          className="sky-cloud"
          style={
            {
              top: `${cloud.top}%`,
              "--cloud-scale": cloud.scale,
              animationDuration: `${cloud.duration}s`,
              animationDelay: `${cloud.delay}s`,
              opacity: 0.18 + scene.cloud * 0.75,
            } as CSSProperties
          }
        />
      ))}
      <div className="sky-rain" style={{ opacity: scene.rain ? 0.55 : 0 }} />
      <div className="sky-horizon" />
    </div>
  );
}
