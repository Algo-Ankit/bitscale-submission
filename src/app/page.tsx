import Link from "next/link";
import type { CSSProperties } from "react";
import { LogoMark } from "@/components/logo";
import { Planner } from "@/components/planner";
import { RiseWords } from "@/components/rise-words";
import { SectionTabs } from "@/components/section-tabs";

const REPO = "https://github.com/Algo-Ankit/bitscale-submission";
const HEADLINE = "Plan a day out that fits how you actually feel.";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-4 z-20 px-4">
        <div className="glass-pill animate-rise group/pill mx-auto flex w-full max-w-2xl items-center justify-between gap-3 py-1.5 pr-1.5 pl-2.5">
          <Link href="/" className="flex shrink-0 items-center gap-2 rounded-full pr-2">
            <LogoMark animated className="size-8 drop-shadow-[0_4px_10px_rgb(60_40_110/0.25)]" />
            <span className="font-display text-[1.05rem] font-bold tracking-tight max-sm:group-has-data-tabs/pill:hidden">
              outplan
            </span>
          </Link>
          <SectionTabs />
          <nav aria-label="Project links" className="hidden shrink-0 items-center sm:flex gap-1 text-sm font-medium text-ink-2">
            <a
              className="hidden rounded-full px-3.5 py-2 md:inline transition-[background-color,color,transform] hover:bg-white/70 hover:text-ink active:scale-[0.96]"
              href={`${REPO}#how-it-works`}
            >
              How it works
            </a>
            <a
              className="rounded-full bg-ink px-4 py-2 text-white shadow-[0_6px_16px_-6px_rgb(29_26_51/0.6)] transition-[background-color,transform] hover:bg-ink/85 active:scale-[0.96]"
              href={REPO}
            >
              Source
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section>
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 pt-12 pb-10 sm:px-6 lg:pt-16">
            <div className="max-w-3xl">
              <h1 className="font-display text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
                <RiseWords text={HEADLINE} />
              </h1>
              <p
                className="animate-rise mt-4 max-w-2xl text-[1.05rem] leading-relaxed text-ink-2"
                style={{ "--delay": "450ms" } as CSSProperties}
              >
                Pick a day and tell it your mood, budget and the hours you have. An AI agent finds real places, reads that
                day&apos;s hour-by-hour forecast, and lays out a day it has checked against every limit you gave it.
              </p>
            </div>
            <div className="animate-float hidden shrink-0 md:block">
              <LogoMark animated className="size-40 drop-shadow-[0_28px_40px_rgb(60_40_110/0.3)] lg:size-48" />
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6">
          <Planner />
        </div>
      </main>

      <footer className="glass-pill mx-auto mt-6 mb-8 w-fit max-w-[calc(100%-2rem)] px-5 py-2.5 text-center text-xs text-ink-2">
        Places ©{" "}
        <a className="underline decoration-ink/30 underline-offset-2 hover:text-ink" href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>{" "}
        · Weather by{" "}
        <a className="underline decoration-ink/30 underline-offset-2 hover:text-ink" href="https://open-meteo.com">
          Open-Meteo
        </a>{" "}
        · Planning by Gemini ·{" "}
        <Link className="underline decoration-ink/30 underline-offset-2 hover:text-ink" href="/privacy">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
