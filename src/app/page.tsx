import { Planner } from "@/components/planner";

const REPO = "https://github.com/Algo-Ankit/bitscale-submission";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-ink/8 bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="size-4 rounded-full bg-marigold shadow-[0_0_0_4px_rgb(240_176_44/0.24)]"
            />
            <span className="font-display text-lg font-bold tracking-tight">Saturday Planner</span>
          </div>
          <nav aria-label="Project links" className="flex items-center gap-5 text-sm font-medium text-ink-soft">
            <a className="transition-colors hover:text-ink" href={`${REPO}#how-it-works`}>
              How it works
            </a>
            <a className="transition-colors hover:text-ink" href={REPO}>
              Source
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:py-10">
        <div className="max-w-3xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-paper/90 px-3 py-1 text-xs font-medium text-ink-soft shadow-xs">
            <span aria-hidden className="size-1.5 rounded-full bg-park" />
            Real places · Live Saturday forecast · Verified budget
          </p>
          <h1 className="mt-3 font-display text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl">
            Plan a Saturday that fits how you actually feel.
          </h1>
          <p className="mt-3 max-w-2xl text-[1.02rem] leading-relaxed text-ink-soft">
            An AI planner finds real venues near you, checks Saturday&apos;s hour-by-hour weather, and builds a day that
            respects your budget, pace, and limits — explaining every stop and cost.
          </p>
        </div>

        <div className="mt-7 lg:mt-8">
          <Planner />
        </div>
      </main>

      <footer className="mt-10 border-t border-ink/8 bg-paper/50 py-6 text-center text-xs text-ink-soft">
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
