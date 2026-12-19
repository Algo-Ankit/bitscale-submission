<p align="center">
  <img src="public/brand/logo.svg" alt="Outplan" width="260" />
</p>

<p align="center">
  <strong>Any day out, planned by an agent and verified in code.</strong>
</p>

<p align="center">
  <a href="https://github.com/Algo-Ankit/bitscale-submission/actions/workflows/ci.yml"><img src="https://github.com/Algo-Ankit/bitscale-submission/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/Next.js-16-1c2b3a?style=flat" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-2e7a57?style=flat" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-1c2b3a?style=flat" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tests-181%20passing-2e7a57?style=flat" alt="Tests 181 passing" />
</p>

<p align="center">
  <a href="https://outplan.vercel.app"><strong>Open the live demo</strong></a>
</p>

![Outplan landing page with the frosted-glass preferences card and mood chips](docs/screenshots/landing-desktop.png)

> Real venues from OpenStreetMap, hourly forecasts from Open-Meteo, and live routing from OSRM. Costs and crowding are honest local estimates.

## The problem

Raw LLM day planners sound great until you try to walk their itinerary. They invent cafés that closed years ago, pair a coffee shop with a park 6 km across town, break budget and clock arithmetic, and happily book an open garden during a 4 PM downpour. Outplan separates creative taste from hard verification: the model chooses places and trade-offs, while deterministic TypeScript clusters venues, models weekday and weekend traffic, and rejects any plan that breaks a rule.

## Who it is for

| Persona | Situation | What Outplan gives them |
|---|---|---|
| **Tired local foodie** | 4 hours free, vegetarian, wants calm spots near their area without planning friction | Tightly clustered real venues with OSM diet tags, itemized receipts, and door-to-door travel inside the 4-hour window |
| **Tight-budget explorer** | Rainy day in an unfamiliar city with a strict spending cap | Indoor-shifted stops backed by hourly forecasts, exact cost breakdowns, and transparent trade-offs |
| **Spontaneous or vague planner** | Types "somewhere nice" or an ambiguous city like "Springfield" | 1–2 concrete clarifying questions first, then a complete, grounded plan with one-click adjustments |

## How it plans

```mermaid
flowchart LR
  Input["Preferences or JSON"] --> City["find_city & locate_start"]
  City --> Research["get_weather & search_places"]
  Research --> Cluster["rank_neighborhoods (DBSCAN + TSP + traffic)"]
  Cluster --> Draft["Agent drafts plan"]
  Draft --> Validate{"submit_plan validator"}
  Validate -- "Pass" --> Stream["Stream plan + route map"]
  Validate -- "Reject (up to 3x)" --> Draft
  Input -- "Vague or ambiguous" --> Clarify["ask_user (1-2 questions)"]
```

The model handles taste and trade-offs; deterministic TypeScript enforces every number, distance, weather slot, and venue claim. If a draft breaks budget, itemized receipt sums, clock boundaries, hop distance, dietary/wheelchair tags, or rain rules, `submit_plan` returns the exact fix so the agent revises before anything reaches the user.

## Key features

| Feature | What you see |
|---|---|
| **Frosted-glass form & mood chips** | iOS-style grouped cells with one-tap mood chips (`tired`, `chill`, `curious`, `energetic`, `romantic`), mood-reactive sky previews, three presets, and **"Paste JSON instead"** |
| **Starting from & door-to-door time** | Type a neighborhood ("Sector 57", "Le Marais") or tap **Use my location**; `locateStart` resolves it before the model runs, searches within 2 km first, pairs nested venues (e.g. a café inside a park), and counts the trip to Stop 1 inside your time |
| **Live streaming NDJSON trace** | Real-time pills and step log for every tool call and finding as it runs, auto-collapsing into "How I planned this" once the itinerary arrives |
| **Deterministic guardrails** | Enforces budget (+10% flagged), itemized `cost_breakdown` sums, mood-aware stop counts, exact 5-min clocks, 30-min minimum stops, max hop distances, traffic-aware travel gaps, duplicate `place_id` rejection, explicit negative OSM tags (`wheelchair=no`, `diet:*=no`), and rain-hour outdoor bans |
| **Itemized budget proof** | Per-stop mini-receipts that sum to `estimated_cost`, an expandable **"How this budget adds up"** breakdown, and an honest spend bar against your budget |
| **Grounded local highlights** | Honest `must_try` picks (food and drink stops only), grounded `famous_for` notes, allowlisted OSM facts (`diet:vegetarian`, cuisine, wheelchair, hours), trade-offs, and a backup plan |
| **DBSCAN + exact TSP + variety** | `rank_neighborhoods` clusters discovered venues into walkable pockets, scores coverage, OSM prominence, compactness, start proximity, constraints, and weather, solves exact shortest non-backtracking order, and excludes rejected venues on refinements |
| **Multimodal day-aware traffic** | Parallel OSRM foot + car routing combined with a weekday or weekend time-of-day + rain traffic model (plus live Google Directions `duration_in_traffic` when `GOOGLE_MAPS_API_KEY` is set); every hop shows walk, auto, bike taxi, and cab minutes with regional awareness and colored traffic pills |
| **Hour-by-hour weather & sunset** | Open-Meteo hourly rain, temperature, and sunset shape indoor vs. outdoor picks; each stop displays its own forecast |
| **Warm Esri Topo map & tabbed popups** | Route-aware optimal zoom, numbered sun pins, animated sun-coral route line, frosted-glass **Photos & Info** (strictly verified Wikimedia / Wikidata / Wikipedia photos or a clean Google Maps photo link — never blind nearby geosearch) and **Menu & Costs** / **Info & Costs** tabs, plus named Google Maps venue links |
| **One-click refinements** | **Adjust this plan** (Cheaper, More relaxed, Indoors only, Different places, or free text), **Not for me** to swap a single stop, and optional **Start around** time |
| **Direct JSON & curl API** | `POST /api/plan` accepts either wrapped `{ preferences, clarifications }` or the bare preferences JSON directly as an NDJSON stream |

![Generated Bangalore day plan with itemized budget proof, aligned timeline, and multimodal travel estimates](docs/screenshots/plan-desktop.png)

![Warm Esri World Topo map with numbered sun pins and tabbed frosted-glass popup](docs/screenshots/map-popup.png)

<p align="center">
  <img src="docs/screenshots/landing-mobile.png" alt="Outplan on a phone" width="280" />
</p>

### Failure handling

| Situation | What happens |
|---|---|
| Vague request or ambiguous city ("Springfield") | The agent asks 1–2 concrete questions; your answers re-run the plan |
| No matching venues, or OSM place services are down | Builds a clearly labelled fallback plan of general ideas ("no verified venue") |
| Plan breaks budget, clock, clustering, rain, or travel rules | `submit_plan` rejects with exact fixes; the model revises up to 3 times |
| Model overloaded (503) or rate-limited (429) | Automatic retries with exponential backoff and a plain wait message on quota exhaustion |
| Model error, missing API key, or endless loop | Emits a single readable error event; the loop terminates cleanly at 14 steps |
| Invalid input (e.g. `available_time: "a while"`) | Returns HTTP 400 with a message explaining how to fix it |

## Measured, not promised

| Metric | Measured result | Source |
|---|---|---|
| **Automated test suite** | **181 of 181 passing** across 18 test files (rules, clustering, traffic, modes, adapters, agent loop, API routes, UI helpers, eval graders) | `npm test` |
| **Model latency benchmark** | **0.68 s / turn** on `gemini-3.5-flash-lite` (5–8x faster than `gemini-3.5-flash` at 3.45 s and `gemini-3.8-flash` at 5.17 s on free-tier key, Dec 11 2026) | [DECISIONS.md](DECISIONS.md) 008 & 021 |
| **Targeted live agent evals** | **5 of 5 passing** on the brief example and all four previously failing edge cases after code-level stop-count and duration fixes | [DECISIONS.md](DECISIONS.md) 020 |
| **Production CI gate** | **Green on `main`**: `npm audit` (0 high vulns), `typecheck`, `lint`, `test`, `build`, and live `next start` probe of `/api/health` and all 5 security headers | [.github/workflows/ci.yml](.github/workflows/ci.yml) |

## Tech stack

| Layer | Tools |
|---|---|
| **Frontend** | Next.js 16 (App Router, Turbopack, Cache Components), React 19, TypeScript 5, Tailwind CSS 4, Leaflet |
| **API** | Streaming NDJSON Route Handler (`POST /api/plan`, `maxDuration = 60`), dynamic readiness probe (`GET /api/health`) |
| **Agent & Models** | Provider-neutral `LlmClient` interface, `@google/genai` (`gemini-3.5-flash-lite` default), Zod 4 schemas |
| **Spatial Intelligence** | Pure TypeScript DBSCAN clustering, multi-objective cluster scoring, exact TSP path solver, weekday and weekend traffic & local transport mode estimator |
| **Real Data & Routing** | Nominatim & Photon geocoding, Open-Meteo hourly weather, OSRM foot + car routing, Esri World Topo basemap, Wikimedia / Wikidata / Wikipedia verified photos, optional Google Directions traffic |
| **Quality & CI/CD** | Vitest 5, ESLint 10, GitHub Actions CI + `next start` smoke test, on-demand live eval workflow, Dependabot |
| **Hosting** | Vercel (zero-config Next.js deployment with security headers in `next.config.ts`) |

## Architecture

```mermaid
flowchart LR
  UI["Browser UI (src/components)"] -- "POST /api/plan (NDJSON)" --> API["Next.js App Router (/api/plan, /api/health)"]
  API --> Loop["Agent Loop (src/lib/agent)"]
  Loop --> LLM["LlmClient -> Gemini"]
  Loop --> Rules["Validator (validate-plan.ts)"]
  Loop --> Intel["Spatial & Traffic Engine (cluster-places, traffic, travel-modes)"]
  Loop --> Data["Live Data Adapters (Nominatim, Photon, Open-Meteo, OSRM, Wikimedia, Google Directions)"]
```

## Getting started

Requires **Node 20+** (CI runs on Node 22) and a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env.local   # set GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

Optional environment variables in `.env.local`:

- `GEMINI_MODEL` — defaults to `gemini-3.5-flash-lite` (chosen by latency benchmark; see [DECISIONS.md](DECISIONS.md) 008 & 021).
- `GOOGLE_MAPS_API_KEY` — optional; when set, enriches `rank_neighborhoods` with live Google Directions `duration_in_traffic`. Everything runs 100% keyless without it.

Call the streaming API directly:

```bash
curl -N http://localhost:3000/api/plan -H "Content-Type: application/json" \
  -d '{"city":"Bangalore","budget":2000,"available_time":"4 hours","mood":"tired but wants to do something fun","interests":["food","music","walks"],"constraints":["vegetarian","avoid crowded places"]}'
```

Verification commands:

```bash
npm run typecheck   # next typegen && tsc --noEmit
npm run lint        # eslint
npm test            # 181 unit tests across 18 files
npm run build       # production Next.js build
npm run e2e         # browser tests of every main flow, phone and desktop (after build; offline, no key)
npm run eval        # 17 live agent eval cases (~12 min on free quota)
```

Production checks also run automatically in [.github/workflows/ci.yml](.github/workflows/ci.yml) on every push and PR to `main`, live agent evals can be triggered on demand via [.github/workflows/evals.yml](.github/workflows/evals.yml), and `GET /api/health` returns `{ ok: true, configured: <boolean> }` with `Cache-Control: no-store`.

## Project structure

```text
src/
  app/
    api/plan/route.ts         streaming NDJSON planner endpoint (maxDuration = 60)
    api/health/route.ts       dynamic readiness check (await connection(), no-store)
    layout.tsx, globals.css   typography, sunlit sky scene, frosted-glass design tokens
  components/                 form + mood chips/presets, live trace, plan timeline, Esri/Leaflet map, clarify box
  lib/
    agent/                    agent loop, tools, grounded prompt, Gemini adapter, LlmClient port
    intelligence/             DBSCAN spatial clustering, exact TSP ordering, weekday and weekend traffic & transport modes
    data/                     Nominatim, Photon, area geocoding, Open-Meteo, OSRM foot/car, Google Directions, photos
    validate-plan.ts          deterministic budget, clock, clustering, weather, and OSM constraint validator
    weather-advice.ts         hourly rain, heat, and sunset planning rules
    plan-handler.ts           NDJSON streaming handler + health-handler.ts
evals/                        17 live eval cases, deterministic graders, and report runner
.github/workflows/            CI pipeline (with next start smoke test) and manual eval runner
public/brand/logo.svg         Outplan SVG wordmark
DECISIONS.md                  full engineering decision log (001–034)
```

## Design system

Outplan uses a warm sunlit editorial aesthetic built around a live sky backdrop (`#a8d2ff` to `#fff0d8`) that shifts smoothly with your mood and time of day, paired with warm paper surfaces (`#fbf8f1`), deep indigo ink (`#1d1a33`), marigold sun accents (`#f0b02c`), park green (`#2f6b4f`), rain blue (`#2d5f86`), and brick alert (`#b23a2a`). Inputs live in iOS-inspired frosted-glass grouped cells, typography pairs **Bricolage Grotesque** (display), **Figtree** (body), and **Geist Mono** (clocks and prices), and the warm Esri World Topo map carries numbered sun pins, a flowing sun-coral route line, and spring-opening frosted-glass popups.

## How I used AI

I designed the end-to-end architecture, agentic tool loop, deterministic validation guardrails, DBSCAN + TSP spatial clustering engine, day-aware traffic model, eval harness, and production CI/CD pipeline myself — making every product, model, and engineering trade-off (logged in [DECISIONS.md](DECISIONS.md)) from live latency benchmarks and failure audits. I used AI coding tools strictly as a fast execution multiplier for scaffolding, test boilerplate, and parallel edits under my specifications, verifying every change against real APIs, browser runs, and automated tests.

## Known limitations

- OpenStreetMap has no prices or crowd levels, so costs and crowding are the model's estimates. Venue tags can be sparse; untagged places carry a "check the menu" or "check ahead" note.
- Nominatim enforces 1 request per second, which adds about a second per extra place search.
- The free Gemini key allows roughly 2 plans per minute (15 requests); beyond that, the app asks you to wait a minute.
