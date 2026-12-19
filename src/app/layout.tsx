import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { PressOrigin } from "@/components/press-origin";
import { SiteAnalytics } from "@/components/site-analytics";
import { jsonLd, rootMetadata, siteViewport } from "@/lib/seo";
import "./globals.css";

const display = Fraunces({ variable: "--font-display", subsets: ["latin"], axes: ["opsz", "SOFT"] });
const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = rootMetadata;
export const viewport: Viewport = siteViewport;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable} antialiased`}>
      <body className="selection:bg-accent/20 selection:text-ink">
        <PressOrigin />
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd() }} />
        <SiteAnalytics />
      </body>
    </html>
  );
}
