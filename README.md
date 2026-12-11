# Saturday Planner

An AI agent that plans a Saturday around your city, starting area, budget, time, mood, interests and constraints, using **real places** from OpenStreetMap, **DBSCAN + exact TSP spatial clustering**, **Saturday traffic & local transport modeling**, and the **real hourly forecast** for the coming Saturday.

**Live app:** https://saturday-planner-chi.vercel.app

Try the three presets on the page — a tired vegetarian foodie in Bangalore (the assignment's example), a vague request that triggers clarifying questions, and a tiny budget in rainy Paris — or use the grouped frosted-glass form with one-tap mood chips, paste the assignment's JSON with **"Paste JSON instead"**, or call the streaming API directly:

```bash
curl -N https://saturday-planner-chi.vercel.app/api/plan -H "Content-Type: application/json" \
  -d '{"city":"Bangalore","budget":2000,"available_time":"4 hours","mood":"tired but wants to do something fun","interests":["food","music","walks"],"constraints":["vegetarian","avoid crowded places"]}'
```

## How it works

```
Browser ──POST /api/plan──▶ Agent loop (Gemini decides which tool to call next)
   ▲                           │
   │   NDJSON event stream     ├─ find_city          → Nominatim + Photon (parallel, ranked by size)
   └───────────────────────────┤  locate_start       → resolves "Starting from" area or device location
     thought / tool_call /     ├─ get_weather        → Open-Meteo, hourly + sunset
     tool_result / plan /      ├─ search_places      → visitor-only OSM prominence ranking + 2 km-first search
     clarify / error           ├─ rank_neighborhoods → DBSCAN clustering, venue containment, exact TSP & traffic
                               ├─ submit_plan        → deterministic guardrails, rejects bad plans
                               └─ ask_user           → 1–2 clarifying questions, ends the run
```

- **The model plans, deterministic code verifies.** `submit_plan` checks budget (up to 10% over is allowed but flagged), itemized `cost_breakdown` sums, mood-aware stop counts, exact 5-minute clock boundaries, minimum 30-minute stops, door-to-door time including the trip from your start spot, max hop distance clustering, Saturday traffic-aware travel gaps, duplicate `place_id`s, explicit negative OSM tags (`wheelchair=no`, `diet:vegetarian=no`, `diet:vegan=no`), outdoor stops in rainy hours, and that every venue came from a search. A failing plan returns exact, actionable issues to the model (up to 3 revisions / 14 steps); if any remain, the plan ships with visible warnings.
- **Starting from & door-to-door planning:** type a neighborhood ("Sector 57", "Le Marais") or tap **Use my location** (`locateStart` resolves it deterministically before the model runs). Searches look within 2 km first, venues retain their OSM footprint so co-located venues (like a café inside a park) pair naturally, and the trip to the first stop counts inside your available time.
- **Spatial intelligence (DBSCAN + exact TSP + anti-repetition):** `rank_neighborhoods` clusters all discovered venues into walkable pockets, scores clusters by interest coverage, OSM prominence, compactness, proximity to your start point, constraints, and weather alignment, solves the shortest non-backtracking stop order via exact TSP, and excludes previously rejected venues so refinements surface fresh neighborhoods.
- **Saturday traffic & multimodal transport:** parallel OSRM foot + car routing combined with a Saturday time-of-day + rain traffic model (plus automatic live Google Directions `duration_in_traffic` when `GOOGLE_MAPS_API_KEY` is configured). Every travel hop displays walk, auto, bike taxi, and cab minutes (autos and bike taxis only where common, no bike taxi in rain) alongside colored traffic condition pills and the quickest feasible option highlighted.
- **Budget proof & grounded local highlights:** expandable **"How this budget adds up"** receipt plus per-stop itemized `cost_breakdown`, honest `must_try` callouts (food/drink venues only), grounded `famous_for` notes, and strict no-fabrication prompting. Every stop explains why it fits your mood, interests and constraints, alongside allowlisted OSM facts (`diet:vegetarian`, cuisine, wheelchair access, opening hours), trade-offs, and a backup plan.
- **Warm Esri World Topo map & frosted-glass popups:** Apple/Google-style map with route-aware optimal zoom, numbered sun pins, animated walking route, **Photos & Info** (strictly verified Wikimedia Commons / Wikidata / Wikipedia photos — never blind nearby geosearch — or a clean Google Maps photo link) and **Menu & Costs** / **Info & Costs** tabs, plus named Google Maps venue links.
- **Weather-aware hour-by-hour planning:** rain hours shift to museums, galleries and covered venues (outdoor stops in ≥60% rain are rejected in code), clear sunsets match the mood, and each stop displays its own hourly forecast.
- **Live NDJSON trace & one-click refinements:** watch every tool call and finding stream live (auto-collapses once the plan arrives), refine with **Adjust this plan** (Cheaper, More relaxed, Indoors only, Different places, or free text), swap a single stop with **Not for me**, or set an optional **Start around** time.

### Failure handling

| Situation | What happens |
|---|---|
| Vague request or ambiguous city ("Springfield") | The agent asks 1–2 questions; your answers re-run the plan |
| No matching venues, or the place services are down | A fallback plan of general ideas, clearly marked "no verified venue" |
| Plan breaks budget, time, clock, clustering or travel rules | Rejected with exact reasons; the model revises up to 3 times |
| Model overloaded (503) or rate-limited (429) | Automatic retries with exponential backoff |
| Model error, missing API key, endless loop | One readable error message; the loop stops after 14 steps |
| Invalid input (e.g. time "a while") | 400 with a message saying how to fix it |

## Run locally

Requires Node 20+ and a free Gemini API key from https://aistudio.google.com/apikey.

```bash
npm install
cp .env.example .env.local   # then set GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

Optional environment variables:
- `GEMINI_MODEL` — defaults to `gemini-3.5-flash-lite`, chosen via live latency benchmarks (see [DECISIONS.md](DECISIONS.md) 008 & 021).
- `GOOGLE_MAPS_API_KEY` — optional; when set, enriches `rank_neighborhoods` with live Google Directions `duration_in_traffic` (the app works 100% keyless without it).

```bash
npm run typecheck
npm run lint
npm test         # 181 unit tests across 18 files: rules, clustering, traffic, modes, adapters, agent loop, API routes, UI helpers, eval graders
npm run build
npm run eval     # runs 17 real requests through the agent and grades them (~12 min on the free quota)
```

### CI, evals & health check

- **CI (`.github/workflows/ci.yml`):** runs `npm audit --omit=dev --audit-level=high`, `typecheck`, `lint`, `test`, `build`, and a live `next start` smoke test (verifying `/` security headers and `/api/health`) on Node 22 for every push and PR to `main`.
- **Manual evals (`.github/workflows/evals.yml`):** `workflow_dispatch` runner using the `GEMINI_API_KEY` repository secret (with an optional `case_id` input) that uploads `evals/REPORT.md` as an artifact on full-suite runs.
- **Health check (`GET /api/health`):** returns `{ ok: true, configured: <boolean> }` with `Cache-Control: no-store` to verify server readiness without exposing secrets.

## Project layout

```
src/lib/intelligence/   DBSCAN spatial clustering, exact TSP ordering, Saturday traffic & local transport modes
src/lib/agent/          agent loop, tools, grounded prompt, Gemini adapter, provider-neutral LlmClient
src/lib/data/           Nominatim, Photon, area geocoding, Open-Meteo, OSRM foot/car, Google Directions, Wikimedia/Wikipedia adapters
src/lib/                pure planning & validation rules, weather advice, sky/section helpers, streaming & health API handlers
src/components/         frosted-glass form + mood chips/presets/JSON import, live trace, plan timeline, Esri/Leaflet route map, clarify box
evals/                  17 live agent eval cases, deterministic graders, and report runner
.github/workflows/      production CI pipeline and on-demand eval workflow
```

The agent depends on a small `LlmClient` interface, not on Gemini, so tests drive it with a scripted fake and swapping providers requires only one adapter file.

## How I used AI

I designed the end-to-end architecture, agentic tool loop, deterministic validation guardrails, DBSCAN + TSP spatial clustering engine, Saturday traffic model, eval harness, and production CI/CD pipeline myself — making every product, model, and engineering trade-off (logged in [DECISIONS.md](DECISIONS.md)) from live latency benchmarks and failure audits. I used AI coding tools strictly as a fast execution multiplier for scaffolding, test boilerplate, and parallel edits under my specifications, verifying every change against real APIs, browser runs, and automated tests.

## Known limitations

- OpenStreetMap has no prices or crowd data, so costs and crowding are the model's estimates. Venue tags are often sparse; untagged places carry a "check the menu" or "check ahead" note.
- Nominatim allows 1 request per second, which adds about a second per extra place search.
- The free Gemini key allows about 2 plans per minute (15 requests); beyond that the app asks you to wait a minute.
