import { Planner } from "@/components/planner";

const REPO = "https://github.com/Algo-Ankit/bitscale-submission";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-ink/10 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <p className="flex items-center gap-2 font-display text-lg font-bold">
            <span aria-hidden className="size-4 rounded-full bg-marigold shadow-[0_0_0_4px_rgb(242_182_50/0.25)]" />
            Saturday Planner
          </p>
          <nav className="flex gap-5 text-sm text-ink-soft">
            <a className="hover:text-ink" href={`${REPO}#how-it-works`}>
              How it works
            </a>
            <a className="hover:text-ink" href={REPO}>
              Source
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
        <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl">
          Plan a Saturday that fits how you actually feel.
        </h1>
        <p className="mt-3 max-w-2xl text-ink-soft">
          An AI agent finds real places near you, checks Saturday&apos;s forecast and builds a day that respects your
          budget, time and limits, explaining every choice.
        </p>
        <div className="mt-8">
          <Planner />
        </div>
      </main>

      <footer className="border-t border-ink/10 py-6 text-center text-xs text-ink-soft">
        Places ©{" "}
        <a className="underline" href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>{" "}
        · Weather by{" "}
        <a className="underline" href="https://open-meteo.com">
          Open-Meteo
        </a>{" "}
        · Planning by Gemini
      </footer>
    </div>
  );
}
