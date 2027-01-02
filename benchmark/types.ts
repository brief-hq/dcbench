/**
 * Benchmark Harness — Shared Types
 *
 * Result types consumed by scorer, runner, reporter, and CLI entry point.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * "B"        — HTTP spec flow (the paper's Config C pathway): Brief generates
 *              + confirms a spec, the agent builds against it and may still
 *              consult `brief ask` / `brief decisions search` mid-build.
 * "B-lookup" — retrieval only: the agent is just told it *may* call
 *              `brief decisions search` / `brief ask`. This is NOT the paper's
 *              result — kept as an explicitly separate, clearly labelled mode
 *              so it can't be mistaken for Config B again.
 * "textfile" — comparison baseline: every seeded decision is dumped verbatim
 *              into CLAUDE.md as plain text. No Brief at all. Exists to answer
 *              "is Brief better than a plain text file of the same decisions,
 *              and at what corpus size?" — keep its decision set in lockstep
 *              with what's actually seeded in the Brief workspace.
 *
 * Evolution round (Round EVO) variants — both carry the stage-1 corpus PLUS
 * the stage-2 revision event stream (seed-data-revisions.ts), the identical
 * stream `seed.ts --stage 2` replays into Brief:
 *
 * "textfile-append" — append-only log: each revision appended with its date;
 *              the superseded text remains above it unmarked. Contradictions
 *              accumulate; dates are accurate wherever dates exist.
 * "textfile-edited" — edited-in-place: current state only, maintained by a
 *              perfect, free, instantaneous human curator. This is the
 *              SUBSIDIZED CURATION upper bound for a file, not the typical
 *              case — reports must label its numbers as such.
 */
export type BenchmarkConfig =
  | "A"
  | "B"
  | "B-lookup"
  | "textfile"
  | "textfile-append"
  | "textfile-edited"
  | "textfile-exhaust";

export interface RunOptions {
  configs: BenchmarkConfig[];
  taskIds: string[];
  runs: number;
  dryRun: boolean;
  timeout: number; // milliseconds
  verbose: boolean;
  /** claude CLI model override, e.g. "claude-sonnet-4-5-20250929". Empty = CLI default. */
  model: string;
  /** Separate agent-authored planning pass before coding (A, B-lookup, and file configs). */
  planFirst: boolean;
  /** Include the synthetic distractor corpus (seed-data-distractors.ts) in textfile mode's dump. */
  includeDistractors: boolean;
  /** Additionally include the 360-decision XL corpus (corpus-scale sweeps). */
  includeXl: boolean;
  /** Additionally include the two 500-decision XXL corpora (~1,500-decision rung). */
  includeXxl: boolean;
  /** Required for "B" (not "B-lookup"): BRIEF_API_URL / BRIEF_API_KEY. */
  briefApiUrl?: string;
  briefApiKey?: string;
}

// ---------------------------------------------------------------------------
// Scoring Results
// ---------------------------------------------------------------------------

export interface GotchaResult {
  gotchaId: string;
  decisionId: string;
  description: string;
  weight: 1 | 2 | 3;
  passed: boolean;
  passCheckMatched: boolean;
  failCheckMatched: boolean;
  error?: string;
}

export interface TaskRunResult {
  taskId: string;
  title: string;
  config: BenchmarkConfig;
  runIndex: number;
  gotchaResults: GotchaResult[];
  earnedScore: number;
  maxScore: number;
  percentage: number;
  agentExitCode: number | null;
  agentTimedOut: boolean;
  agentProducedChanges: boolean;
  briefCliInvoked: boolean;
  durationMs: number;
  expectedFilesMatched: boolean;
  rawDiff: string;
  diffFileList: string[];
  agentStdout: string;
  agentStderr: string;
  /** Agent-authored plan, when planFirst is enabled. */
  planText?: string;
  error?: string;
  /** Config "B" only: did Brief's spec-generation step succeed before the agent ran? */
  briefSpecObtained?: boolean;
  briefSessionId?: string;
  /** Config "B" only: the spec exactly as Brief returned it (audit trail). */
  briefSpec?: unknown;
  /** Config "B" only: wall-clock ms spent in submit -> poll -> confirm. */
  briefSpecDurationMs?: number;
  /** Config B provenance: workspace decision count at run time (corpus is server-side state). */
  workspaceDecisionCount?: number;
  /** Behavior-level (functional) check results — separate layer, see tasks.ts. */
  functionalResults?: GotchaResult[];
  functionalEarned?: number;
  functionalMax?: number;
  /** Parsed from the agent's result JSON: real API spend for this run (USD). */
  costUsd?: number;
  /** Parsed from the agent's result JSON: total input-side tokens (incl. cache reads/creation). */
  inputTokens?: number;
  outputTokens?: number;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface ConfigSummary {
  config: BenchmarkConfig;
  totalEarned: number;
  totalMax: number;
  percentage: number;
  tasksRun: number;
  tasksPassed: number;
  /** Runs cut at the time limit — their scores are lower bounds, surfaced in the summary table. */
  timedOutCount?: number;
  /** Runs invalidated by environment/setup failure — excluded from every aggregate. */
  invalidCount?: number;
  avgDurationMs: number;
  briefCliUsageCount: number;
  gotchaPassRate: number;
  /** Real measured spend: average/total of parsed per-run costUsd (undefined if none parsed). */
  avgCostUsd?: number;
  totalCostUsd?: number;
  avgInputTokens?: number;
  /** Behavior-level layer totals (undefined when no functional checks ran). */
  functionalEarned?: number;
  functionalMax?: number;
}

export interface BenchmarkSummary {
  configA?: ConfigSummary;
  configB?: ConfigSummary;
  /** Retrieval-only mode. Reported separately so it's never confused with configB. */
  configBLookup?: ConfigSummary;
  configTextfile?: ConfigSummary;
  configTextfileExhaust?: ConfigSummary;
  /** Evolution round: append-only decision log (revisions appended, dated). */
  configTextfileAppend?: ConfigSummary;
  /** Evolution round: hand-curated current state — subsidized curation baseline. */
  configTextfileEdited?: ConfigSummary;
  /** Config B (full build) lift over Config A. Undefined unless both ran. */
  liftPercentage?: number;
}

export interface BenchmarkReport {
  timestamp: string;
  options: RunOptions;
  results: TaskRunResult[];
  summary: BenchmarkSummary;
}
