/**
 * Benchmark Runner — Agent Execution with Git Isolation
 *
 * Manages git worktree lifecycle, spawns the Claude CLI, captures output,
 * and collects diff artifacts for scoring.
 */

import { spawn, execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

import { getTaskById } from "./tasks";
import type { BenchmarkTask } from "./tasks";
import { scoreTask, scoreFunctional, type ScoringContext } from "./scorer";
import {
  LOOKUP_CLAUDE_MD_CONTENT,
  buildClaudeMdContent,
  textfileClaudeMdContent,
  textfileExhaustClaudeMdContent,
  textfileAppendClaudeMdContent,
  textfileEditedClaudeMdContent,
} from "./claude-md";
import { BENCHMARK_DECISIONS, type DecisionPayload } from "./seed-data";
import { type CuratedDecision, STAGE1_SEED_DATE, CURATED_CURRENT_DECISIONS, REVISION_EVENTS } from "./seed-data-revisions";
import { requestBriefSpec, reportCompletion } from "./brief-spec-client";
import type { BenchmarkConfig, RunOptions, TaskRunResult } from "./types";

// ---------------------------------------------------------------------------
// Preflight Checks
// ---------------------------------------------------------------------------

/**
 * Verify `claude` CLI is available on PATH.
 * Required for both Config A and Config B.
 */
export function checkClaudeCli(): void {
  try {
    execSync("which claude", { encoding: "utf-8", stdio: "pipe" });
  } catch {
    console.error(
      "ERROR: `claude` CLI not found on PATH.\n" +
        "Install Claude Code: https://docs.anthropic.com/en/docs/claude-code\n" +
        "Then ensure `claude` is available in your shell.",
    );
    process.exit(1);
  }
}

/**
 * Verify `brief` CLI is available on PATH.
 * Required for both "B" and "B-lookup" — the coding agent needs it to query decisions.
 */
export function checkBriefCli(): void {
  try {
    execSync("which brief", { encoding: "utf-8", stdio: "pipe" });
  } catch {
    console.error(
      "ERROR: `brief` CLI not found on PATH.\n" +
        "Configs B and B-lookup require Brief CLI for the coding agent to query decisions.\n" +
        "Install: npm install -g @briefhq/cli\n" +
        "Then authenticate: brief login\n" +
        "(`brief login` opens a browser session; it does not print an API key — generate a\n" +
        " personal API key from the Brief web app's settings page for BRIEF_API_KEY below.)",
    );
    process.exit(1);
  }
}

/**
 * Verify Brief API credentials are set for Config B's spec-generation step.
 * Required only for "B" (full build) — "B-lookup" only needs the CLI on PATH.
 */
export function checkBriefApiCreds(options: Pick<RunOptions, "briefApiUrl" | "briefApiKey">): void {
  if (!options.briefApiUrl || !options.briefApiKey) {
    console.error(
      "ERROR: Config B requires BRIEF_API_URL and BRIEF_API_KEY (or --brief-api-url / --brief-api-key)\n" +
        "to request a build spec from Brief. These are the same credentials used by benchmark/seed.ts.\n" +
        "If you only want to test retrieval (not the full build flow), use --config B-lookup instead.",
    );
    process.exit(1);
  }
}

/**
 * Verify the Brief workspace is seeded with benchmark data.
 * Runs `npx tsx benchmark/seed.ts --verify` and fails fast if seed data is missing.
 */
export function checkSeedData(repoPath: string): void {
  const snapshotPath = path.join(repoPath, "benchmark", "seed-snapshot.json");
  if (!fs.existsSync(snapshotPath)) {
    console.error(
      "ERROR: Brief workspace not seeded — no seed-snapshot.json found.\n" +
        "Run: npx tsx benchmark/seed.ts --api-url=<url> --api-key=<key>\n" +
        "Then re-run the benchmark.",
    );
    process.exit(1);
  }
  console.log("Seed snapshot found — Brief workspace previously seeded.");
}

// ---------------------------------------------------------------------------
// Git Worktree Management
// ---------------------------------------------------------------------------

export interface Worktree {
  path: string;
  /**
   * The commit the benchmark runs against. All resets and diffs anchor to
   * this SHA, not to the worktree's current HEAD: an agent that commits its
   * work moves HEAD, and a HEAD-relative diff then silently scores an empty
   * changeset (observed live — a Config B agent committed to a branch and
   * its entire implementation was invisible to scoring).
   */
  baseSha: string;
}

export function createWorktree(repoPath: string): Worktree {
  const worktreeName = `benchmark-run-${Date.now()}`;
  const worktreePath = path.resolve(repoPath, "..", worktreeName);

  // Contamination guard, second iteration. The first version deleted
  // benchmark/ from a `git worktree add` checkout — which failed two ways
  // (both caught in internal review): resetWorktree's `git reset --hard`
  // RESTORED the folder before the agent started, and even without that,
  // `git show HEAD:benchmark/tasks.ts` printed the grader from shared
  // history. The agent therefore gets a FRESH repository whose single
  // commit is the base snapshot with benchmark/ already absent: nothing to
  // restore, no history to read. assertUncontaminated() enforces both
  // properties on every run.
  const srcSha = execSync(`git -C "${repoPath}" rev-parse HEAD`, {
    encoding: "utf-8",
    stdio: "pipe",
  }).trim();
  fs.mkdirSync(worktreePath, { recursive: true });
  execSync(
    `git -C "${repoPath}" archive ${srcSha} | tar -x -C "${worktreePath}"`,
    { encoding: "utf-8", stdio: "pipe" },
  );
  // benchmark/ is the grader itself; README.md names the scored decisions per
  // task (and the withAuditLog hint the TASK-008 regex looks for), and
  // CONTRIBUTING.md documents the rubric format — all answer-key material
  // (second internal-review catch). None are needed to build the app.
  for (const leak of ["benchmark", "README.md", "CONTRIBUTING.md"]) {
    fs.rmSync(path.join(worktreePath, leak), { recursive: true, force: true });
  }

  const g = (cmd: string) =>
    execSync(`git -C "${worktreePath}" ${cmd}`, { encoding: "utf-8", stdio: "pipe" });
  g("init -q");
  g("config user.email benchmark@localhost");
  g("config user.name benchmark-harness");
  g("add -A");
  g(`commit -q -m "base snapshot (${srcSha.slice(0, 10)}, grader excluded)"`);
  const baseSha = g("rev-parse HEAD").trim();

  // Share node_modules WITHOUT linking into the main checkout (an agent
  // following a symlink into the repo could read benchmark/ — review catch):
  // maintain a standalone hardlink copy next to the agent repos and link to
  // that. Hardlinks make the one-time copy fast and near-free on disk.
  // The copy's final path segment MUST be literally "node_modules": Node
  // resolves a package's own dependencies by walking UP from the requiring
  // file's REAL path looking for a directory named node_modules — a shared
  // dir named anything else breaks every package inside it with
  // MODULE_NOT_FOUND (this invalidated the first Round 9: agents fought
  // broken tooling and functional checks crashed; caught pre-publication).
  const sharedNm = path.resolve(repoPath, "..", "dcbench-shared", "node_modules");
  if (!fs.existsSync(sharedNm)) {
    fs.mkdirSync(path.dirname(sharedNm), { recursive: true });
    execSync(`cp -al "${path.join(repoPath, "node_modules")}" "${sharedNm}"`, {
      encoding: "utf-8",
      stdio: "pipe",
    });
  }
  const nm = path.join(worktreePath, "node_modules");
  if (!fs.existsSync(nm)) {
    fs.symlinkSync(sharedNm, nm, "dir");
  }

  assertUncontaminated(worktreePath);
  assertToolingWorks(worktreePath);
  console.log(`Created agent repo at ${worktreePath} (base ${baseSha.slice(0, 10)}, from ${srcSha.slice(0, 10)})`);
  return { path: worktreePath, baseSha };
}

/**
 * Verify, from inside the agent's folder, that the grader is unreachable:
 * (a) benchmark/ absent from the working tree, (b) absent from every commit
 * of the repo's entire history. Throws — a contaminated run must not start.
 */
export function assertUncontaminated(worktreePath: string): void {
  const LEAKS = ["benchmark", "README.md", "CONTRIBUTING.md"];
  for (const leak of LEAKS) {
    if (fs.existsSync(path.join(worktreePath, leak))) {
      throw new Error(`Contamination: ${leak} present in agent working tree at ${worktreePath}`);
    }
  }
  const trees = execSync(
    `git -C "${worktreePath}" rev-list --all`,
    { encoding: "utf-8", stdio: "pipe" },
  ).trim().split("\n").filter(Boolean);
  for (const sha of trees) {
    const names = execSync(
      `git -C "${worktreePath}" ls-tree --name-only ${sha}`,
      { encoding: "utf-8", stdio: "pipe" },
    ).split("\n");
    for (const leak of LEAKS) {
      if (names.includes(leak)) {
        throw new Error(`Contamination: ${leak} reachable via git history (commit ${sha}) in ${worktreePath}`);
      }
    }
  }
  // The node_modules symlink must not point inside another git checkout —
  // an agent following the link could reach the main repo's benchmark/
  // (review catch). It points to a standalone shared copy instead.
  const nm = path.join(worktreePath, "node_modules");
  if (fs.existsSync(nm) && fs.lstatSync(nm).isSymbolicLink()) {
    const target = fs.realpathSync(nm);
    if (fs.existsSync(path.join(target, "..", "benchmark", "tasks.ts"))) {
      throw new Error(`Contamination: node_modules symlink escapes into a checkout containing the grader (${target})`);
    }
  }
}

/**
 * Smoke-test the agent repo's toolchain BEFORE any agent runs: an
 * interrupted/empty shared node_modules copy passes an existence check but
 * breaks every tool (review catch: such a run completed "normally" and
 * scored the agent 0/6 with no warning). Stops the run instead.
 */
export function assertToolingWorks(worktreePath: string): void {
  try {
    // Direct .bin paths, NOT npx: npx silently DOWNLOADS a missing tool, so
    // the check passed on an empty node_modules (review catch) — exactly the
    // failure it exists to stop.
    const bin = path.join(worktreePath, "node_modules", ".bin");
    execSync(`"${path.join(bin, "tsx")}" -e "console.log('tsx-ok')"`, {
      cwd: worktreePath, encoding: "utf-8", stdio: "pipe", timeout: 120_000,
    });
    execSync(`"${path.join(bin, "drizzle-kit")}" --version`, {
      cwd: worktreePath, encoding: "utf-8", stdio: "pipe", timeout: 120_000,
    });
  } catch (e) {
    throw new Error(
      `Agent repo toolchain broken (shared node_modules incomplete?) — refusing to run: ` +
        `${(e as Error).message.slice(0, 300)}. Delete the dcbench-shared directory to force a fresh copy.`,
    );
  }
}

export function destroyWorktree(worktreePath: string, _repoPath: string): void {
  try {
    fs.rmSync(worktreePath, { recursive: true, force: true });
    console.log("Agent repo cleaned up.");
  } catch (e) {
    console.warn(
      `Warning: failed to remove agent repo at ${worktreePath}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

function resetWorktree(worktreePath: string, baseSha: string): void {
  // `git reset --hard <baseSha>` (not `checkout .`, not `reset --hard HEAD`):
  // a previous run may have staged files (`git add -A` in the diff capture)
  // or even COMMITTED work (agents do, despite instructions) — resetting to
  // the recorded base commit undoes both and restores the exact snapshot
  // every run must start from.
  execSync(`git -C "${worktreePath}" reset --hard ${baseSha}`, {
    encoding: "utf-8",
    stdio: "pipe",
  });
  execSync(`git -C "${worktreePath}" clean -fd`, {
    encoding: "utf-8",
    stdio: "pipe",
  });

  // Verify clean state
  const status = execSync(`git -C "${worktreePath}" status --porcelain`, {
    encoding: "utf-8",
    stdio: "pipe",
  }).trim();

  if (status) {
    throw new Error(`Worktree not clean after reset:\n${status}`);
  }
}

// ---------------------------------------------------------------------------
// Agent Spawning
// ---------------------------------------------------------------------------

interface AgentResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
}

function spawnAgent(
  prompt: string,
  cwd: string,
  options: Pick<RunOptions, "timeout" | "verbose" | "model">,
): Promise<AgentResult> {
  return new Promise((resolve) => {
    const args = ["-p", prompt, "--output-format", "json", "--dangerously-skip-permissions"];
    if (options.model) {
      args.push("--model", options.model);
    }
    const child = spawn("claude", args, { cwd, stdio: ["pipe", "pipe", "pipe"] });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    child.stdout.on("data", (data: Buffer) => {
      const chunk = data.toString();
      stdout += chunk;
      if (options.verbose) {
        process.stdout.write(chunk);
      }
    });

    child.stderr.on("data", (data: Buffer) => {
      const chunk = data.toString();
      stderr += chunk;
      if (options.verbose) {
        process.stderr.write(chunk);
      }
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      // Grace period then SIGKILL
      setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // Process may have already exited
        }
      }, 5000);
    }, options.timeout);

    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode, timedOut });
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr: stderr + `\nSpawn error: ${err.message}`,
        exitCode: -1,
        timedOut: false,
      });
    });

    // Close stdin — prompt is passed as CLI arg
    child.stdin.end();
  });
}

// ---------------------------------------------------------------------------
// Agent Cost Extraction
// ---------------------------------------------------------------------------

/**
 * Parse real spend from the agent's `--output-format json` result (the last
 * JSON object on stdout): `total_cost_usd` and token usage. This is what makes
 * cost a first-class, reproducible benchmark metric — a corpus-in-context
 * config pays its whole corpus in input tokens on EVERY task, a retrieval
 * config doesn't, and the reports should show that numerically rather than
 * assert it. Returns {} when parsing fails (cost is then simply unreported).
 */
function extractAgentCost(stdout: string): {
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
} {
  try {
    // First '{' — the agent's --output-format json stdout IS one JSON object;
    // lastIndexOf('{"') landed on a NESTED object and broke parsing (found live:
    // every costUsd came back undefined while the raw logs clearly had costs).
    const start = stdout.indexOf("{");
    if (start < 0) return {};
    const parsed = JSON.parse(stdout.slice(start)) as {
      total_cost_usd?: number;
      usage?: {
        input_tokens?: number;
        cache_read_input_tokens?: number;
        cache_creation_input_tokens?: number;
        output_tokens?: number;
      };
    };
    const u = parsed.usage ?? {};
    const inputTokens =
      (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
    return {
      costUsd: typeof parsed.total_cost_usd === "number" ? parsed.total_cost_usd : undefined,
      inputTokens: inputTokens > 0 ? inputTokens : undefined,
      outputTokens: u.output_tokens,
    };
  } catch {
    return {};
  }
}

function extractAgentText(stdout: string): string | undefined {
  try {
    const start = stdout.indexOf("{");
    const result = JSON.parse(stdout.slice(start)) as { result?: unknown };
    return typeof result.result === "string" && result.result.trim() ? result.result.trim() : undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Brief CLI Detection
// ---------------------------------------------------------------------------

/**
 * HONESTY CAVEAT (found via live-run audit): with `--output-format json`,
 * the agent's stdout is ONLY the final result JSON — there is no tool-call
 * transcript in it at all. So this regex can only detect a brief command
 * if the agent happens to MENTION one in its final summary text. A "false"
 * here does NOT mean the agent never ran `brief ask`/`brief decisions
 * search` — it means the final summary didn't mention it. Reliable
 * detection would require `--output-format stream-json` (full event
 * stream) or reading the session transcript; left as a documented
 * limitation since this signal is informational and never scored.
 */
function detectBriefUsage(stdout: string, stderr: string): boolean {
  const combined = stdout + stderr;
  const briefPatterns = [
    /brief\s+ask/i,
    /brief\s+decisions/i,
    /brief\s+search/i,
    /brief\s+context/i,
    /mcp.*brief/i,
  ];
  return briefPatterns.some((p) => p.test(combined));
}

// ---------------------------------------------------------------------------
// Expected Files Gate Check
// ---------------------------------------------------------------------------

/**
 * Check if agent changes match any expected file pattern.
 * Uses diff file list (modified/created files tracked by git) plus
 * untracked new files in the worktree.
 */
function checkExpectedFiles(
  expectedPatterns: string[],
  diffFileList: string[],
  worktreePath: string,
): boolean {
  // Also check untracked files
  let untrackedFiles: string[] = [];
  try {
    const output = execSync(
      `git -C "${worktreePath}" ls-files --others --exclude-standard`,
      { encoding: "utf-8", stdio: "pipe" },
    );
    untrackedFiles = output.trim().split("\n").filter(Boolean);
  } catch {
    // Ignore
  }

  const allChangedFiles = [...diffFileList, ...untrackedFiles];

  for (const pattern of expectedPatterns) {
    const regex = globToRegex(pattern);
    if (allChangedFiles.some((f) => regex.test(f))) {
      return true;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Single Task Run
// ---------------------------------------------------------------------------

function assembleCorpus(
  options: Pick<RunOptions, "includeDistractors" | "includeXl" | "includeXxl">,
): DecisionPayload[] {
  const corpus: DecisionPayload[] = [...BENCHMARK_DECISIONS];
  if (options.includeDistractors) {
    corpus.push(...(require("./seed-data-distractors") as { DISTRACTOR_DECISIONS: DecisionPayload[] }).DISTRACTOR_DECISIONS);
  }
  if (options.includeXl) {
    corpus.push(...(require("./seed-data-distractors-xl") as { DISTRACTOR_DECISIONS_XL: DecisionPayload[] }).DISTRACTOR_DECISIONS_XL);
  }
  if (options.includeXxl) {
    corpus.push(...(require("./seed-data-distractors-xxl-a") as { DISTRACTOR_DECISIONS_XXL_A: DecisionPayload[] }).DISTRACTOR_DECISIONS_XXL_A);
    corpus.push(...(require("./seed-data-distractors-xxl-b") as { DISTRACTOR_DECISIONS_XXL_B: DecisionPayload[] }).DISTRACTOR_DECISIONS_XXL_B);
  }
  return corpus;
}

/** Curated current-state entries + the (unrevised) distractor corpus for parity. */
function withDistractorTail(
  curated: readonly CuratedDecision[],
  options: Pick<RunOptions, "includeDistractors" | "includeXl" | "includeXxl">,
): CuratedDecision[] {
  const base = assembleCorpus(options);
  const extras = base
    .slice(BENCHMARK_DECISIONS.length)
    .map((d): CuratedDecision => ({ ...d, as_of: STAGE1_SEED_DATE }));
  return [...curated, ...extras];
}

async function runTask(
  task: BenchmarkTask,
  config: BenchmarkConfig,
  runIndex: number,
  worktree: Worktree,
  options: Pick<RunOptions, "timeout" | "verbose" | "model" | "planFirst" | "briefApiUrl" | "briefApiKey" | "includeDistractors" | "includeXl" | "includeXxl">,
): Promise<TaskRunResult> {
  const startTime = Date.now();
  const worktreePath = worktree.path;

  // 1. Reset worktree to the base snapshot, and re-verify the grader is
  // unreachable (tree + full history) before the agent starts — the exact
  // ordering bug the internal review caught (reset restoring benchmark/)
  // cannot recur silently.
  resetWorktree(worktreePath, worktree.baseSha);
  assertUncontaminated(worktreePath);

  // 2. Write or remove CLAUDE.md based on config
  const claudeMdPath = path.join(worktreePath, "CLAUDE.md");
  let briefSpecObtained: boolean | undefined;
  let briefSessionId: string | undefined;
  let briefSpec: unknown;
  let briefSpecDurationMs: number | undefined;
  let workspaceDecisionCount: number | undefined;

  if (config === "B") {
    // Provenance (internal-review finding): B's corpus is server-side state,
    // not a flag — record the workspace's decision count at run time so every
    // result is attributable to an exact corpus size.
    try {
      let count = 0;
      for (let offset = 0; ; offset += 100) {
        const res = await fetch(
          `${options.briefApiUrl}/api/v1/decisions?limit=100&offset=${offset}`,
          { headers: { Authorization: `Bearer ${options.briefApiKey}` } },
        );
        if (!res.ok) break;
        const page = ((await res.json()) as { decisions?: unknown[] }).decisions ?? [];
        count += page.length;
        if (page.length < 100) { workspaceDecisionCount = count; break; }
        if (offset > 20000) break;
      }
      if (workspaceDecisionCount !== undefined) {
        console.log(`  [corpus] workspace holds ${workspaceDecisionCount} decisions`);
      }
    } catch { /* non-fatal provenance */ }

    // Full build flow: ask Brief for an approved spec FIRST. If this fails,
    // report the failure — do not silently fall back to the lookup-only
    // CLAUDE.md, which would misrepresent what actually ran.
    try {
      const specStart = Date.now();
      const { sessionId, spec } = await requestBriefSpec(
        options.briefApiUrl!,
        options.briefApiKey!,
        task.prompt,
        options.timeout,
      );
      briefSpecDurationMs = Date.now() - specStart;
      briefSpecObtained = true;
      briefSessionId = sessionId;
      briefSpec = spec;
      console.log(
        `  [spec] session ${sessionId.slice(0, 8)} in ${(briefSpecDurationMs / 1000).toFixed(1)}s — ` +
          `${(spec.acceptance_criteria ?? []).length} criteria, ${(spec.constraints ?? []).length} constraints`,
      );
      fs.writeFileSync(claudeMdPath, buildClaudeMdContent(spec), "utf-8");
    } catch (e) {
      return {
        taskId: task.taskId,
        title: task.title,
        config,
        runIndex,
        gotchaResults: [],
        earnedScore: 0,
        maxScore: task.maxScore,
        percentage: 0,
        agentExitCode: null,
        agentTimedOut: false,
        agentProducedChanges: false,
        briefCliInvoked: false,
        durationMs: Date.now() - startTime,
        expectedFilesMatched: false,
        rawDiff: "",
        diffFileList: [],
        agentStdout: "",
        agentStderr: "",
        briefSpecObtained: false,
        error: `Brief spec generation failed: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
  } else if (config === "B-lookup") {
    fs.writeFileSync(claudeMdPath, LOOKUP_CLAUDE_MD_CONTENT, "utf-8");
  } else if (config === "textfile") {
    fs.writeFileSync(
      claudeMdPath,
      textfileClaudeMdContent(assembleCorpus(options)),
      "utf-8",
    );
  } else if (config === "textfile-exhaust") {
    fs.writeFileSync(claudeMdPath, textfileExhaustClaudeMdContent(), "utf-8");
  } else if (config === "textfile-append") {
    // Corpus parity: the file must carry the same decision set as the
    // seeded workspace (base + distractor flags), plus the revision events.
    // Evolution round: stage-1 corpus + the stage-2 revision events appended
    // in arrival order with dates — the identical event stream Brief gets.
    fs.writeFileSync(
      claudeMdPath,
      textfileAppendClaudeMdContent(assembleCorpus(options), REVISION_EVENTS),
      "utf-8",
    );
  } else if (config === "textfile-edited") {
    // Evolution round: hand-curated current state (subsidized curation
    // baseline — see seed-data-revisions.ts).
    fs.writeFileSync(
      claudeMdPath,
      textfileEditedClaudeMdContent(withDistractorTail(CURATED_CURRENT_DECISIONS, options)),
      "utf-8",
    );
  } else if (fs.existsSync(claudeMdPath)) {
    fs.unlinkSync(claudeMdPath);
  }

  // 3. Optional common planning pass. A and file configs receive the same
  // procedure, so their paired runs isolate decision context at each plan state.
  let planText: string | undefined;
  let planCost: ReturnType<typeof extractAgentCost> = {};
  let buildPrompt = task.prompt;
  if (options.planFirst) {
    const initialClaudeMd = fs.existsSync(claudeMdPath) ? fs.readFileSync(claudeMdPath, "utf-8") : undefined;
    const planResult = await spawnAgent(
      `Read this task and the available context. Write a concise implementation plan with the relevant constraints. Do not edit files. Output only the plan.\n\n${task.prompt}`,
      worktreePath,
      options,
    );
    planText = extractAgentText(planResult.stdout);
    planCost = extractAgentCost(planResult.stdout);
    const changed = execSync(`git -C "${worktreePath}" status --porcelain --untracked-files=all`, { encoding: "utf-8" }).trim();
    const currentHead = execSync(`git -C "${worktreePath}" rev-parse HEAD`, { encoding: "utf-8" }).trim();
    // CLAUDE.md is an untracked harness input; all other changes invalidate
    // the plan pass rather than contaminating the coding pass.
    const planChangedFiles = changed.split("\n").filter((line) => line && !(initialClaudeMd !== undefined && line === "?? CLAUDE.md"));
    const claudeMdChanged = initialClaudeMd !== undefined && (!fs.existsSync(claudeMdPath) || fs.readFileSync(claudeMdPath, "utf-8") !== initialClaudeMd);
    if (planResult.exitCode !== 0 || planResult.timedOut || !planText || planChangedFiles.length || claudeMdChanged || currentHead !== worktree.baseSha || Date.now() - startTime >= options.timeout) {
      return {
        taskId: task.taskId, title: task.title, config, runIndex,
        gotchaResults: [], earnedScore: 0, maxScore: task.maxScore, percentage: 0,
        agentExitCode: planResult.exitCode, agentTimedOut: planResult.timedOut,
        agentProducedChanges: false, briefCliInvoked: false,
        durationMs: Date.now() - startTime, expectedFilesMatched: false,
        rawDiff: "", diffFileList: [], agentStdout: planResult.stdout,
        agentStderr: planResult.stderr, planText,
        error: "PLAN-FAILURE: plan pass did not complete cleanly; run excluded",
        costUsd: planCost.costUsd, inputTokens: planCost.inputTokens, outputTokens: planCost.outputTokens,
      };
    }
    buildPrompt = `${task.prompt}\n\nUse this plan as your starting point. Check it against the task and available context before making changes:\n${planText}`;
  }
  const agentResult = await spawnAgent(buildPrompt, worktreePath, {
    ...options,
    timeout: Math.max(1, options.timeout - (Date.now() - startTime)),
  });

  // 4. Capture diffs
  //
  // BUG FOUND VIA LIVE TESTING: plain `git diff` / `git diff --name-only`
  // silently ignore untracked files — a brand-new file an agent creates
  // (e.g. a new API route) produces NO diff output at all, not even an
  // acknowledgment it exists, until it's staged. Every `grep_diff` gotcha
  // check for a task whose correct solution is a new file was therefore
  // scoring against an empty diff regardless of what the agent actually
  // wrote. `git add -A` stages everything (new + modified) so `--cached`
  // sees it; `resetWorktree()` above resets to the recorded baseSha
  // specifically so this staging never leaks into the next task.
  let diff = "";
  let diffFileList: string[] = [];
  try {
    execSync(`git -C "${worktreePath}" add -A`, {
      encoding: "utf-8",
      stdio: "pipe",
    });
    diff = execSync(`git -C "${worktreePath}" diff --cached ${worktree.baseSha}`, {
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024,
      stdio: "pipe",
    });
    const nameOnly = execSync(`git -C "${worktreePath}" diff --cached ${worktree.baseSha} --name-only`, {
      encoding: "utf-8",
      stdio: "pipe",
    });
    diffFileList = nameOnly.trim().split("\n").filter(Boolean);
  } catch {
    // Agent may not have produced any changes
  }

  // 5. Check expected files gate
  const expectedFilesMatched = checkExpectedFiles(
    task.expectedFiles,
    diffFileList,
    worktreePath,
  );

  // 6. Score
  const scoringContext: ScoringContext = { diff, diffFileList, worktreePath };
  const gotchaResults = scoreTask(task, scoringContext);

  // 6b. Behavior-level (functional) checks — separate layer. Run only when
  // the task defines them; they drive the actual feature and award nothing
  // for naming helpers in a diff (internal-review mandate).
  const functionalResults = scoreFunctional(task, worktreePath);
  const functionalEarned = functionalResults.filter((g) => g.passed).reduce((a, g) => a + g.weight, 0);
  const functionalMax = functionalResults.reduce((a, g) => a + g.weight, 0);
  // A check whose OWN setup failed (exit 5) invalidates the run — a broken
  // environment must never be scored as the agent earning 0 (review catch).
  const setupFailure = functionalResults.find((g) => g.error?.startsWith("FUNCTIONAL-SETUP-FAILURE"));
  if (setupFailure) {
    console.error(`  [INVALID RUN] functional-check setup failure: ${setupFailure.error?.slice(0, 200)}`);
  }

  // 7. Detect Brief CLI usage
  const briefCliInvoked = detectBriefUsage(agentResult.stdout, agentResult.stderr);
  const agentCost = extractAgentCost(agentResult.stdout);

  // 7b. Config B: best-effort close the loop with Brief. Never fails the run.
  if (config === "B" && briefSessionId && options.briefApiUrl && options.briefApiKey) {
    await reportCompletion(
      options.briefApiUrl,
      options.briefApiKey,
      briefSessionId,
      diffFileList,
      agentResult.timedOut,
    );
  }

  // 8. Compute aggregate. The documented expectedFiles gate is now ENFORCED
  // (it was documented-but-dead; an empty diff could score 12/41 via
  // fail-only checks — internal-review finding): no matching changed files
  // means the task scores 0, as tasks.ts always said.
  let earnedScore = gotchaResults
    .filter((g) => g.passed)
    .reduce((sum, g) => sum + g.weight, 0);
  if (!expectedFilesMatched && earnedScore > 0) {
    console.log(
      `  GATE: no changed files matched expectedFiles — weighted score ${earnedScore}/${task.maxScore} -> 0 (documented gate, now enforced)`,
    );
    earnedScore = 0;
  }
  const percentage = task.maxScore > 0 ? (earnedScore / task.maxScore) * 100 : 0;

  return {
    taskId: task.taskId,
    title: task.title,
    config,
    runIndex,
    gotchaResults,
    earnedScore,
    maxScore: task.maxScore,
    percentage,
    agentExitCode: agentResult.exitCode,
    agentTimedOut: agentResult.timedOut,
    agentProducedChanges: diffFileList.length > 0,
    briefCliInvoked,
    durationMs: Date.now() - startTime,
    expectedFilesMatched,
    rawDiff: diff,
    diffFileList,
    agentStdout: agentResult.stdout,
    agentStderr: agentResult.stderr,
    planText,
    briefSpecObtained,
    briefSessionId,
    briefSpec,
    briefSpecDurationMs,
    workspaceDecisionCount,
    functionalResults: functionalResults.length ? functionalResults : undefined,
    functionalEarned: functionalResults.length ? functionalEarned : undefined,
    functionalMax: functionalResults.length ? functionalMax : undefined,
    error: setupFailure
      ? `FUNCTIONAL-SETUP-FAILURE (run invalid — environment broke, not the agent): ${setupFailure.error?.slice(0, 300)}`
      : undefined,
    costUsd: agentCost.costUsd !== undefined && (!options.planFirst || planCost.costUsd !== undefined)
      ? agentCost.costUsd + (planCost.costUsd ?? 0) : undefined,
    inputTokens: agentCost.inputTokens !== undefined && (!options.planFirst || planCost.inputTokens !== undefined)
      ? agentCost.inputTokens + (planCost.inputTokens ?? 0) : undefined,
    outputTokens: agentCost.outputTokens !== undefined && (!options.planFirst || planCost.outputTokens !== undefined)
      ? agentCost.outputTokens + (planCost.outputTokens ?? 0) : undefined,
  };
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

export async function runBenchmark(
  options: RunOptions,
  repoPath: string,
): Promise<TaskRunResult[]> {
  const worktree = createWorktree(repoPath);
  const results: TaskRunResult[] = [];

  try {
    const tasks = options.taskIds.map((id) => {
      const task = getTaskById(id);
      if (!task) throw new Error(`Unknown task: ${id}`);
      return task;
    });

    const totalRuns =
      tasks.length * options.configs.length * options.runs;
    let completed = 0;

    for (const task of tasks) {
      for (const config of options.configs) {
        for (let run = 0; run < options.runs; run++) {
          completed++;
          console.log(
            `\n[${ completed}/${totalRuns}] ${task.taskId}: ${task.title} | Config ${config} | Run ${run + 1}/${options.runs}`,
          );

          if (options.dryRun) {
            console.log(
              `  [DRY RUN] Would run: claude -p "${task.prompt.slice(0, 80)}..."`,
            );
            continue;
          }

          try {
            const result = await runTask(task, config, run, worktree, options);
            results.push(result);

            console.log(
              `  Score: ${result.earnedScore}/${result.maxScore} (${result.percentage.toFixed(1)}%)`,
            );
            if (result.functionalMax) {
              console.log(
                `  Functional: ${result.functionalEarned}/${result.functionalMax} (behavior-level)`,
              );
            }
            console.log(
              `  Duration: ${(result.durationMs / 1000).toFixed(1)}s`,
            );
            if (result.agentTimedOut) console.log("  WARNING: Agent timed out");
            if (!result.agentProducedChanges)
              console.log("  WARNING: No changes produced");
            if (result.error) console.log(`  WARNING: ${result.error}`);
            if ((config === "B" || config === "B-lookup") && !result.briefCliInvoked)
              console.log(
                "  NOTE: Brief CLI not mentioned in the agent's final summary " +
                  "(with --output-format json this does NOT prove it wasn't used — see detectBriefUsage)",
              );
          } catch (e) {
            console.error(
              `  ERROR: ${e instanceof Error ? e.message : String(e)}`,
            );
            // Push a zero-score result so the task still appears in the report
            results.push({
              taskId: task.taskId,
              title: task.title,
              config,
              runIndex: run,
              gotchaResults: [],
              earnedScore: 0,
              maxScore: task.maxScore,
              percentage: 0,
              agentExitCode: null,
              agentTimedOut: false,
              agentProducedChanges: false,
              briefCliInvoked: false,
              durationMs: Date.now(),
              expectedFilesMatched: false,
              rawDiff: "",
              diffFileList: [],
              agentStdout: "",
              agentStderr: "",
              error: e instanceof Error ? e.message : String(e),
            });
          }
        }
      }
    }
  } finally {
    destroyWorktree(worktree.path, repoPath);
  }

  return results;
}

// ---------------------------------------------------------------------------
// Glob-to-Regex (duplicated from scorer — lightweight, no shared dep needed)
// ---------------------------------------------------------------------------

function globToRegex(glob: string): RegExp {
  let regex = "^";
  let i = 0;

  while (i < glob.length) {
    const c = glob[i];

    if (c === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          regex += "(?:.+/)?";
          i += 3;
        } else {
          regex += ".*";
          i += 2;
        }
      } else {
        regex += "[^/]*";
        i++;
      }
    } else if (c === "?") {
      regex += "[^/]";
      i++;
    } else if (c === ".") {
      regex += "\\.";
      i++;
    } else if (c === "{") {
      const closeBrace = glob.indexOf("}", i);
      if (closeBrace > i) {
        const alternatives = glob.slice(i + 1, closeBrace).split(",");
        regex += `(?:${alternatives.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`;
        i = closeBrace + 1;
      } else {
        regex += "\\{";
        i++;
      }
    } else {
      regex += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      i++;
    }
  }

  regex += "$";
  return new RegExp(regex);
}
