# Outplan Design v2.1

Editable Figma-ready vector frames, real Chrome retina PNG renders (`./renders/`), motion spec, and standalone interactive prototype for Outplan v2.1 ("City at golden hour" + "Quiet luxury" night alternative).

## Contents

- **Standalone Interactive Prototype (zero Antigravity CDN, all 6 signature animations, native `prefers-reduced-motion`):** [./index.html](./index.html)
- **Generator & Automated Rules / WCAG AA Contrast Verifier:** [./build_and_verify_v2.mjs](./build_and_verify_v2.mjs) (`node build_and_verify_v2.mjs`)
- **Chrome Headless Retina Renderer & `getBBox()` Text-Width Auditor:** [./render_pngs.mjs](./render_pngs.mjs) (`node render_pngs.mjs`)
- **12 Editable Figma-Ready `.svg` Frames** + **12 Real Chrome `@2x` PNG Renders:**

| Frame | Editable SVG | Chrome Render (`@2x`) |
|---|---|---|
| `01 · Landing & start` | [01-landing-start-390.svg](./figma-frames/01-landing-start-390.svg) | [01-landing-start-390.png](./renders/01-landing-start-390.png) |
| `02 · Planning: city wakes up` | [02-planning-city-wakes-up-390.svg](./figma-frames/02-planning-city-wakes-up-390.svg) | [02-planning-city-wakes-up-390.png](./renders/02-planning-city-wakes-up-390.png) |
| `03 · Plan result (day)` | [03-plan-result-day-390.svg](./figma-frames/03-plan-result-day-390.svg) | [03-plan-result-day-390.png](./renders/03-plan-result-day-390.png) |
| `03B · Alt B Night mode` | [03B-alt-b-night-mode-390x844.svg](./figma-frames/03B-alt-b-night-mode-390x844.svg) | [03B-alt-b-night-mode-390x844.png](./renders/03B-alt-b-night-mode-390x844.png) |
| `04 · Stop detail glass sheet` | [04-stop-detail-glass-sheet-390x844.svg](./figma-frames/04-stop-detail-glass-sheet-390x844.svg) | [04-stop-detail-glass-sheet-390x844.png](./renders/04-stop-detail-glass-sheet-390x844.png) |
| `05 · Refine glass bar` | [05-refine-glass-bar-390x844.svg](./figma-frames/05-refine-glass-bar-390x844.svg) | [05-refine-glass-bar-390x844.png](./renders/05-refine-glass-bar-390x844.png) |
| `07 · Shared plan` | [07-shared-plan-390.svg](./figma-frames/07-shared-plan-390.svg) | [07-shared-plan-390.png](./renders/07-shared-plan-390.png) |
| `08 · Share card (9:16)` | [08-share-card-9x16-390x693.svg](./figma-frames/08-share-card-9x16-390x693.svg) | [08-share-card-9x16-390x693.png](./renders/08-share-card-9x16-390x693.png) |
| `D01 · Desktop landing` | [D01-desktop-landing-1440x900.svg](./figma-frames/D01-desktop-landing-1440x900.svg) | [D01-desktop-landing-1440x900.png](./renders/D01-desktop-landing-1440x900.png) |
| `D03 · Desktop plan result` | [D03-desktop-plan-result-1440x900.svg](./figma-frames/D03-desktop-plan-result-1440x900.svg) | [D03-desktop-plan-result-1440x900.png](./renders/D03-desktop-plan-result-1440x900.png) |
| `D07 · Desktop shared plan` | [D07-desktop-shared-plan-1440x900.svg](./figma-frames/D07-desktop-shared-plan-1440x900.svg) | [D07-desktop-shared-plan-1440x900.png](./renders/D07-desktop-shared-plan-1440x900.png) |
| `10 · Motion spec` | [10-motion-spec-1440x960.svg](./figma-frames/10-motion-spec-1440x960.svg) | [10-motion-spec-1440x960.png](./renders/10-motion-spec-1440x960.png) |

## Figma Post-Import Note: Background Blur 24

Each glass layer in the SVGs includes a genuine `feGaussianBlur` backdrop render for browsers and Chrome PNGs, and its group ID is tagged **`(Figma Background Blur 24)`** (`data-figma-background-blur="24"`).

After dragging the SVGs into Figma:
1. Select each group whose name ends with `(Figma Background Blur 24)` (strictly 5 places: `02` planning chip, `03` bottom action bar, `04` stop detail sheet, `05` refine bar, `07` shared plan bar; plus `Glass/Night` on `03B` and swatches in `10-motion-spec`).
2. Add Figma's native **Effects -> Background blur: `24`**.
3. Optionally delete the static SVG blur helper sub-group inside it so live Figma map panning blurs dynamically.

## Real Bengaluru Street Map (`build_and_verify_v2.mjs`)

- **Lat/lon projection:** `77.580°E .. 77.656°E`, `12.946°N .. 13.004°N` with `cos(12.975°)` aspect scaling.
- **60 real curved/angled road segments** (`26` major arteries + `34` minor streets & park paths) traced from Bengaluru geography: MG Road, Old Madras Road, CMH Road, Indiranagar 100 Feet Road, 80 Feet Road, Old Airport Road, Brigade Road, Residency Road, Richmond Road, Queen's Road, Kasturba Road, Ambedkar Veedhi, Cunningham Road, Infantry Road, Cubbon Road, St John's / Tank Bund Road, Kensington Road, Cambridge Road, Murphy Road, Victoria Road, Edward Road, Church Street, Lavelle Road, Vittal Mallya Road, Indiranagar 12th Main + cross streets.
- **Organic water & parks:** Multi-bay **Ulsoor Lake** with 3 green islands, **Cubbon Park** silhouette with internal curved paths, Indira Gandhi Musical Fountain Park, Bangalore Golf Club, Parade Ground, Coles Park, Defence Colony Park, KGA Golf Course.
- **Route (west-to-east, zero backtracking):** `Champaca Bookstore` (Edward Rd / Queen's Rd) -> Queen's Rd -> MG Rd (past `MG Road metro`) -> Trinity Circle -> Old Madras Rd -> CMH Rd -> `12th Main Rd` (`Araku Coffee`) -> east to `100 Feet Road` (`Burma Burma`).

## Verified v2.1 Fixes & Audits

- **Map `clipPath` bug fixed:** All `<clipPath>` rects now sit at local `x="0" y="0"` inside untransformed wrapper groups. Full map cards and footer strips render cleanly with zero spill.
- **Contrast upgraded to strict WCAG AA (`#B84D26`):**
  - Day CTA `#FFF8F0` on **`#B84D26`**: **`4.83:1`** (PASS)
  - Day ink `#1F1A17` on `#F6EFE6`: **`15.11:1`** (PASS)
  - Day muted 66% on `#F6EFE6` / `#F3E4D6`: **`5.27:1`** / **`5.03:1`** (PASS)
  - Day ink on `Glass/Day`: **`15.40:1`** (land), **`9.52:1`** (route) (PASS)
  - Night `#F3ECE3` on `#0F1014`: **`16.22:1`** · Muted 68%: **`7.86:1`** · Night CTA `#0F1014` on `#E07A4F`: **`6.40:1`** · Bone on `Glass/Night`: **`15.62:1`** (PASS)
- **Titles & text bounds:** Mobile plan titles set to `Fraunces 26px` SemiBold; Chrome `getBBox()` check confirmed **0 text overflows (`>342px`) and 0 clipped layers** across all 12 frames.
- **All 6 animations built in `index.html`:** `The ink route` (`1.8s` ease-out + spring pins), `The moving sun` (live scroll-linked sun/moon + `300ms` tint crossfade), `City wakes up` (`36` dots stagger `40ms` -> `1.5s` drift -> 3 terracotta glow loop), `Paper turn` (`450ms` left-hinge `-90°` out / right-hinge share card in), `Chip press` (`160ms` tap-origin terracotta ripple + `96%` press), `Glass sheet` (`backdrop-filter: blur(0px -> 24px)` over `220ms` + spring rise), plus automatic `@media (prefers-reduced-motion: reduce)`.
- **Small fixes:** Zero `rx="999"` (all pills use explicit half-height `rx` and `ry`), `Budget` and `Mood` split into two labelled rows (`₹1,500 per person` / `Other budget...` and `Relaxed` / `Great food` / `Quiet cafes`), and zero Antigravity dev CDN URLs.
