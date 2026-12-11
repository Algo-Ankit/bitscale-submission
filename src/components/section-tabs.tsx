"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { activeSection } from "@/lib/sections";

const READING_LINE = 0.35;
const BOTTOM_SLACK_PX = 4;

function sectionsOnPage(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("[data-section]")];
}

function useSections(): { labels: string[]; active: number } {
  const [labels, setLabels] = useState<string[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const nodes = sectionsOnPage();
      const next = nodes.map((node) => node.dataset.section ?? "");
      setLabels((previous) => (previous.join() === next.join() ? previous : next));
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - BOTTOM_SLACK_PX;
      setActive(
        activeSection(
          nodes.map((node) => node.getBoundingClientRect().top),
          window.innerHeight * READING_LINE,
          atBottom && nodes.length > 1,
        ),
      );
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(read);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return { labels, active };
}

export function SectionTabs() {
  const { labels, active } = useSections();
  const strip = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState<{ left: number; width: number }>();

  useLayoutEffect(() => {
    const tab = tabs.current[active];
    setIndicator(tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : undefined);
    const nav = strip.current;
    if (tab && nav) {
      const centred = tab.offsetLeft + tab.offsetWidth / 2 - nav.clientWidth / 2;
      nav.scrollTo({ left: centred, behavior: "smooth" });
    }
  }, [active, labels]);

  if (labels.length < 2) return null;

  const jump = (index: number) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    sectionsOnPage()[index]?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <nav ref={strip} data-tabs aria-label="Plan sections" className="animate-tabs-in min-w-0 overflow-x-auto [scrollbar-width:none]">
      <div className="relative flex items-center rounded-full bg-ink/6 p-1">
        {indicator && (
          <span
            aria-hidden
            className="tab-indicator absolute top-1 bottom-1 rounded-full bg-white shadow-[0_2px_8px_-2px_rgb(29_26_51/0.3),inset_0_0_0_0.5px_rgb(29_26_51/0.06)]"
            style={{ left: indicator.left, width: indicator.width }}
          />
        )}
        {labels.map((label, i) => (
          <button
            key={label}
            ref={(node) => {
              tabs.current[i] = node;
            }}
            type="button"
            aria-current={i === active ? "location" : undefined}
            onClick={() => jump(i)}
            className={`relative z-10 rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-[color,transform] active:scale-[0.95] ${
              i === active ? "text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}
