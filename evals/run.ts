import { writeFileSync } from "node:fs";
import type { AgentEvent } from "../src/lib/agent/events";
import { geminiFromEnv } from "../src/lib/agent/gemini";
import { runAgent } from "../src/lib/agent/run-agent";
import { planRequestSchema } from "../src/lib/domain";
import { CASES } from "./cases";
import { type EvalCase, type Grade, gradeRun } from "./graders";

const PAUSE_MS = Number(process.env.EVAL_PAUSE_MS ?? 35_000);
const QUOTA_RETRY_MS = 60_000;
const REPORT = new URL("./REPORT.md", import.meta.url);

interface Result {
  evalCase: EvalCase;
  grades: Grade[];
  seconds: number;
}

async function runCase(evalCase: EvalCase): Promise<Result> {
  const request = planRequestSchema.parse({ preferences: evalCase.preferences, clarifications: evalCase.clarifications });
  const started = Date.now();
  const events: AgentEvent[] = [];
  for await (const event of runAgent(request, { llm: geminiFromEnv(), fetchFn: fetch, today: new Date() })) events.push(event);
  return { evalCase, grades: gradeRun(evalCase, events), seconds: Math.round((Date.now() - started) / 1000) };
}

const hitQuota = (result: Result) => result.grades.some((g) => g.detail.includes("planner is busy"));
const passed = (result: Result) => result.grades.every((g) => g.pass);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const only = process.argv[2];
  const cases = only ? CASES.filter((c) => c.id === only) : CASES;
  const results: Result[] = [];
  for (const [i, evalCase] of cases.entries()) {
    if (i > 0) await sleep(PAUSE_MS);
    let result = await runCase(evalCase);
    if (hitQuota(result)) {
      await sleep(QUOTA_RETRY_MS);
      result = await runCase(evalCase);
    }
    results.push(result);
    const failures = result.grades.filter((g) => !g.pass);
    console.log(`${passed(result) ? "PASS" : "FAIL"} ${evalCase.id} (${result.seconds}s)${failures.map((g) => `\n     ✕ ${g.check}: ${g.detail}`).join("")}`);
  }
  if (!only) writeFileSync(REPORT, report(results));
  const passCount = results.filter(passed).length;
  console.log(`\n${passCount}/${results.length} cases passed`);
  process.exitCode = passCount === results.length ? 0 : 1;
}

function report(results: Result[]): string {
  const checks = results.flatMap((r) => r.grades);
  const byCheck = Map.groupBy(checks, (g) => g.check);
  const median = [...results.map((r) => r.seconds)].sort((a, b) => a - b)[Math.floor(results.length / 2)];
  return [
    "# Agent eval report",
    "",
    `Run ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC against the real agent (model: ${process.env.GEMINI_MODEL || "default"}). Regenerate with \`npm run eval\`.`,
    "",
    `**${results.filter(passed).length} of ${results.length} cases passed** · ${checks.filter((g) => g.pass).length} of ${checks.length} checks passed · median ${median} s per plan`,
    "",
    "## Checks",
    "",
    "| Check | Passed |",
    "|---|---|",
    ...[...byCheck].map(([check, grades]) => `| ${check} | ${grades.filter((g) => g.pass).length}/${grades.length} |`),
    "",
    "## Cases",
    "",
    "| Case | What it tests | Result | Time | Notes |",
    "|---|---|---|---|---|",
    ...results.map((r) => {
      const failures = r.grades.filter((g) => !g.pass);
      const notes = failures.length ? failures.map((g) => `✕ ${g.check}: ${g.detail}`).join("<br>") : r.grades[0].detail;
      return `| ${r.evalCase.id} | ${r.evalCase.description} | ${passed(r) ? "✅" : "❌"} | ${r.seconds} s | ${notes.replaceAll("|", "/")} |`;
    }),
    "",
  ].join("\n");
}

main();
