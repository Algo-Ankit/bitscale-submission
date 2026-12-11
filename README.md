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
   └───────────────────────────┤  get_weather    → Open-Meteo, coming Saturday
     thought / tool_call /     ├─ search_places  → Nominatim with OSM tags, Photon fallback
     tool_result / plan /      ├─ submit_plan    → deterministic checks, rejects bad plans
     clarify / error           └─ ask_user       → 1–2 clarifying questions, ends the run
```

- **The model plans, code verifies.** `submit_plan` checks the budget (up to 10% over is allowed but flagged), the time window, overlapping stops, travel time between venues (10 min + 4 min/km) and that every venue came from a search. A failing plan goes back to the model with the exact issues; after two rejections it ships with the issues shown to the user.
- **Every stop says why it fits you**, quoting your mood, interests and constraints. Trade-offs and a backup plan are part of the plan's schema, so the model can't skip them.
- **Venue facts are shown, not just claimed:** OSM tags such as `diet:vegetarian=only`, cuisine and opening hours appear next to each stop.
- **The live trace** shows each tool call and its result as it happens, then folds away once the plan arrives.
- **Adjust this plan:** one click for cheaper, more relaxed, indoors only or different places, or type any change. The agent re-plans with your request.

### Failure handling

| Situation | What happens |
|---|---|
| Vague request or ambiguous city ("Springfield") | The agent asks 1–2 questions; your answers re-run the plan |
| No matching venues, or the place services are down | A fallback plan of general ideas, clearly marked "no verified venue" |
| Plan breaks budget, time or travel rules | Rejected with reasons; the model revises it |
| Model overloaded or rate-limited | Automatic retries with backoff |
| Model error, missing API key, endless loop | One readable error message; the loop stops after 12 steps |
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
npm test         # 50 tests: planning rules, data adapters, agent loop, API route
npm run lint
npm run build
```

## Project layout

```
src/lib/time.ts, geo.ts, validate-plan.ts   pure planning rules
src/lib/data/                               Nominatim, Photon, Open-Meteo adapters
src/lib/agent/                              agent loop, tools, prompt, Gemini adapter, LlmClient port
src/lib/plan-handler.ts                     streaming API handler (wired up in src/app/api/plan/route.ts)
src/components/                             form, live trace, plan timeline, clarify box
```

The agent depends on a small `LlmClient` interface, not on Gemini, so tests drive it with a scripted fake and another provider needs only one new adapter file.

## How I used AI tools

I built this with Claude Code as a pair programmer: it proposed the architecture, wrote code test-first at the seams I approved, and probed the real APIs (catching that one geocoder puts "Bangalore" in Pakistan, and that Overpass was down). I made the product calls: provider, model after a latency benchmark, stack, test seams and doc layout. Every decision is logged in [DECISIONS.md](DECISIONS.md).

## Known limitations

- OpenStreetMap has no prices or crowd data, so costs and crowding are the model's estimates. Venue tags are often sparse; untagged places carry a "check the menu" note.
- The fastest model is less consistent than larger ones: one run may plan 2 stops, the next 3. The rules above keep each plan feasible and honest.
- Nominatim allows 1 request per second, which adds about a second per extra search.
- The free Gemini key allows about 2 plans per minute (15 requests); beyond that the app asks you to wait a minute.
