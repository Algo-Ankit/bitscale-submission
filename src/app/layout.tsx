import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { PressOrigin } from "@/components/press-origin";
import "./globals.css";

const display = Fraunces({ variable: "--font-display", subsets: ["latin"], axes: ["opsz", "SOFT"] });
const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"] });

const SITE_HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_HOST ? `https://${SITE_HOST}` : "http://localhost:3000"),
  title: "Outplan: day plans built around your mood",
  description: "An AI agent that plans any day out around your mood, budget and time, using real places and live weather.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} antialiased`}>
      <body className="selection:bg-accent/20 selection:text-ink">
        <PressOrigin />
        {children}
      </body>
    </html>
  );
}
