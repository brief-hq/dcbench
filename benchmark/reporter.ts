/**
 * Benchmark Report Generation
 *
 * Produces JSON result files and Markdown comparison reports.
 */

import * as fs from "fs";
import * as path from "path";

import type {
  BenchmarkConfig,
  BenchmarkReport,
  BenchmarkSummary,
  ConfigSummary,
  RunOptions,
  TaskRunResult,
} from "./types";

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function generateReport(
  results: TaskRunResult[],
  options: RunOptions,
): BenchmarkReport {
  const summary = computeSummary(results, options.configs);
  // Never serialize credentials: options.briefApiKey would otherwise land
  // verbatim in every results JSON on disk.
  const safeOptions: RunOptions = {
    ...options,
    briefApiKey: options.briefApiKey ? "[redacted]" : undefined,
  };
  return {
    timestamp: new Date().toISOString(),
    options: safeOptions,
    results,
    summary,
  };
}

export function ensureResultsDir(outputDir: string): void {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
}

export function writeJsonReport(
  report: BenchmarkReport,
  outputDir: string,
): string {
  const ts = report.timestamp.replace(/[:.]/g, "-");
  const filePath = path.join(outputDir, `run-${ts}.json`);
  fs.writeFileSync(filePath, JSON.stringify(report, null, 2), "utf-8");
  return filePath;
}

export function writeMarkdownReport(
  report: BenchmarkReport,
  outputDir: string,
): string {
  const ts = report.timestamp.replace(/[:.]/g, "-");
  const filePath = path.join(outputDir, `comparison-${ts}.md`);
  const md = buildMarkdown(report);
  fs.writeFileSync(filePath, md, "utf-8");
  return filePath;
}

// ---------------------------------------------------------------------------
// Summary Computation
// ---------------------------------------------------------------------------

function computeConfigSummary(
  results: TaskRunResult[],
  config: BenchmarkConfig,
): ConfigSummary {
  let configResults = results.filter((r) => r.config === config);
  if (configResults.length === 0) {
    return {
      config,
      totalEarned: 0,
      totalMax: 0,
      percentage: 0,
      tasksRun: 0,
      tasksPassed: 0,
      timedOutCount: 0,
      avgDurationMs: 0,
      briefCliUsageCount: 0,
      gotchaPassRate: 0,
    };
  }

  // Invalid runs (environment broke — FUNCTIONAL-SETUP-FAILURE) are excluded
  // from every aggregate: a harness failure must not read as an agent score
  // (review catch). They are counted separately below.
  const invalidCount = configResults.filter((r) => /FUNCTIONAL-SETUP-FAILURE|PLAN-FAILURE/.test(r.error ?? "")).length;
  configResults = configResults.filter((r) => !/FUNCTIONAL-SETUP-FAILURE|PLAN-FAILURE/.test(r.error ?? ""));
  if (configResults.length === 0) {
    return {
      config,
      totalEarned: 0,
      totalMax: 0,
      percentage: 0,
      tasksRun: 0,
      tasksPassed: 0,
      invalidCount,
      avgDurationMs: 0,
      briefCliUsageCount: 0,
      gotchaPassRate: 0,
    };
  }

  const totalEarned = configResults.reduce((s, r) => s + r.earnedScore, 0);
  const totalMax = configResults.reduce((s, r) => s + r.maxScore, 0);
  const tasksPassed = configResults.filter((r) => r.percentage > 50).length;
  const timedOutCount = configResults.filter((r) => r.agentTimedOut).length;
  const avgDurationMs =
    configResults.reduce((s, r) => s + r.durationMs, 0) / configResults.length;
  const allGotchas = configResults.flatMap((r) => r.gotchaResults);
  const gotchaPassRate =
    allGotchas.length > 0
      ? (allGotchas.filter((g) => g.passed).length / allGotchas.length) * 100
      : 0;
  const briefUsage = configResults.filter((r) => r.briefCliInvoked).length;
  const costed = configResults.filter((r) => typeof r.costUsd === "number");
  const totalCostUsd = costed.length
    ? costed.reduce((s2, r) => s2 + (r.costUsd ?? 0), 0)
    : undefined;
  const fEarned = configResults.reduce((a, r) => a + (r.functionalEarned ?? 0), 0);
  const fMax = configResults.reduce((a, r) => a + (r.functionalMax ?? 0), 0);
  const tokened = configResults.filter((r) => typeof r.inputTokens === "number");
  const avgInputTokens = tokened.length
    ? tokened.reduce((s2, r) => s2 + (r.inputTokens ?? 0), 0) / tokened.length
    : undefined;

  return {
    config,
    totalEarned,
    totalMax,
    percentage: totalMax > 0 ? (totalEarned / totalMax) * 100 : 0,
    tasksRun: configResults.length,
    tasksPassed,
    timedOutCount,
    invalidCount,
    avgDurationMs,
    briefCliUsageCount: briefUsage,
    gotchaPassRate,
    avgCostUsd: totalCostUsd !== undefined ? totalCostUsd / costed.length : undefined,
    totalCostUsd,
    avgInputTokens,
    functionalEarned: fMax > 0 ? fEarned : undefined,
    functionalMax: fMax > 0 ? fMax : undefined,
  };
}

function computeSummary(
  results: TaskRunResult[],
  configs: BenchmarkConfig[],
): BenchmarkSummary {
  const summary: BenchmarkSummary = {};

  if (configs.includes("A")) {
    summary.configA = computeConfigSummary(results, "A");
  }
  if (configs.includes("B")) {
    summary.configB = computeConfigSummary(results, "B");
  }
  if (configs.includes("B-lookup")) {
    summary.configBLookup = computeConfigSummary(results, "B-lookup");
  }
  if (configs.includes("textfile")) {
    summary.configTextfile = computeConfigSummary(results, "textfile");
  }
  if (configs.includes("textfile-append")) {
    summary.configTextfileAppend = computeConfigSummary(results, "textfile-append");
  }
  if (configs.includes("textfile-exhaust")) {
    summary.configTextfileExhaust = computeConfigSummary(results, "textfile-exhaust");
  }
  if (configs.includes("textfile-edited")) {
    summary.configTextfileEdited = computeConfigSummary(results, "textfile-edited");
  }
  if (summary.configA && summary.configB) {
    summary.liftPercentage =
      summary.configB.percentage - summary.configA.percentage;
  }

  return summary;
}

/** All configs the reporter knows about, in stable display order. */
const REPORT_CONFIG_ORDER = [
  "A",
  "B",
  "B-lookup",
  "textfile",
  "textfile-append",
  "textfile-edited",
  "textfile-exhaust",
] as const;

/** All ConfigSummary entries that actually ran, in a stable display order. */
function presentSummaries(summary: BenchmarkSummary): ConfigSummary[] {
  return [
    summary.configA,
    summary.configB,
    summary.configBLookup,
    summary.configTextfile,
    summary.configTextfileAppend,
    summary.configTextfileEdited,
  ].filter((s): s is ConfigSummary => Boolean(s));
}

// ---------------------------------------------------------------------------
// Markdown Builder
// ---------------------------------------------------------------------------

function buildMarkdown(report: BenchmarkReport): string {
  const lines: string[] = [];
  const { summary, options, results } = report;

  lines.push(`# Benchmark Results — ${report.timestamp}`);
  lines.push("");

  // Configuration section
  lines.push("## Configuration");
  lines.push(`- **Configs**: ${options.configs.join(", ")}`);
  lines.push(`- **Tasks**: ${options.taskIds.length} tasks, ${options.runs} run(s) each`);
  lines.push(`- **Timeout**: ${options.timeout / 1000}s per task`);
  lines.push(`- **Model**: ${options.model || "CLI default (not pinned)"}`);
  lines.push(`- **Agent-authored plan before coding**: ${options.planFirst ? "yes" : "no (Config B requests a Brief spec)"}`);
  lines.push("");

  // Summary table — one column per config that actually ran (1 to 3).
  lines.push("## Summary");
  lines.push("");

  const configLabel: Record<string, string> = {
    A: "Config A (No Brief)",
    B: "Config B (Full build)",
    "B-lookup": "Config B-lookup (retrieval only — NOT the paper's result)",
    textfile: "Config textfile (plain decision dump — no Brief)",
    "textfile-exhaust": "Config textfile-exhaust (raw organizational exhaust — the realistic DIY dump)",
    "textfile-append": "Config textfile-append (append-only decision log — no Brief)",
    "textfile-edited":
      "Config textfile-edited — hand-curated current state (subsidized curation baseline)",
  };

  const present = presentSummaries(summary);
  if (present.length > 0) {
    lines.push(`| Metric | ${present.map((s) => configLabel[s.config] ?? `Config ${s.config}`).join(" | ")} |`);
    lines.push(`|--------|${present.map(() => "---").join("|")}|`);
    lines.push(
      `| **Total Score** | ${present.map((s) => `${s.totalEarned}/${s.totalMax} (${s.percentage.toFixed(1)}%)`).join(" | ")} |`,
    );
    lines.push(
      `| **Tasks Passed (>50%)** | ${present.map((s) => `${s.tasksPassed}/${s.tasksRun}`).join(" | ")} |`,
      `| **Timed Out** | ${present.map((s) => (s.timedOutCount ? `**${s.timedOutCount}/${s.tasksRun} — scores are lower bounds**` : "0")).join(" | ")} |`,
      `| **Invalid (plan or environment failure, excluded)** | ${present.map((s) => (s.invalidCount ? `**${s.invalidCount}**` : "0")).join(" | ")} |`,
    );
    lines.push(
      `| **Gotcha Pass Rate** | ${present.map((s) => `${s.gotchaPassRate.toFixed(1)}%`).join(" | ")} |`,
    );
    lines.push(
      `| **Avg Duration** | ${present.map((s) => `${(s.avgDurationMs / 1000).toFixed(1)}s`).join(" | ")} |`,
    );
    lines.push(
      `| **Brief CLI Used** | ${present.map((s) => (s.config === "A" ? "N/A" : `${s.briefCliUsageCount}/${s.tasksRun} tasks`)).join(" | ")} |`,
    );
    if (present.some((x) => x.functionalMax)) {
      lines.push(
        `| **Functional (behavior-level)** | ${present.map((x) => (x.functionalMax ? `${x.functionalEarned}/${x.functionalMax}` : "—")).join(" | ")} |`,
      );
    }
    lines.push(
      `| **Avg Cost / Task (USD)** | ${present.map((s) => (s.avgCostUsd !== undefined ? `$${s.avgCostUsd.toFixed(2)}` : "—")).join(" | ")} |`,
    );
    lines.push(
      `| **Avg Input Tokens / Task** | ${present.map((s) => (s.avgInputTokens !== undefined ? `${Math.round(s.avgInputTokens / 1000)}k` : "—")).join(" | ")} |`,
    );
    if (summary.configA && summary.configB) {
      lines.push("");
      lines.push(`**Config B lift over Config A: ${fmtDelta(summary.liftPercentage)}%** (the paper's comparison)`);
    }
  }

  lines.push("");

  // Per-task breakdown
  lines.push("## Per-Task Breakdown");
  lines.push("");

  // Group results by task
  const taskIds = Array.from(new Set(results.map((r) => r.taskId)));

  for (const taskId of taskIds) {
    const taskResults = results.filter((r) => r.taskId === taskId);
    const firstResult = taskResults[0];

    lines.push(
      `### ${taskId}: ${firstResult.title}`,
    );
    lines.push("");

    // Gotcha table — one column per config actually present for this task.
    const taskConfigs = REPORT_CONFIG_ORDER.filter((c) =>
      taskResults.some((r) => r.config === c),
    );
    // Use the first run per config for the breakdown (averages belong in Summary).
    const firstByConfig = new Map(
      taskConfigs.map((c) => [c, taskResults.find((r) => r.config === c)!]),
    );

    lines.push(`| Gotcha | Decision | Weight | ${taskConfigs.map((c) => `Config ${c}`).join(" | ")} |`);
    lines.push(`|--------|----------|--------|${taskConfigs.map(() => "---").join("|")}|`);

    const gotchaIds = Array.from(
      new Set(taskConfigs.flatMap((c) => firstByConfig.get(c)!.gotchaResults.map((g) => g.gotchaId))),
    );

    for (const gId of gotchaIds) {
      const byConfig = taskConfigs.map((c) => firstByConfig.get(c)!.gotchaResults.find((g) => g.gotchaId === gId));
      const weight = byConfig.find((g) => g)?.weight || 0;
      const decisionId = byConfig.find((g) => g)?.decisionId || "—";
      lines.push(`| ${gId} | ${decisionId} | ${weight} | ${byConfig.map(fmtPassFail).join(" | ")} |`);
    }

    const scores = taskConfigs.map((c) => {
      const r = firstByConfig.get(c)!;
      return `**${r.earnedScore}/${r.maxScore} (${r.percentage.toFixed(0)}%)**`;
    });
    lines.push(`| **Total** | | | ${scores.join(" | ")} |`);

    lines.push("");
  }

  // Per-decision analysis
  lines.push("## Per-Decision Analysis");
  lines.push("");

  type Bucket = { passed: number; total: number };
  const reportConfigs = REPORT_CONFIG_ORDER.filter((c) =>
    results.some((r) => r.config === c),
  );
  const decisionMap = new Map<string, Record<string, Bucket>>();

  for (const r of results) {
    for (const g of r.gotchaResults) {
      if (!decisionMap.has(g.decisionId)) {
        const buckets: Record<string, Bucket> = {};
        for (const c of reportConfigs) buckets[c] = { passed: 0, total: 0 };
        decisionMap.set(g.decisionId, buckets);
      }
      const bucket = decisionMap.get(g.decisionId)![r.config];
      bucket.total++;
      if (g.passed) bucket.passed++;
    }
  }

  lines.push(`| Decision | ${reportConfigs.map((c) => `Config ${c} Pass Rate`).join(" | ")} |`);
  lines.push(`|----------|${reportConfigs.map(() => "---").join("|")}|`);

  for (const [decisionId, buckets] of Array.from(decisionMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const cells = reportConfigs.map((c) => {
      const b = buckets[c];
      return b.total > 0 ? `${b.passed}/${b.total}` : "—";
    });
    lines.push(`| ${decisionId} | ${cells.join(" | ")} |`);
  }

  lines.push("");

  // Detailed results (collapsible)
  lines.push("## Detailed Results");
  lines.push("");

  for (const r of results) {
    lines.push(`<details>`);
    lines.push(
      `<summary>${r.taskId} Config ${r.config} Run ${r.runIndex + 1} — ${r.earnedScore}/${r.maxScore} (${r.percentage.toFixed(0)}%)</summary>`,
    );
    lines.push("");
    lines.push(`- **Exit code**: ${r.agentExitCode ?? "N/A"}`);
    lines.push(`- **Duration**: ${(r.durationMs / 1000).toFixed(1)}s`);
    lines.push(`- **Timed out**: ${r.agentTimedOut ? "Yes" : "No"}`);
    lines.push(`- **Changes**: ${r.diffFileList.length > 0 ? r.diffFileList.join(", ") : "None"}`);
    lines.push(`- **Brief CLI used**: ${r.briefCliInvoked ? "Yes" : "No"}`);
    lines.push(`- **Expected files matched**: ${r.expectedFilesMatched ? "Yes" : "No"}`);
    if (r.error) {
      lines.push(`- **Error**: ${r.error}`);
    }
    lines.push("");

    lines.push("**Gotcha results:**");
    lines.push("");
    for (const g of r.gotchaResults) {
      const status = g.passed ? "PASS" : "FAIL";
      const details: string[] = [];
      if (g.passCheckMatched) details.push("pass matched");
      if (g.failCheckMatched) details.push("fail matched");
      if (g.error) details.push(`error: ${g.error}`);
      if (details.length === 0) details.push("no checks matched");
      lines.push(`- ${g.gotchaId}: **${status}** (${details.join(", ")})`);
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtDelta(n: number | undefined): string {
  if (n === undefined) return "—";
  return n >= 0 ? `+${n.toFixed(1)}` : n.toFixed(1);
}

function fmtPassFail(g: { passed: boolean } | undefined): string {
  if (!g) return "—";
  return g.passed ? "PASS" : "FAIL";
}
