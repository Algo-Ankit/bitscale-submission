import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { PlanView } from "@/components/plan-view";
import { Sky } from "@/components/sky";
import { NIGHT_BOOT_SCRIPT } from "@/lib/paper-tint";
import { money } from "@/lib/money";
import { OG_SIZE } from "@/lib/og/size";
import { rootMetadata, shareImageUrl } from "@/lib/seo";
import { dayLabel, decodeShare, sharedResult } from "@/lib/share";
import { clockMinutes } from "@/lib/time";

/** The plan lives in the link, so the page can only render once the link is read. */

interface Props {
  searchParams: Promise<{ d?: string | string[] }>;
}

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const encoded = first((await searchParams).d);
  const shared = decodeShare(encoded);
  if (!shared) return { title: "Shared plan", robots: { index: false } };
  const title = shared.plan.headline;
  const cost = money(shared.check.total_cost, shared.country_code);
  const day = dayLabel(shared.date ?? shared.weather?.date) ?? "A day out";
  const group = shared.people > 1 ? ` for ${shared.people}, ${cost} each` : `, ${cost}`;
  const description = `${day}: ${shared.plan.stops.length} stops${group}`.slice(0, 80);
  const image = { url: shareImageUrl(encoded ?? ""), ...OG_SIZE, alt: title };
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { ...rootMetadata.openGraph, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function SharedPlanPage({ searchParams }: Props) {
  return (
    <div className="flex min-h-screen flex-col">
      <script dangerouslySetInnerHTML={{ __html: NIGHT_BOOT_SCRIPT }} />
      <header className="sticky top-3 z-20 px-3 sm:top-4 sm:px-4">
        <div className="glass-pill mx-auto flex min-h-14 w-full max-w-3xl items-center justify-between gap-3 py-1.5 pr-1.5 pl-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 rounded-[10px] pr-2"
          >
            <LogoMark className="size-8" />
            <span className="font-display text-[1.3rem] font-semibold tracking-[-0.01em]">
              outplan
            </span>
          </Link>
          <Link
            href="/"
            className="btn btn-primary btn-sm"
          >
            Plan your own
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-10 pb-12 sm:px-6">
        <Suspense
          fallback={<p className="text-sm text-muted">Opening the plan…</p>}
        >
          <SharedPlan searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function SharedPlan({ searchParams }: Props) {
  const shared = decodeShare(first((await searchParams).d));
  return shared ? (
    <>
      <Sky
        hour={clockMinutes(shared.plan.stops[0].start) / 60}
        mood="neutral"
        weather={shared.weather}
        window={{
          from: clockMinutes(shared.plan.stops[0].start) / 60,
          to: clockMinutes(shared.plan.stops.at(-1)!.end) / 60,
        }}
        marks={shared.plan.stops.map((stop) => clockMinutes(stop.start) / 60)}
        lit={1}
        followStops
      />
      <p className="mb-1 text-sm font-medium text-ink-2">
        {`${dayLabel(shared.date ?? shared.weather?.date) ?? "A day out"}${shared.city ? ` in ${shared.city}` : ""}${
          shared.people > 1 ? ` for ${shared.people} people` : ""
        }, shared with you`}
      </p>
      <p className="mb-4 text-xs text-muted">
        Whoever sent this link made the plan. Prices and hours are estimates, so check before you go.
      </p>
      <PlanView
        result={sharedResult(shared)}
        budget={shared.budget}
        city={shared.city}
        people={shared.people}
      />
    </>
  ) : (
    <section className="glass px-6 py-12 text-center">
      <Sky hour={12} mood="neutral" marks={[]} lit={0} followStops={false} />
      <h1 className="font-display text-2xl font-bold tracking-tight">
        This plan link is incomplete
      </h1>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
        Part of the link was lost when it was copied. Ask for the link again, or
        plan a day of your own.
      </p>
      <Link
        href="/"
        className="btn btn-primary mt-5"
      >
        Plan your day
      </Link>
    </section>
  );
}
