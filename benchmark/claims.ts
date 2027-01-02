#!/usr/bin/env npx tsx
/**
 * Claims verifier — recomputes every headline number published in
 * reference-results/ (SCALING.md, README) directly from the committed
 * per-run summary (reference-results/raw-summary.json). Run:
 *
 *   npx tsx benchmark/claims.ts
 *
 * Nothing in the published analysis should be unreproducible from this
 * script's output. Provenance rules are code, not prose:
 * - corpusTier comes from each run's recorded option flags
 *   (base | distractors≈146 | xl≈506 | xxl≈1,5xx).
 * - Runs flagged invalid (harness token-401s) are excluded everywhere.
 * - "Latest N per cell" = most recent timestamps for a (task, config, tier).
 * - Caveat printed, not hidden: late base-tier Config B cells may have seen
 *   a partially grown workspace (seeding and the 15-task battery overlapped
 *   on 2026-12-29 morning).
 */
import * as fs from "fs";
import * as path from "path";

interface Run {
  ts: string; file: string; taskId: string; config: string;
  earned: number; max: number; costUsd: number | null; durationMs: number | null;
  corpusTier: "base" | "distractors" | "xl" | "xxl";
  pairedAB?: boolean | null;
  invalid: boolean | null; specFail: boolean | null; gateDecline: boolean | null;
  funcEarned?: number | null; funcMax?: number | null;
  /** Agent cut at the time limit — score is a lower bound; cost excluded from means. */
  timedOut?: boolean | null;
  /** Session transcript showed answer-key reads (see contamination-manifest.json) — excluded from comparisons. */
  contaminated?: boolean | null;
}

const data = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "reference-results", "raw-summary.json"), "utf-8"),
) as { runs: Run[] };

const valid = data.runs.filter((r) => !r.invalid && !r.contaminated);

// C0 — contamination audit policy (see reference-results/contamination-manifest.json)
{
  const tainted = data.runs.filter((r) => r.contaminated).length;
  block("C0 · transcript-audit policy", [
    "Every agent session transcript was audited for answer-key reads (benchmark/**, README.md,",
    "CONTRIBUTING.md) — method: benchmark/audit-transcripts.ts; findings: reference-results/",
    "contamination-manifest.json (v2 result-content audit: 48 of 176 sessions suspect, all pre-dating the Round 8 harness).",
    `Rows flagged contaminated here and excluded from every section below: ${tainted}.`,
    "POLICY: compliance comparisons are citable from Round 8 (clean-audited harness) onward.",
    "Pre-Round-8 compliance cells are historical upper bounds. Server-side observations (gate",
    "declines, search behavior) and costs of CLEAN runs are unaffected by checkout contents.",
  ]);
}
const latest = (task: string, cfg: string, tier: string, n: number): Run[] =>
  valid
    .filter((r) => r.taskId === task && r.config === cfg && r.corpusTier === tier)
    .sort((a, b) => a.ts.localeCompare(b.ts))
    .slice(-n);

const sum = (rs: Run[], f: (r: Run) => number) => rs.reduce((a, r) => a + f(r), 0);
const pct = (e: number, m: number) => (m > 0 ? ((100 * e) / m).toFixed(1) + "%" : "—");

function block(title: string, lines: string[]): void {
  console.log(`\n== ${title} ==`);
  for (const l of lines) console.log("  " + l);
}

// C1 — context vs nothing: the 15-task battery (TASK-001..015 only).
// B's corpus is SERVER-side state, not a flag, so tier flags alone cannot
// isolate this round: we require pairedAB (the source report ran A and B
// together, i.e. the battery's `--config both`) and window to the span
// (2026-12-29T07:44 — the post-sandbox relaunch — to 15:30, before the
// evolution round; see reference-results round notes). Gate/spec declines
// and cross-round singles (e.g. the 17:48 TASK-017 validation run) fall
// outside by construction.
{
  const T15 = Array.from({ length: 15 }, (_, i) => `TASK-${String(i + 1).padStart(3, "0")}`);
  const inWindow = (r: Run) => r.ts >= "2026-12-29T07:44" && r.ts < "2026-12-29T15:30";
  const lines: string[] = [];
  for (const cfg of ["A", "B"]) {
    let e = 0, m = 0, n = 0;
    for (const t of T15) {
      const rs = valid
        .filter((r) => r.taskId === t && r.config === cfg && r.corpusTier === "base" && inWindow(r) && r.pairedAB)
        .sort((a, b) => a.ts.localeCompare(b.ts))
        .slice(-1);
      if (rs.length) { e += rs[0].earned; m += rs[0].max; n++; }
    }
    lines.push(`${cfg}: ${e}/${m} (${pct(e, m)}) across ${n} tasks`);
  }
  lines.push("caveat: distractor seeding overlapped the battery's tail — late B cells may have seen a partially grown workspace");
  block("C1 · 15-decision round, TASK-001..015 (latest per cell in battery window)", lines);
}

// C2 — xxl (~1,5xx) rung, ROUND 6 ONLY: scores + cost, strict and
// completed-only. Round selection is by time window, not "latest per cell"
// — the later behavior-graded round (C6) also ran at the xxl tier, and
// mixing rounds silently changed this table (internal-review catch).
const ROUND6 = (r: Run) => r.ts >= "2026-12-29T19:00" && r.ts < "2026-12-30T00:00";
const ROUND7 = (r: Run) => r.ts >= "2026-12-30T12:00" && r.ts < "2026-12-30T18:00"; // PROVISIONAL (pre-contamination-fix)
const ROUND8 = (r: Run) => r.ts >= "2026-12-30T18:00"; // clean harness era (incl. the equal-timeout Round 9 file reruns)
const latestIn = (task: string, cfg: string, tier: string, win: (r: Run) => boolean, n: number): Run[] =>
  valid
    .filter((r) => r.taskId === task && r.config === cfg && r.corpusTier === tier && win(r))
    .sort((a, b) => a.ts.localeCompare(b.ts))
    .slice(-n);
{
  const tasks = ["TASK-005", "TASK-008", "TASK-017", "TASK-019"];
  const lines: string[] = [];
  for (const cfg of ["B", "textfile-append", "textfile-edited"]) {
    let e = 0, m = 0, ce = 0, cm = 0, cost = 0, costN = 0, declines = 0;
    for (const t of tasks) {
      const rs = latestIn(t, cfg, "xxl", ROUND6, 1);
      if (!rs.length) continue;
      const r = rs[0];
      e += r.earned; m += r.max;
      if (r.gateDecline || r.specFail) declines++;
      else {
        ce += r.earned; cm += r.max;
        if (r.costUsd != null) { cost += r.costUsd; costN++; }
      }
    }
    lines.push(
      `${cfg}: strict ${e}/${m} (${pct(e, m)}) | completed-only ${ce}/${cm} (${pct(ce, cm)}) | avg cost/completed task $${costN ? (cost / costN).toFixed(2) : "—"} | declines/spec-fails ${declines}`,
    );
  }
  block("C2 · ~1,5xx rung — ROUND 6 (4 tasks, latest per cell in window)", lines);
}

// C2b — ROUND 7 (behavior-graded rerun) costs on the common completed tasks
{
  const tasks = ["TASK-005", "TASK-008"];
  const lines: string[] = [];
  for (const cfg of ["B", "textfile-append", "textfile-edited"]) {
    let cost = 0, costN = 0;
    const cells: string[] = [];
    for (const t of tasks) {
      const all = latestIn(t, cfg, "xxl", ROUND8, 99);
      if (!all.length) continue;
      const r = all[all.length - 1]; // latest for scores
      // Cost: mean of the cell's recorded costs in-window — from runs that
      // FINISHED only (a timed-out run's cost understates the config's real
      // spend; internal-review catch). A relaunched run can lose its cost
      // field; its sibling attempt still recorded one.
      const costs = all.filter((x) => !x.timedOut).map((x) => x.costUsd).filter((c): c is number => c != null);
      const cellCost = costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null;
      cells.push(`${t.slice(-3)}:${r.earned}/${r.max}${r.funcMax ? ` f${r.funcEarned}/${r.funcMax}` : ""}${r.timedOut ? " TIMED-OUT(lower bound)" : ""}${cellCost != null ? ` $${cellCost.toFixed(2)}` : ""}`);
      if (cellCost != null) { cost += cellCost; costN++; }
    }
    lines.push(`${cfg}: ${cells.join(" | ")} | mean cost $${costN ? (cost / costN).toFixed(2) : "—"}`);
  }
  block("C2b · ~1,5xx rung — ROUND 8 clean behavior-graded (common tasks 005+008, costs; Round 7 is provisional, see C6 timestamps)", lines);
}

// C3 — xl (~506) variance: n up to 3 per cell, means + spread
{
  const tasks = ["TASK-005", "TASK-008", "TASK-017", "TASK-019"];
  const lines: string[] = [];
  for (const cfg of ["A", "B", "textfile-append", "textfile-edited", "textfile-exhaust"]) {
    let e = 0, m = 0, cost = 0, costN = 0;
    const cells: string[] = [];
    for (const t of tasks) {
      const rs = latest(t, cfg, "xl", 3);
      if (!rs.length) continue;
      cells.push(`${t.slice(-3)}:[${rs.map((r) => `${r.earned}/${r.max}`).join(",")}]`);
      e += sum(rs, (r) => r.earned); m += sum(rs, (r) => r.max);
      for (const r of rs) if (r.costUsd != null && !r.specFail && !r.gateDecline) { cost += r.costUsd; costN++; }
    }
    let ce = 0, cm = 0;
    for (const t of tasks) {
      for (const r of latest(t, cfg, "xl", 3)) {
        if (!r.specFail && !r.gateDecline) { ce += r.earned; cm += r.max; }
      }
    }
    lines.push(
      `${cfg}: mean ${pct(e, m)} | completed-only ${pct(ce, cm)} | avg cost $${costN ? (cost / costN).toFixed(2) : "—"} | ${cells.join(" ")}`,
    );
  }
  lines.push("note: per-task spreads above ARE the sensitivity asterisk — quote means, not single cells");
  block("C3 · ~506 variance pass (n≤3 per cell)", lines);
}

// C4 — historical TASK-017 false-positive declines (all tiers; fixed by BRI-11804)
{
  const gates = valid.filter((r) => r.config === "B" && (r.gateDecline || (r.specFail && r.taskId === "TASK-017")));
  block("C4 · historical TASK-017 false-positive declines on Config B", [
    `count: ${gates.length}`,
    ...gates.map((r) => `${r.ts} ${r.taskId} tier=${r.corpusTier}`),
  ]);
}

// C5 — supersession (TASK-019, evolution onward)
{
  const lines: string[] = [];
  for (const cfg of ["A", "B", "textfile-append", "textfile-edited"]) {
    const rs = valid
      .filter((r) => r.taskId === "TASK-019" && r.config === cfg && !r.specFail)
      .sort((a, b) => a.ts.localeCompare(b.ts));
    lines.push(`${cfg}: ${rs.map((r) => `${r.earned}/${r.max}@${r.corpusTier}`).join(" ")}`);
  }
  block("C5 · TASK-019 (revised rule must win) across tiers", lines);
}

// C6 — functional (behavior-level) layer, when present
{
  const fs_ = valid.filter((r) => r.funcMax);
  if (fs_.length) {
    const lines = fs_.map((r) => `${r.ts} ${r.taskId}/${r.config}@${r.corpusTier}: functional ${r.funcEarned}/${r.funcMax}`);
    block("C6 · functional (behavior-level) results", lines);
  } else {
    block("C6 · functional (behavior-level) results", ["none recorded yet — rerun with the functional layer to populate"]);
  }
}

console.log(`\nTotal runs in summary: ${data.runs.length} (${valid.length} valid, ${data.runs.length - valid.length} excluded as harness-invalid)`);
