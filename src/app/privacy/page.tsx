import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  path: "/privacy",
  title: "Privacy",
  description: "What Outplan does with what you type, in plain words.",
});

const POINTS: { title: string; body: string }[] = [
  {
    title: "No account, no cookies",
    body: "You don't sign up, and we set no tracking cookies. We don't keep your plans on our servers.",
  },
  {
    title: "Visit counts without tracking",
    body: "We count visits with Vercel Web Analytics. It sets no cookies and doesn't follow you to other sites. It sees the page you opened, the web address that linked you here, your country, and your device type, browser and operating system, but never the plan inside a share link.",
  },
  {
    title: "What you type goes to the planner",
    body: "Your city, start point, budget, group size, mood and interests go to Google Gemini to write the plan. Place searches and points on the map go to OpenStreetMap and Photon for places and addresses, Open-Meteo for weather, OSRM, routing.openstreetmap.de and Google Directions for routes, Esri and OpenStreetMap for map tiles, and Wikidata, Wikipedia and Wikimedia Commons for place photos.",
  },
  {
    title: "Your location only if you tap for it",
    body: "If you tap to use your location, your browser asks first. We use it to find your start point and don't store it.",
  },
  {
    title: "A shared plan lives inside its link",
    body: "Share links carry the plan itself, compressed into the address, but never your start point or location. Anyone with the link can read the plan, and their browser loads the same maps, routes and photos from the services above.",
  },
  {
    title: "Wrong-info reports are anonymous",
    body: "When you flag a place, we keep only the place's map id and the reason you picked. No text, no contact details.",
  },
  {
    title: "Hosting",
    body: "The site runs on Vercel, which keeps standard request logs for security and debugging.",
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-14">
      <Link href="/" className="inline-flex items-center gap-2 rounded-full pr-2 text-sm font-medium text-ink-2 hover:text-ink">
        <LogoMark className="size-7" />
        Outplan
      </Link>
      <h1 className="mt-8 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">Privacy, in plain words</h1>
      <p className="mt-3 text-ink-2">Short version: we plan your day and forget about it.</p>
      <dl className="mt-8 space-y-6">
        {POINTS.map((point) => (
          <div key={point.title}>
            <dt className="font-display text-lg font-semibold text-ink">{point.title}</dt>
            <dd className="mt-1 leading-relaxed text-ink-2">{point.body}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
