# Decision log

Short, dated records of the choices behind this build. Newest last.

## 001 — Model-driven agent loop, deterministic guardrails
The LLM decides which tools to call and in what order; every fact it uses comes from a tool.
Hard rules (budget, time window, travel feasibility, "only real places") are checked in plain
TypeScript by `submit_plan`, which rejects a bad plan and tells the model what to fix.
**Why:** the LLM is good at taste and trade-offs, bad at arithmetic and honesty about places.
Splitting the two makes the plan both fun and trustworthy, and makes the critical logic testable.

## 002 — Gemini, behind a provider-neutral `LlmClient`
The hosted demo runs on Gemini (`gemini-3.8-flash`, overridable with `GEMINI_MODEL`)
because its free tier lets reviewers test without cost. The agent depends only on the
`LlmClient` interface (`startSession → send`), so swapping in Claude or another model is one adapter.
A chat *session* (not a stateless call) is the seam because Gemini 3 must receive its own
thought signatures back during tool calling; the SDK chat object keeps them.

## 003 — Real data from free, keyless OpenStreetMap services
- City lookup: Nominatim. (Open-Meteo's geocoder was tried first and resolved "Bangalore" to
  *Bangalore Town, Pakistan*; Nominatim returns Bengaluru, and several candidates for ambiguous
  names like "Springfield", which the agent turns into a clarifying question.)
- Weather: Open-Meteo forecast for the coming Saturday.
- Places: Nominatim free-text category search ("vegetarian restaurant", "park") with `extratags`,
  which brings `diet:vegetarian`, cuisine and opening hours. Photon is the fallback source.
  Overpass was the first choice but its public servers timed out / errored during the build and
  now ask automated clients to self-host, so it was dropped.
**Why:** real venues beat mocks (bonus criterion) and keyless APIs mean zero setup for reviewers.
OSM has no prices or crowd data, so the model estimates cost and crowding and says so.

## 004 — Failure handling is part of the design, not an afterthought
| Failure | Behaviour |
|---|---|
| Vague input | `ask_user` tool ends the run with 1–2 questions; answers are sent back on the next run |
| Unknown / ambiguous city | geocoder returns candidates or a clear error; the agent asks or stops |
| No matching places / OSM down | search returns an empty list with a note; the agent builds a clearly labelled fallback plan of generic ideas |
| Invalid plan | `submit_plan` returns issues; the model revises (max 2 rejections, then the plan ships with visible warnings) |
| LLM error / missing key / runaway loop | a single `error` event with a human-readable message; loop capped at 12 steps |

## 005 — Streaming NDJSON trace
`POST /api/plan` streams one JSON event per line (`thought`, `tool_call`, `tool_result`,
`plan`, `clarify`, `error`). The UI renders the trace live. NDJSON over SSE because it is a plain
POST, needs no event-name parsing, and is trivial to test.

## 006 — Stateless clarifications
The server keeps no session. A clarifying round-trip re-runs the agent with the original
preferences plus the question/answer pairs. Simpler to host on serverless, nothing to expire.

## 007 — Tests at four agreed seams (TDD)
Deterministic planning rules, data adapters (with a fake `fetch`), the agent loop (with a scripted
fake `LlmClient`), and the API route. No tests against internals; no real network in tests.
