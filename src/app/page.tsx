import type { CSSProperties } from "react";
import { DayArc } from "@/components/day-arc";
import { Planner } from "@/components/planner";
import { RiseWords } from "@/components/rise-words";

const REPO = "https://github.com/Algo-Ankit/bitscale-submission";
const HEADLINE = "Plan a Saturday that fits how you actually feel.";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="size-4 rounded-full bg-sun shadow-[0_0_0_4px_rgb(240_176_44/0.24)]" />
            <span className="font-display text-lg font-bold tracking-tight">Saturday Planner</span>
          </div>
          <nav aria-label="Project links" className="flex items-center gap-5 text-sm font-medium text-muted">
            <a className="transition-colors hover:text-ink" href={`${REPO}#how-it-works`}>
              How it works
            </a>
            <a className="transition-colors hover:text-ink" href={REPO}>
              Source
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="sky-band [--sky:#fff4dc]">
          <div className="mx-auto flex max-w-6xl items-end justify-between gap-8 px-4 pt-10 pb-8 sm:px-6 lg:pt-14">
            <div className="max-w-3xl">
              <h1 className="font-display text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
                <RiseWords text={HEADLINE} />
              </h1>
              <p
                className="animate-rise mt-4 max-w-2xl text-[1.05rem] leading-relaxed text-ink-2"
                style={{ "--delay": "450ms" } as CSSProperties}
              >
                Tell it your mood, budget and the hours you have. An AI agent finds real places, reads Saturday&apos;s
                hour-by-hour forecast, and lays out a day it has checked against every limit you gave it.
              </p>
            </div>
            <DayArc progress={0.32} rising className="hidden w-56 shrink-0 md:block lg:w-64" />
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6">
          <Planner />
        </div>
      </main>

      <footer className="mt-10 border-t border-line bg-paper-2/60 py-6 text-center text-xs text-muted">
        Places ©{" "}
        <a className="underline decoration-ink/30 underline-offset-2 hover:text-ink" href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>{" "}
        · Weather by{" "}
        <a className="underline decoration-ink/30 underline-offset-2 hover:text-ink" href="https://open-meteo.com">
          Open-Meteo
        </a>{" "}
        · Planning by Gemini
      </footer>
    </div>
  );
}
