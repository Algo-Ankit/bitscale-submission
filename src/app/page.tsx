import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { LogoMark } from "@/components/logo";
import { Planner } from "@/components/planner";
import { RiseWords } from "@/components/rise-words";
import { SectionTabs } from "@/components/section-tabs";
import { homeMetadata } from "@/lib/seo";

export const metadata: Metadata = homeMetadata;

const REPO = "https://github.com/Algo-Ankit/bitscale-submission";
const HEADLINE = "Plan a day out that fits your mood.";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-3 z-20 px-3 sm:top-4 sm:px-4">
        <div className="glass-pill animate-rise group/pill mx-auto flex min-h-14 w-full max-w-6xl items-center justify-between gap-3 py-1.5 pr-1.5 pl-3">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-[10px] pr-2">
            <LogoMark animated className="size-8" />
            <span className="font-display text-[1.3rem] font-semibold tracking-[-0.01em] max-sm:group-has-data-tabs/pill:hidden">
              outplan
            </span>
          </Link>
          <SectionTabs />
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-8 pb-6 sm:px-6 sm:pt-12 lg:pt-14 lg:pb-8">
          <h1 className="max-w-3xl font-display text-[2.15rem] leading-[1.06] font-semibold tracking-[-0.015em] text-balance sm:text-5xl lg:text-[3.6rem]">
            <RiseWords text={HEADLINE} />
          </h1>
          <p
            className="animate-rise mt-3 max-w-xl text-[1.05rem] leading-relaxed text-ink-2 sm:mt-4"
            style={{ "--delay": "350ms" } as CSSProperties}
          >
            Tell us a little. We&apos;ll plan the rest with real places, that day&apos;s weather and your budget.
          </p>
        </section>

        <div className="mx-auto w-full max-w-6xl px-4 pb-12 sm:px-6">
          <Planner />
        </div>
      </main>

      <footer className="mx-auto mb-8 flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-ink/10 px-4 pt-5 text-[13px] text-muted sm:px-6">
        <p>
          Places ©{" "}
          <a className="underline decoration-ink/25 underline-offset-2 hover:text-ink" href="https://www.openstreetmap.org/copyright">
            OpenStreetMap contributors
          </a>{" "}
          · Weather by{" "}
          <a className="underline decoration-ink/25 underline-offset-2 hover:text-ink" href="https://open-meteo.com">
            Open-Meteo
          </a>{" "}
          · Planning by Gemini
        </p>
        <nav aria-label="About Outplan" className="flex items-center gap-4">
          <Link className="underline decoration-ink/25 underline-offset-2 hover:text-ink" href="/privacy">
            Privacy
          </Link>
          <a className="underline decoration-ink/25 underline-offset-2 hover:text-ink" href={`${REPO}#how-it-works`}>
            How it works
          </a>
          <a className="underline decoration-ink/25 underline-offset-2 hover:text-ink" href={REPO}>
            Source
          </a>
        </nav>
      </footer>
    </div>
  );
}
