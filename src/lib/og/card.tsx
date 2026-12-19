import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactElement } from "react";

const PAPER = "#F6EFE6";
const INK = "#1F1A17";
const INK_SOFT = "#5A4F47";
const TERRACOTTA = "#B84D26";
const LINE = "#D9CBB8";

const FONT_DIR = join(process.cwd(), "src/assets/og-fonts");

type OgFont = { name: string; data: Buffer; weight: 500 | 600; style: "normal" };
let fonts: Promise<OgFont[]> | undefined;

function loadFonts(): Promise<OgFont[]> {
  return Promise.all([
    readFile(join(FONT_DIR, "fraunces-latin-600-normal.woff")),
    readFile(join(FONT_DIR, "plus-jakarta-sans-latin-500-normal.woff")),
    readFile(join(FONT_DIR, "plus-jakarta-sans-latin-ext-500-normal.woff")),
  ]).then(([serif, sans, sansExt]) => [
    { name: "Fraunces", data: serif, weight: 600, style: "normal" },
    { name: "Jakarta", data: sans, weight: 500, style: "normal" },
    { name: "JakartaExt", data: sansExt, weight: 500, style: "normal" },
  ]);
}

export function ogFonts(): Promise<OgFont[]> {
  const loading = fonts ?? loadFonts();
  if (!fonts) {
    fonts = loading;
    loading.catch(() => {
      if (fonts === loading) fonts = undefined;
    });
  }
  return loading;
}

export interface CardStop {
  time: string;
  label: string;
}

interface CardProps {
  eyebrow: string;
  headline: string;
  stops: CardStop[];
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function SunArc() {
  return (
    <svg width="220" height="120" viewBox="0 0 220 120">
      <path d="M10 112 A100 100 0 0 1 210 112" fill="none" stroke={LINE} strokeWidth="3" />
      <path d="M10 112 A100 100 0 0 1 172 33" fill="none" stroke={TERRACOTTA} strokeWidth="3" />
      <circle cx="172" cy="33" r="13" fill={TERRACOTTA} />
      <line x1="0" y1="112" x2="220" y2="112" stroke={INK} strokeWidth="3" />
    </svg>
  );
}

function Route({ stops }: { stops: CardStop[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", width: "100%", height: 20, position: "relative" }}>
        <div style={{ position: "absolute", left: 10, right: 10, top: 9, height: 3, background: TERRACOTTA }} />
        <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
          {stops.map((stop, index) => (
            <div
              key={`${stop.time}-${index}`}
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                background: index === 0 ? TERRACOTTA : PAPER,
                border: `3px solid ${TERRACOTTA}`,
              }}
            />
          ))}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", width: "100%", marginTop: 18 }}>
        {stops.map((stop, index) => (
          <div
            key={`${stop.time}-${index}`}
            style={{
              display: "flex",
              flexDirection: "column",
              width: 250,
              alignItems: index === 0 ? "flex-start" : index === stops.length - 1 ? "flex-end" : "center",
              textAlign: index === 0 ? "left" : index === stops.length - 1 ? "right" : "center",
            }}
          >
            <div style={{ fontFamily: "Fraunces", fontSize: 34, color: INK }}>{stop.time}</div>
            <div style={{ fontFamily: "Jakarta", fontSize: 22, color: INK_SOFT, marginTop: 4 }}>{cut(stop.label, 40)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShareCard({ eyebrow, headline, stops }: CardProps): ReactElement {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "56px 72px 60px",
        background: PAPER,
        color: INK,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 820 }}>
          <div style={{ display: "flex", alignItems: "center", fontFamily: "Fraunces", fontSize: 34, letterSpacing: -0.5 }}>
            outplan
            <div style={{ width: 10, height: 10, borderRadius: 5, background: TERRACOTTA, marginLeft: 6, marginTop: 14 }} />
          </div>
          <div style={{ fontFamily: "Jakarta", fontSize: 26, color: TERRACOTTA, marginTop: 34 }}>{cut(eyebrow, 60)}</div>
          <div
            style={{
              fontFamily: "Fraunces",
              fontSize: headline.length > 44 ? 60 : 72,
              lineHeight: 1.06,
              letterSpacing: -1.5,
              marginTop: 12,
            }}
          >
            {cut(headline, 80)}
          </div>
        </div>
        <SunArc />
      </div>
      {stops.length > 1 ? <Route stops={stops} /> : <div style={{ display: "flex", height: 3, background: INK }} />}
    </div>
  );
}
