import { Planner } from "@/components/planner";

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-10 max-w-3xl">
        <h1 className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight sm:text-7xl">
          Plan a Saturday that fits how you actually feel.
        </h1>
        <p className="mt-5 max-w-prose text-lg text-ink-soft">
          Tell the agent your city, budget, time and mood. It finds real places nearby, checks the weather and builds a
          day that respects your limits, explaining every choice.
        </p>
      </header>
      <Planner />
    </main>
  );
}
