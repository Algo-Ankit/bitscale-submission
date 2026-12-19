# Outplan Design v2

Editable Figma-ready vector frames, motion spec, and interactive prototype for Outplan v2 ("City at golden hour" + "Quiet luxury" night alternative).

## Contents

- **Interactive Prototype (all 6 signature animations, Night mode Alt B, Desktop D03, Motion spec, Reduced motion):** [./index.html](./index.html)
- **Generator & Automated Rules / WCAG AA Contrast Verifier:** [./build_and_verify_v2.mjs](./build_and_verify_v2.mjs) (`node build_and_verify_v2.mjs`)
- **12 Editable Figma-Ready `.svg` Frames** (drag directly onto your Figma canvas as editable vector layers):
  1. [01-landing-start-390.svg](./figma-frames/01-landing-start-390.svg)
  2. [02-planning-city-wakes-up-390.svg](./figma-frames/02-planning-city-wakes-up-390.svg)
  3. [03-plan-result-day-390.svg](./figma-frames/03-plan-result-day-390.svg)
  4. [03B-alt-b-night-mode-390x844.svg](./figma-frames/03B-alt-b-night-mode-390x844.svg)
  5. [04-stop-detail-glass-sheet-390x844.svg](./figma-frames/04-stop-detail-glass-sheet-390x844.svg)
  6. [05-refine-glass-bar-390x844.svg](./figma-frames/05-refine-glass-bar-390x844.svg)
  7. [07-shared-plan-390.svg](./figma-frames/07-shared-plan-390.svg)
  8. [08-share-card-9x16-390x693.svg](./figma-frames/08-share-card-9x16-390x693.svg)
  9. [D01-desktop-landing-1440x900.svg](./figma-frames/D01-desktop-landing-1440x900.svg)
  10. [D03-desktop-plan-result-1440x900.svg](./figma-frames/D03-desktop-plan-result-1440x900.svg)
  11. [D07-desktop-shared-plan-1440x900.svg](./figma-frames/D07-desktop-shared-plan-1440x900.svg)
  12. [10-motion-spec-1440x960.svg](./figma-frames/10-motion-spec-1440x960.svg)

## Real Bengaluru Street Route

West-to-east with zero backtracking, labeled with only 3 landmarks (`Cubbon Park`, `MG Road metro`, `100 Feet Road`):

1. **Champaca Bookstore** (4:00 PM, Edward Road / Queens Road near Cubbon Park)
2. *Queens Road -> MG Road (past MG Road metro) -> CMH Road -> 12th Main Road (`14 min by metro`)*
3. **Araku Coffee** (5:30 PM, 12th Main Road, Indiranagar)
4. *East across to 100 Feet Road (`5 min walk`)*
5. **Burma Burma** (7:15 PM, 100 Feet Road, Indiranagar)

## Summary of Changes Per Screen

- **`01 · Landing & start`**: Removed duplicate city pill; added `Other...` to City and Budget; Budget (`₹1,500 per person`) and Mood (`Relaxed`) on one compact line; inline calm `"Pondicherry isn't mapped yet. Try another city"` error under City chips; terracotta `#C2552D` pill CTA.
- **`02 · Planning (City wakes up)`**: Real Bengaluru day map with 36 ink candidate dots clustering into 3 groups; `Glass/Day` floating day chip; calm `"Checking which cafes are open at 4"` caption.
- **`03 · Plan result (day)`**: Height `864px` with `24px` bottom padding (zero clipping); `80px` full-width hero Sun Arc on evening tint `#F3E4D6`; Fraunces title `"An evening in Indiranagar"`; borderless stop rows joined by `2px` dotted terracotta spine (3 stops fit on one phone screen below the map); inline `"Closes at 6 PM today. Swap it"` on Stop 2; `Glass/Day` action bar over map strip.
- **`03B · Alt B Night mode`**: Full `390×844` dark copy of Screen 03 (`#0F1014` / `#F3ECE3` / `#E07A4F`) with dark Bengaluru map, crescent moon on the arc, `Glass/Night` bar, and zero light fills.
- **`04 · Stop detail sheet`**: Floating `Glass/Day` sheet over real Indiranagar map; honest `"Venue photo"` placeholder instead of an AI image presented as a real venue.
- **`05 · Refine`**: Floating `Glass/Day` sheet over map with `radius 999` chips and `#C2552D` `"Update plan"` button.
- **`07 · Shared plan`**: `"An evening in Indiranagar"` with borderless 3-stop spine and `Glass/Day` `"Plan your own day"` bar over map strip.
- **`08 · Share card (9:16)`**: Type-and-route card featuring the real Bengaluru map, 3 stops, and `"₹1,320 per person"`.
- **`D01 / D03 / D07` Desktop (`1440×900`)**: `D01` shows empty day map with no route; `D03` and `D07` use `58%` map left (`835px`) / `42%` timeline right (`605px`) with action bar pinned directly under the list.
- **`10 · Motion spec`**: Trigger, duration, easing, and reduced-motion fallback for all 6 animations (`The ink route`, `The moving sun`, `City wakes up`, `Paper turn`, `Chip press`, `Glass sheet`) plus `Glass/Day` and `Glass/Night` swatches.

## 5-Second Phone Test

| Screen | What is this screen for? | What do I tap next? | What was cut |
|---|---|---|---|
| `01 Start` | Pick city, time, group, budget & mood (~2s) | **`Plan our evening`** | Duplicate city pill, multi-row Budget/Mood blocks |
| `02 Planning` | Finding open places nearby (~2s) | Wait or tap **`Skip`** | Developer logs, debug chips, spinners |
| `03 Plan` | Today's 3-stop evening route & ₹ total (~3s) | Stop row, **`Refine`**, or **`Share plan`** | Card boxes, `"More ›"` links, 4th stop fold, black buttons |
| `04 Detail` | Hours, vibe & tips for one stop (~2s) | **`Open in Maps`** or **`Swap this stop`** | AI photo masquerading as a real venue |
| `05 Refine` | Tweak one thing fast (~2s) | Chip or **`Update plan`** | Separate full-page form |
| `07 Shared` | Friend's evening plan (~2s) | **`Plan your own day`** | Heavy top disclaimer banner |
| `08 Share` | Post-ready 9:16 route story card (~2s) | Share / download | Off-city haveli photo |

## Automated Rules & WCAG AA Contrast Audit

Verified via `node build_and_verify_v2.mjs` (exit 0):
- Zero em dashes, zero `"Saturday"`, zero `"/person"` or `"pp"`.
- Zero stray `#FFFFFF` / `#FFFDF9` wrapper fills, zero black primary buttons, zero light fills in Night `Alt B`.
- Glass used strictly in the 5 allowed map-backed spots (`02`, `03`, `04`, `05`, `07`).
- Contrast ratios:
  - Day ink `#1F1A17` on `#F6EFE6`: **15.11:1** (PASS)
  - Day muted **66%** on `#F6EFE6` / `#F3E4D6`: **5.27:1** / **5.03:1** (PASS; nudged from 60% which measured 4.34:1)
  - Day terracotta CTA `#FFF8F0` on `#C2552D`: **4.31:1** (kept exact requested values; `#B84D26` hits 4.82:1 for strict normal-text AA)
  - Day ink on `Glass/Day`: **15.40:1** over land, **9.85:1** over route (PASS)
  - Night `#F3ECE3` on `#0F1014`: **16.22:1** · Muted 68%: **7.86:1** · CTA `#0F1014` on `#E07A4F`: **6.40:1** · Bone on `Glass/Night`: **15.62:1** (PASS)
