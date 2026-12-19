"use client";

import { useEffect } from "react";

/**
 * Chips fill with ink from the point the finger or pointer touched. One listener for the whole
 * page writes that point onto the pressed chip as --px and --py, which the chip's CSS reads.
 */
export function PressOrigin() {
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const chip = (event.target as Element | null)?.closest?.<HTMLElement>(".chip");
      if (!chip) return;
      const rect = chip.getBoundingClientRect();
      chip.style.setProperty("--px", `${event.clientX - rect.left}px`);
      chip.style.setProperty("--py", `${event.clientY - rect.top}px`);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
