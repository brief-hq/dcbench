#!/usr/bin/env npx tsx
/**
 * Benchmark Harness — CLI Entry Point
 *
 * Usage:
 *   npx tsx benchmark/run.ts                          # Paper's 8 tasks, Config A+B, 3 runs each (default)
 *   npx tsx benchmark/run.ts --config A               # Config A only
 *   npx tsx benchmark/run.ts --config B-lookup         # Retrieval-only mode (NOT the paper's result)
 *   npx tsx benchmark/run.ts --config A,B,textfile-append,textfile-edited \
 *                            --tasks 19,20,21 --runs 1  # Evolution round (comma-separated configs)
 *   npx tsx benchmark/run.ts --tasks all               # Extended 15-task set instead of the paper's 8
 *   npx tsx benchmark/run.ts --tasks 1,3,5             # Explicit subset of tasks
 *   npx tsx benchmark/run.ts --dry-run                 # Print plan without executing
 *   npx tsx benchmark/run.ts --runs 1 --timeout 600    # Override runs / timeout (seconds)
 *   npx tsx benchmark/run.ts --model claude-sonnet-4-5-20250929  # Pin a model (default: CLI's own default)
 *   npx tsx benchmark/run.ts --config A,textfile --plan-first    # Same planning pass for both contexts
 *   npx tsx benchmark/run.ts --verbose                 # Show agent stdout in real-time
 *
 * Config B (full build) needs BRIEF_API_URL / BRIEF_API_KEY (or --brief-api-url /
 * --brief-api-key) — the same credentials used by benchmark/seed.ts.
 */

import * as fs from "fs";
import * as path from "path";

import { BENCHMARK_TASKS, PAPER_TASK_IDS, getTaskById } from "./tasks";
import {
  checkClaudeCli,
  checkBriefCli,
  checkBriefApiCreds,
  checkSeedData,
  runBenchmark,
} from "./runner";
import {
  generateReport,
  ensureResultsDir,
  writeJsonReport,
  writeMarkdownReport,
} from "./reporter";
import type { BenchmarkConfig, RunOptions } from "./types";

// ---------------------------------------------------------------------------
// CLI Argument Parsing
// ---------------------------------------------------------------------------

function getArgValue(args: string[], flag: string): string | undefined {
  // --flag=value
  const eqArg = args.find((a) => a.startsWith(`${flag}=`));
  if (eqArg) return eqArg.split("=").slice(1).join("=");

  // --flag value
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length && !args[idx + 1].startsWith("--")) {
    return args[idx + 1];
  }

  return undefined;
}

function parseArgs(): RunOptions {
  const args = process.argv.slice(2);

  // --config A|B|B-lookup|textfile|textfile-append|textfile-edited|both,
  // or a comma-separated list (e.g. --config A,B,textfile-append,textfile-edited
  // for the evolution round in one invocation).
  // Default: both — A + B on the paper's task set, with B's HTTP spec pathway.
  const VALID_CONFIGS: readonly BenchmarkConfig[] = [
    "A",
    "B",
    "B-lookup",
    "textfile",
    "textfile-append",
    "textfile-edited",
    "textfile-exhaust",
  ];
  const configArg = getArgValue(args, "--config") || "both";
  let configs: BenchmarkConfig[];
  if (configArg === "both") {
    configs = ["A", "B"];
  } else {
    const parsed = configArg.split(",").map((c) => c.trim()).filter(Boolean);
    const invalid = parsed.filter(
      (c) => !(VALID_CONFIGS as readonly string[]).includes(c),
    );
    if (parsed.length === 0 || invalid.length > 0) {
      console.error(
        `Invalid --config: ${configArg}. Must be "both" or a comma-separated list of: ${VALID_CONFIGS.join(", ")}.`,
      );
      process.exit(1);
    }
    configs = Array.from(new Set(parsed)) as BenchmarkConfig[];
  }

  // --tasks paper|all|1,2,3 (default: paper — the 8-task/41-point set the headline numbers use)
  const tasksArg = getArgValue(args, "--tasks") || "paper";
  let taskIds: string[];
  if (tasksArg === "paper") {
    taskIds = [...PAPER_TASK_IDS];
  } else if (tasksArg === "all") {
    taskIds = BENCHMARK_TASKS.map((t) => t.taskId);
  } else {
    taskIds = tasksArg.split(",").map((id) => {
      const trimmed = id.trim();
      // Allow "1" as shorthand for "TASK-001"
      if (/^\d+$/.test(trimmed)) {
        return `TASK-${trimmed.padStart(3, "0")}`;
      }
      return trimmed;
    });
    // Validate
    for (const id of taskIds) {
      if (!getTaskById(id)) {
        console.error(`Unknown task ID: ${id}`);
        process.exit(1);
      }
    }
  }

  // --runs N (default: 3 — matches the paper's "3 runs per task per config" methodology)
  const runs = parseInt(getArgValue(args, "--runs") || "3", 10);
  if (isNaN(runs) || runs < 1) {
    console.error("--runs must be a positive integer.");
    process.exit(1);
  }

  // --timeout N in seconds. ONE default for every config (internal-review
  // catch: a config-dependent default silently gave file configs 300s while
  // Config B got 1800s when configs ran in separate invocations — three
  // Round 8 file runs were cut at the limit and the asymmetry was invisible
  // in the write-up). Config B's spec-generation
  // round trip plus a real build needs much longer than the old lookup-only flow —
  // the paper's Config B used up to a 30-minute timeout per task. A live smoke test
  // of this harness (single task) hit the old flat 300s default mid-build and timed
  // out before finishing, confirming 300s is too short for "B". "A" and "B-lookup"
  // keep the shorter default since they don't do a Brief spec round trip first.
  const timeoutExplicit = getArgValue(args, "--timeout") !== undefined;
  const defaultTimeoutSec = 1800;
  const timeoutSec = parseInt(getArgValue(args, "--timeout") || String(defaultTimeoutSec), 10);
  if (isNaN(timeoutSec) || timeoutSec < 1) {
    console.error("--timeout must be a positive integer (seconds).");
    process.exit(1);
  }
  if (!timeoutExplicit) {
    console.log(`(--timeout defaults to ${defaultTimeoutSec}s for EVERY config — identical budgets are a fairness requirement. Override with --timeout if needed.)`);
  }

  // --dry-run
  const dryRun = args.includes("--dry-run");

  // --verbose
  const verbose = args.includes("--verbose");

  // --model (default: whatever the installed `claude` CLI resolves — NOT pinned
  // unless you pass this. Pin it for any result you intend to compare run-to-run.)
  const model = getArgValue(args, "--model") || "";
  const planFirst = args.includes("--plan-first");
  if (planFirst && configs.includes("B")) {
    console.error("--plan-first cannot be combined with Config B, which already gets a Brief-generated spec. Run B separately.");
    process.exit(1);
  }

  // --distractors: textfile mode includes the synthetic distractor corpus.
  // Keep in lockstep with what you seeded (seed.ts --distractors) or the
  // Brief-vs-textfile comparison is apples-to-oranges.
  const includeDistractors = args.includes("--distractors");

  // --xl: additionally include the 360-decision XL distractor corpus
  // (seed-data-distractors-xl.ts) — corpus-scale sweeps. Seed with the same
  // flags you run with, or configs see mismatched corpora.
  const includeXl = args.includes("--xl");

  // --xxl: the ~1,500-decision rung (adds both 500-decision XXL files).
  const includeXxl = args.includes("--xxl");

  // Brief API creds for Config B (full build). Falls back to env vars, same as seed.ts.
  const briefApiUrl = getArgValue(args, "--brief-api-url") || process.env.BRIEF_API_URL;
  const briefApiKey = getArgValue(args, "--brief-api-key") || process.env.BRIEF_API_KEY;

  return {
    configs,
    taskIds,
    runs,
    dryRun,
    timeout: timeoutSec * 1000,
    verbose,
    model,
    planFirst,
    includeDistractors,
    includeXl,
    includeXxl,
    briefApiUrl,
    briefApiKey,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/**
 * Stale-corpus guard (mirrors the --distractors lockstep warning): the
 * evolution-round tasks (TASK-019+) score Config B against the stage-2
 * revised corpus. If the snapshot was never upgraded by
 * `seed.ts --stage 2` (version < 2), Brief is still serving the
 * pre-revision rulings and the comparison is apples-to-oranges.
 */
function warnIfStage2CorpusStale(options: RunOptions, repoPath: string): void {
  if (!options.configs.includes("B")) return;
  const hasEvoTask = options.taskIds.some((id) => {
    const m = id.match(/^TASK-(\d+)$/);
    return m ? parseInt(m[1], 10) >= 19 : false;
  });
  if (!hasEvoTask) return;

  const snapshotPath = path.join(repoPath, "benchmark", "seed-snapshot.json");
  let version = 0;
  try {
    version = (JSON.parse(fs.readFileSync(snapshotPath, "utf-8")) as { version?: number }).version ?? 0;
  } catch {
    // Missing/unreadable snapshot — preflight handles the hard failure; warn here.
  }
  if (version < 2) {
    console.warn(
      "WARNING: evolution-round task(s) (TASK-019+) with Config B, but seed-snapshot.json " +
        `is ${version === 0 ? "missing" : `version ${version}`} — the stage-2 revision events ` +
        "have not been replayed into Brief. Run `npx tsx benchmark/seed.ts --stage 2` first, " +
        "or Brief will serve the pre-revision corpus (stale comparison).",
    );
  }
}

async function main() {
  const options = parseArgs();
  const repoPath = path.resolve(__dirname, "..");

  console.log("=== Brief Benchmark Harness ===");
  console.log(`Configs:  ${options.configs.join(", ")}`);
  console.log(`Tasks:    ${options.taskIds.length} (${options.taskIds.join(", ")})`);
  console.log(`Runs:     ${options.runs} per task per config`);
  console.log(`Timeout:  ${options.timeout / 1000}s`);
  console.log(`Model:    ${options.model || "(claude CLI default — not pinned)"}`);
  console.log(`Planning: ${options.planFirst ? "separate agent plan before coding" : "none (Config B still gets its Brief spec)"}`);
  console.log(`Dry run:  ${options.dryRun}`);
  console.log(`Verbose:  ${options.verbose}`);
  console.log("");

  warnIfStage2CorpusStale(options, repoPath);

  // Preflight checks (skip in dry-run)
  if (!options.dryRun) {
    // Always need claude CLI
    checkClaudeCli();

    // Config B (full build) and B-lookup both need brief CLI + seed data.
    // B additionally needs API creds to request a spec.
    if (options.configs.includes("B") || options.configs.includes("B-lookup")) {
      checkBriefCli();
      checkSeedData(repoPath);
    }
    if (options.configs.includes("B")) {
      checkBriefApiCreds(options);
    }
  }

  // Dry-run mode: print plan and exit
  if (options.dryRun) {
    console.log("--- Dry Run Plan ---\n");
    for (const taskId of options.taskIds) {
      const task = getTaskById(taskId)!;
      for (const config of options.configs) {
        for (let i = 0; i < options.runs; i++) {
          console.log(
            `${task.taskId} | Config ${config} | Run ${i + 1}/${options.runs}`,
          );
          console.log(`  Title:   ${task.title}`);
          console.log(
            `  Prompt:  "${task.prompt.slice(0, 100)}${task.prompt.length > 100 ? "..." : ""}"`,
          );
          console.log(
            `  Gotchas: ${task.gotchas.length} (max score: ${task.maxScore})`,
          );
          if (config === "B") {
            console.log("  Brief:   requests an approved spec from Brief, then builds against it");
            console.log("           (requires BRIEF_API_URL/BRIEF_API_KEY — not just the CLI)");
          }
          if (options.planFirst) {
            console.log("  Plan:    agent writes a plan before coding; same time budget and model");
          }
          if (config === "B-lookup") {
            console.log("  Brief:   CLAUDE.md nudge only — retrieval, NOT the paper's result");
          }
          if (config === "textfile-exhaust") {
            console.log("  Decisions: full organizational exhaust (meetings/Slack/email/tickets/docs/CRM, ~95K tokens) dumped into CLAUDE.md — the realistic DIY alternative");
          }
          if (config === "textfile") {
            console.log(
              `  Decisions: dumped verbatim into CLAUDE.md${options.includeDistractors ? " (plus distractor corpus)" : ""} — no Brief involved`,
            );
          }
          if (config === "textfile-append") {
            console.log(
              "  Decisions: append-only decision log in CLAUDE.md, revisions appended with dates — no Brief involved",
            );
          }
          if (config === "textfile-edited") {
            console.log(
              "  Decisions: hand-curated current-state decision log — subsidized-maintenance baseline, no Brief involved",
            );
          }
          console.log("");
        }
      }
    }
    console.log("Dry run complete. No agents were executed.");
    return;
  }

  // Run benchmark
  const results = await runBenchmark(options, repoPath);

  // Generate reports
  const outputDir = path.resolve(__dirname, "results");
  ensureResultsDir(outputDir);

  const report = generateReport(results, options);
  const jsonPath = writeJsonReport(report, outputDir);
  const mdPath = writeMarkdownReport(report, outputDir);

  console.log("\n=== Benchmark Complete ===");
  console.log(`JSON report:     ${jsonPath}`);
  console.log(`Markdown report: ${mdPath}`);

  console.log("");
  if (report.summary.configA) {
    console.log(`Config A (No Brief):        ${report.summary.configA.percentage.toFixed(1)}%`);
  }
  if (report.summary.configB) {
    console.log(`Config B (Full build):      ${report.summary.configB.percentage.toFixed(1)}%`);
  }
  if (report.summary.configBLookup) {
    console.log(`Config B-lookup (retrieval only, NOT the paper's result): ${report.summary.configBLookup.percentage.toFixed(1)}%`);
  }
  if (report.summary.configTextfile) {
    console.log(`Config textfile (plain decision dump): ${report.summary.configTextfile.percentage.toFixed(1)}%`);
  }
  if (report.summary.configTextfileAppend) {
    console.log(`Config textfile-append (append-only log): ${report.summary.configTextfileAppend.percentage.toFixed(1)}%`);
  }
  if (report.summary.configTextfileEdited) {
    console.log(`Config textfile-edited (subsidized curation baseline): ${report.summary.configTextfileEdited.percentage.toFixed(1)}%`);
  }
  if (report.summary.configA && report.summary.configB) {
    console.log(`Config B lift over A (the paper's comparison): ${report.summary.liftPercentage?.toFixed(1)}%`);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
