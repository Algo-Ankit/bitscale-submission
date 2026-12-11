# Saturday Planner

An AI agent that plans a Saturday around your city, budget, time, mood, interests and constraints, using **real places** from OpenStreetMap and the **real forecast** for the coming Saturday.

**Live app:** https://saturday-planner-chi.vercel.app

Try the three presets on the page: a tired vegetarian foodie in Bangalore (the assignment's example), a vague request that makes the agent ask questions, and a tiny budget in rainy Paris. You can also paste the assignment's JSON with "Paste JSON instead", or call the API directly:

```bash
curl -N https://saturday-planner-chi.vercel.app/api/plan -H "Content-Type: application/json" \
  -d '{"city":"Bangalore","budget":2000,"available_time":"4 hours","mood":"tired but wants to do something fun","interests":["food","music","walks"],"constraints":["vegetarian","avoid crowded places"]}'
```

## How it works

```
Browser ──POST /api/plan──▶ Agent loop (Gemini decides which tool to call next)
   ▲                           │
   │   NDJSON event stream     ├─ find_city      → Nominatim (OpenStreetMap)
   └───────────────────────────┤  get_weather    → Open-Meteo, hourly + sunset
     thought / tool_call /     ├─ search_places  → Nominatim with OSM tags, Photon fallback
     tool_result / plan /      ├─ submit_plan    → deterministic checks, rejects bad plans
     clarify / error           └─ ask_user       → 1–2 clarifying questions, ends the run
```

- **The model plans, code verifies.** `submit_plan` checks the budget (up to 10% over is allowed but flagged), itemized `cost_breakdown` sums, the time window, overlapping or duplicate stops, travel time between venues (10 min + 4 min/km), explicit negative OSM tags (`wheelchair=no`, `diet:vegetarian=no`, `diet:vegan=no`), and that every venue came from a search. A failing plan goes back to the model with the exact issues; after three rejections it ships with the issues shown to the user.
- **Budget proof & local highlights:** every paid stop itemizes its dishes/drinks/tickets in a mini-receipt that adds up to the total (alongside an expandable **"How this budget adds up"** breakdown), and highlights **what to try** (`must_try`) and what locals love (`famous_for`).
- **Every stop says why it fits you**, quoting your mood, interests and constraints. Trade-offs and a backup plan are part of the plan's schema, so the model can't skip them.
- **Venue facts are shown, not just claimed:** allowlisted OSM tags such as `diet:vegetarian=only`, cuisine, wheelchair access, and opening hours appear next to each stop.
- **The live trace** shows each tool call and its result as it happens, then folds away once the plan arrives.
- **Adjust this plan:** one click for cheaper, more relaxed, indoors only or different places, or type any change. The agent re-plans with your request.
- **Not for me:** reject any single stop (with an optional reason) and the agent replaces just that one.
- **Weather-aware:** the hourly forecast and sunset shape the plan. Rain hours get museums, galleries and covered places; a clear sunset gets a view that suits the mood. Each stop shows its own forecast, and outdoor stops in rainy hours are rejected in code.
- **Interactive tabbed map:** numbered pins; tap one to switch between **Photos & Info** (multi-photo Wikimedia Commons gallery, what it's known for, walk to next stop) and **Menu & Costs** (what to try, itemized cost receipt, OSM venue facts, and menu/Google Maps links). Travel lines show walking time and distance, and the route opens in Google Maps.
- **Start around:** optionally pick when the day starts.
- **Starting from:** type an area ("Sector 57", "Le Marais") or tap **Use my location**. Stops are searched around that spot, venues inside one another (a café inside a park) are paired, and the trip to the first stop counts inside your available time.
- **Walk, auto, bike taxi or cab:** every travel line shows each mode's minutes under Saturday traffic (autos and bike taxis only where they are common, no bike taxi in rain), with the quickest one that fits highlighted.

### Failure handling

| Situation | What happens |
|---|---|
| Vague request or ambiguous city ("Springfield") | The agent asks 1–2 questions; your answers re-run the plan |
| No matching venues, or the place services are down | A fallback plan of general ideas, clearly marked "no verified venue" |
| Plan breaks budget, time or travel rules | Rejected with reasons; the model revises it |
| Model overloaded or rate-limited | Automatic retries with backoff |
| Model error, missing API key, endless loop | One readable error message; the loop stops after 14 steps |
| Invalid input (e.g. time "a while") | 400 with a message saying how to fix it |

## Run locally

Requires Node 20+ and a free Gemini API key from https://aistudio.google.com/apikey.

```bash
npm install
cp .env.example .env.local   # then set GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

`GEMINI_MODEL` is optional (default `gemini-3.5-flash-lite`, chosen for latency; see [DECISIONS.md](DECISIONS.md) 008).

```bash
npm run typecheck
npm run lint
npm test         # 99 tests: planning rules, data adapters, agent loop, API routes, eval graders
npm run build
npm run eval     # runs 17 real requests through the agent and grades them (about 12 min on the free quota)
```

### CI, evals & health check

- **CI (`.github/workflows/ci.yml`):** runs production dependency audit (`npm audit --omit=dev --audit-level=high`), `typecheck`, `lint`, `test`, `build`, and a `next start` smoke test (verifying `/` security headers and `/api/health`) on Node 22 for every push and PR to `main`.
- **Manual evals (`.github/workflows/evals.yml`):** `workflow_dispatch` runner using the `GEMINI_API_KEY` repository secret (with an optional `case_id` input) that uploads `evals/REPORT.md` as an artifact on full-suite runs.
- **Health check (`GET /api/health`):** returns `{ ok: true, configured: <boolean> }` with `Cache-Control: no-store` to verify server readiness without exposing secrets.

## Known limitations

- OpenStreetMap has no prices or crowd data, so costs and crowding are the model's estimates. Venue tags are often sparse; untagged places carry a "check the menu" note.
- The fastest model is less consistent than larger ones: one run may plan 2 stops, the next 3. The rules above keep each plan feasible and honest.
- Nominatim allows 1 request per second, which adds about a second per extra search.
- The free Gemini key allows about 2 plans per minute (15 requests); beyond that the app asks you to wait a minute.
