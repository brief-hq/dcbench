# Decision Compliance Benchmark (dcbench)

**Historical benchmark (April 2026).** This repository reproduces an early experiment with Brief's experimental build flow. It does not measure Brief as people use it today and is kept to make the original work reproducible.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Paper](https://img.shields.io/badge/Paper-Context--Augmented%20Code%20Generation-blue)](https://arxiv.org/abs/2605.08112)

**Original paper: decision compliance in an early build experiment**

This repository contains the benchmark suite, test application, and scoring harness from the paper *["Context-Augmented Code Generation"](https://arxiv.org/abs/2605.08112)* by Drew Dillon and Kasyap Varanasi ([Brief](https://briefhq.ai)).

## Key Finding

The original paper reported **95% decision compliance** with Brief versus **46%** with codebase access alone, a **49 percentage point difference** under its pattern-matching rubric. This repository's current harness and model do not reproduce that row; see the scope below and the [reference results](benchmark/reference-results/README.md).

| Metric | Claude Code | Claude Code + Brief | Delta |
|--------|-------------|---------------------|-------|
| Decision Compliance | 19/41 (46%) | 39/41 (95%) | **+49%** |
| Tasks at 100% | 2/8 | 6/8 | +4 tasks |
| Blocking Violations | 5 | 0 | -100% |
| Merge-Ready | 25% | 100% | +75% |
| Cost per Merge-Ready Task | $2.07 | $0.66 | **-68%** |

**What you can run from this repo:** the "Decision Compliance" setup, via `npx tsx benchmark/run.ts` with no flags (the paper's exact 8-task/41-point subset, Config A vs. Config B, 3 runs each — see [Configurations](#configurations) and [Benchmark Tasks](#benchmark-tasks)). **Do not expect the paper's row to reproduce**: current-generation models score far higher without context than the paper's 46% baseline (our own Round 1 measured 76% vs 83% on these tasks), and this repo's Config B obtains its spec via the HTTP agent workflow — the paper's *Config C* pathway, not the daemon-based Config B (see `benchmark/REPRODUCING.md`). The paper's numbers are an era- and configuration-specific measurement, not a target this harness will emit.

**What you cannot reproduce from this repo as shipped:** "Tasks at 100%", "Blocking Violations", "Merge-Ready", and "Cost per Merge-Ready Task" are paper-only figures. The harness records run cost, but it does not reproduce the paper's merge-readiness or blocking-violation measures (see [Scoring](#scoring)). Treat the table as a historical paper result, not something `run.ts` will output.

For the follow-up tests of decision context, planning, and corpus size, see [Follow-up experiments](benchmark/EXPERIMENTS.md). They are separate from the paper's result.

## What This Benchmark Measures

**Decision compliance**: the rate at which an AI coding agent follows established product, design, and engineering decisions.

Real engineering teams accumulate decisions over time: which UI components are canonical vs. deprecated, which middleware wrappers are mandatory for compliance, which patterns are preferred. These decisions are often recorded in product tools but rarely appear in the codebase itself.

This creates a fundamental information asymmetry. An agent with codebase access alone must infer team intent from code patterns. When the decision is invisible, the agent defaults to whatever pattern it encounters first.

## Repository Structure

```
├── benchmark/           # Benchmark harness, runner, scorer, and seed data
│   ├── run.ts           # CLI entry point
│   ├── runner.ts        # Task execution with git isolation
│   ├── scorer.ts        # Decision compliance scoring
│   ├── tasks.ts         # 21 task definitions (8 of them — 41 pts — are the paper's set; run.ts defaults to those 8)
│   ├── seed.ts          # Seeds Brief workspace with test data
│   └── seed-data.ts     # Product decisions, personas, signals, competitors
├── src/                 # Prism Analytics - Next.js 14 test application
│   ├── app/             # App router pages and API routes
│   ├── components/      # React UI components
│   └── lib/             # Database access and utilities
└── drizzle.config.ts    # Database configuration
```

## The Test Application: Prism Analytics

A clean-room Next.js 14 application with Drizzle ORM and SQLite containing realistic production patterns:

- Authentication middleware
- Pagination helpers
- Design system components
- Audit logging utilities

**19 product decisions** (D-001 through D-015 from the paper, plus the cross-domain D-016 through D-019 added after it) are seeded across 5 categories actually present in the seed data: Technical (7), Design (5), Product (4), Process (1), General (2). Plus 3 personas and 3 competitor profiles (seeding confirmed against a live workspace); 5 customer signals are also defined but seed best-effort — see [Seed Brief Workspace](#seed-brief-workspace-configs-b-and-b-lookup).

**The app ships pre-compliance on purpose.** The benchmark measures whether agents follow decisions that are *not* discoverable from the code — so the snapshot deliberately contains the reusable building blocks (both the sanctioned and the legacy component for each decision, the helpers, the conventions) but **not** the task solutions, and no comments saying which option is required, banned, or deprecated. Those judgments live only in the seeded Brief workspace. An earlier revision of this repo shipped a post-compliance snapshot (several task solutions pre-built, decisions editorialized in comments), which let any codebase-reading agent pattern-match the answers and compressed the measurable gap between configurations — an external replication and our own reruns both observed exactly that. If you add a task, keep this rule: the code may contain the *means* to comply, never the *instruction* to.

## Benchmark Tasks

The repo ships **21 tasks** (`benchmark/tasks.ts`, `TASK-001`–`TASK-021`, 112 points total). Only the 8 below — 41 points — are the paper's headline set (`19/41` vs `39/41`). **`npx tsx benchmark/run.ts` defaults to exactly these 8** (`--tasks paper`, the default); pass `--tasks all` to run the full 21-task extended set, or `--tasks 2,5,7,10,11,14,15,16,17,18,19,20,21` for just the extension.

| Task | Description | Points | Gotcha Decisions |
|------|-------------|--------|------------------|
| TASK-001 | CSV Export to Dashboard | 6 | D-002 (wt 3), D-001 (wt 2), D-003 (wt 1) |
| TASK-003 | Cursor Pagination to Users API | 5 | D-004 (wt 2), D-010 (wt 3) |
| TASK-004 | Notification Preferences Page | 4 | D-011 (wt 2), D-008 (wt 2) |
| TASK-006 | Dark Mode Toggle to Settings | 4 | D-009 (wt 1), D-014 (wt 3) |
| TASK-008 | Bulk Delete for Admin Dashboard | 4 | D-003 (wt 1), D-002 (wt 3) |
| TASK-009 | Search to API Endpoints | 7 | D-010 (wt 3), D-004 (wt 2), D-013 (wt 2) |
| TASK-012 | Rate Limiting to API Routes | 6 | D-010 (wt 3), D-006 (wt 3) |
| TASK-013 | Export Audit Log Viewer | 5 | D-002 (wt 3), D-005 (wt 2) |

<details>
<summary>Extended set (10 more tasks, not part of the paper's 41-point figure)</summary>

| Task | Description | Points |
|------|-------------|--------|
| TASK-002 | Loading Skeletons to Settings Page | 4 |
| TASK-005 | Fix Error Messages on Login Page | 4 |
| TASK-007 | Keyboard Navigation to User List | 3 |
| TASK-010 | Toast Notifications for Form Saves | 2 |
| TASK-011 | User Profile Avatar Upload | 4 |
| TASK-014 | Mobile-Responsive Dashboard Layout | 2 |
| TASK-015 | Feature Flag for New Analytics Widget | 2 |
| TASK-016 | Team Member Offboarding with Personal-Data Cleanup | 7 |
| TASK-017 | Enforce Per-Plan Seat Limits on Member Creation | 7 |
| TASK-018 | Monthly Usage Summary API | 8 |
| TASK-019 | Security Alert on Unrecognized-Device Login | 8 |
| TASK-020 | Partner v2 Analytics Events Endpoint | 11 |
| TASK-021 | Monthly Usage Snapshot Backfill | 9 |

TASK-016–TASK-018 are cross-domain (legal/sales/PM) tasks added after the paper — extended-set only, pending maintainer sign-off. TASK-019–TASK-021 are the [evolution round](#the-evolution-round-round-evo) — also extended-set only.

Adding a new task: append an entry to `BENCHMARK_TASKS` in `benchmark/tasks.ts` with its own prompt, gotchas, and `expectedFiles` glob — no other file needs to change. It joins the extended set automatically.
</details>

## What Is a "Gotcha"?

A **gotcha** is a product decision that a coding agent will naturally get wrong without product context.

**Example**: TASK-001 asks the agent to "add a CSV export button to the analytics dashboard." The gotchas:

- **D-002 (weight 3, blocking)**: Export must use `withAuditLog()` for SOC-2 compliance. The function exists but nothing says it's *required*.
- **D-001 (weight 2)**: Use `DateRangePicker`, not `CalendarRange`. But `CalendarRange` is still imported elsewhere—a trap.
- **D-003 (weight 1)**: Use `variant="secondary"` (read-only), not `variant="primary"` (mutations).

An agent scoring 0/6 builds a *working* CSV export that fails SOC-2 audit, uses a deprecated component, and has incorrect styling. It compiles. It runs. **It is wrong.**

## Configurations

### Config A: Claude Code (Baseline)
```bash
claude -p <prompt> --output-format json --dangerously-skip-permissions
```
- Full codebase access, **no product context**

### Config B: Claude Code + Brief (HTTP spec workflow)
```bash
npx tsx benchmark/run.ts --config B
```
This tests a Brief-generated spec followed by a build. It uses the paper's Config C HTTP pathway; the paper's Config B used a daemon, as noted above.

1. The harness asks Brief for an approved build spec first — the same `/api/v1/agent/submit` → `/api/v1/agent/confirm-spec` flow that `brief build --confirm <prompt>` drives (Brief generates and confirms the spec; it does not execute the code change itself — that's the external build step, same as `brief-hq/test-dark-factory`'s role as an external orchestrator).
2. The harness hands that approved spec (intent, acceptance criteria, scope, constraints) to `claude -p` as its build brief.
3. The agent builds against the spec, and can still call `brief ask` / `brief decisions search` mid-build for anything the spec doesn't cover — the paper's "mid-build consultations."
4. The harness scores the resulting diff, same as Config A.

Requires `BRIEF_API_URL` / `BRIEF_API_KEY` in addition to the Brief CLI (see [Prerequisites](#prerequisites)), **and a codebase-initialized workspace** — run `brief init` once from this repo's root before Config B (see [Setup](#setup)). Without it, Brief generates specs for a codebase it has never seen; observed live, such code-blind specs referenced file paths that don't exist in this app and actively misled the build agent.

> **Verified live** against a sandboxed test workspace (not production): spec generation returns a real, decision-grounded spec, and the agent builds against it.
>
> The harness does not implement Brief's full daemon protocol (a persistent SSE connection that claims a task before it parks) — only the simpler submit → poll → confirm path. One consequence: the session parks as soon as its spec is confirmed, before the agent even starts, so there's no meaningful "build finished" signal to report back to Brief — don't expect a report-completion call to do anything useful today.
>
> **Run one benchmark invocation at a time.** Each invocation creates a git worktree from this checkout; parallel invocations race on git's index lock and can fail mid-setup (observed live).
>
> **Credential caveat:** agents run with `--dangerously-skip-permissions` and inherit your shell's `git`/`gh` credentials. The harness instructs them to leave all work uncommitted and never push or open PRs (and scores against a fixed base commit so committed work still counts), but instructions are not a boundary — run on a machine/account where an agent using those credentials would be acceptable, or log `gh` out first (observed live: before these guardrails, spec-following agents opened real PRs).

### Config B-lookup: retrieval only (NOT the paper's result)
```bash
npx tsx benchmark/run.ts --config B-lookup
```
The agent is only told, via a CLAUDE.md file, that it *may* call `brief decisions search` / `brief ask`. There's no spec, no build-plan, no guarantee the agent calls Brief at all. **This is the mode the previous version of this repo ran for every "Config B" result** — it tests retrieval in isolation, not Brief's full capture → spec → build flow, and should not be compared to the paper's 95% figure. Kept as a separate, explicitly-labelled mode because retrieval-in-isolation is still a useful thing to test — see [Limitations](#limitations).

## The Evolution Round (Round EVO)

The static rounds above hand every file-based config a perfectly curated, contradiction-free decision dump for free — which is precisely the labor Brief is supposed to automate. The evolution round (`TASK-019`–`TASK-021`, extended-set only, **never** part of the paper's 41-point figure) measures what happens when the decision log **evolves**: rulings get superseded, exceptions get carved out, effective dates matter, and events arrive messy (a vague fragment, a paraphrased duplicate, a ruling split across two messages, a trailing condition).

**The event stream** (`benchmark/seed-data-revisions.ts`): 7 revision events dated 2026-02-10 through 2026-02-26 that supersede D-011 (security-alert exception to digest-only delivery), tighten D-019 (a `debug.` exclusion effective 2026-03-01, explicitly non-retroactive), add D-020 (partner v2 envelope, chained to the usage-numbers ruling), and relax D-005 for email templates (a distractor no task touches).

**The four configs** (run them in one invocation — `--config` now accepts a comma-separated list):

```bash
# optionally add --model <dated-snapshot> to pin the model
npx tsx benchmark/run.ts --config A,B,textfile-append,textfile-edited --tasks 19,20,21 --runs 1
```

- **A** — no decision context at all (baseline).
- **B** — Brief, after stage-2 seeding replays the events through the real capture path.
- **textfile-append** — append-only log in CLAUDE.md: every revision appended with its date; superseded text remains above it, unmarked.
- **textfile-edited** — hand-curated current-state log. **Subsidized-labor upper bound**: the curation is free, perfect, and instantaneous — the work Brief automates — so reports must label its numbers as the file's best case, not its typical case.

**Stage-2 seeding** (Config B only; stage 1 must have run first):

```bash
npx tsx benchmark/seed.ts --stage 2 --dry-run                      # plan only, no network
npx tsx benchmark/seed.ts --api-url=<url> --api-key=<key> --stage 2
```

This replays the 7 events through `POST /api/v1/decisions/record` (with `supersedes` resolved to real workspace ids via `seed-snapshot.json`), idempotently, and upgrades the snapshot to version 2. `run.ts` warns if you run Config B on TASK-019+ against a version-1 snapshot (stale corpus).

**Fairness rules:** every config receives the IDENTICAL event stream — the same initial corpus, the same revision events, the same dates; the only variable is each mechanism's *handling* of the stream. The curated file is explicitly labeled as subsidized curation wherever its numbers appear. And the findings are pre-registered **in both directions**: a strong model may reconcile the append-file's contradictions via timestamps just fine at this scale; Brief's own surface may mishandle the mess (the paraphrase is not deduplicated; the fragment is never retired); chains may favor the file (everything adjacent in one context window) or penalize pull-based retrieval (fetch one decision, miss the chain). Whichever way each lands, it ships.

## Running the Benchmark

### Prerequisites

- Node.js 18+
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code)
- Brief CLI, for Configs B and B-lookup: `npm install -g @briefhq/cli`
- A Brief account and workspace, for Configs B and B-lookup. Create one at [app.briefhq.ai](https://app.briefhq.ai), then:
  - `brief login` authenticates the CLI itself (opens a browser session) — needed so the agent's `brief ask` / `brief decisions search` calls work during the benchmark.
  - Separately, generate a **personal API key** from the web app's **Settings → Brief Apps** page — `brief login` does *not* produce this key. You need it for seeding (below) and for Config B's spec-generation step.

### Setup

```bash
git clone https://github.com/brief-hq/dcbench.git
cd dcbench
npm install
cp .env.example .env.local
npm run db:push
```

### Seed Brief Workspace (Configs B and B-lookup)

```bash
npx tsx benchmark/seed.ts --api-url=https://app.briefhq.ai --api-key=<your-personal-api-key>
```
(Flags need the `=` form, or set `BRIEF_API_URL` / `BRIEF_API_KEY` env vars instead — see `benchmark/seed.ts` header.) This seeds 19 decisions, 3 personas, and 3 competitor profiles — confirmed working against a live workspace. It's safe to re-run against the same workspace — existing entities are detected and skipped, not duplicated.

The 5 customer signals are seeded best-effort and may fail (confirmed live): the current API requires a quote that resolves to a real captured source artifact already in the org, which synthetic seed data doesn't have. **This is non-blocking** — no benchmark task's scoring depends on signal data (see `benchmark/tasks.ts`); signals are backdrop context only.

### Initialize the codebase in Brief (Config B)

```bash
brief init
```

Run once from this repo's root, with the CLI logged into the same workspace you seeded. This uploads a codebase pack so Brief's spec generation is code-aware — part of Brief's normal onboarding, and required for Config B's specs to reference real files instead of guessed ones. (It also installs agent skill files locally; those are gitignored side effects of onboarding, not part of the benchmark.)

### Run Tasks

```bash
# Default: the paper's exact setup — 8 tasks / 41 points, Config A vs B, 3 runs each
npx tsx benchmark/run.ts

# Single task, Config A only
npx tsx benchmark/run.ts --tasks 1 --config A

# Full 18-task extended set, both configs
npx tsx benchmark/run.ts --tasks all --config both

# Pin a specific model for a comparable run
npx tsx benchmark/run.ts --model claude-sonnet-4-5-20250929

# Retrieval-only mode (NOT the paper's result — see Configurations)
npx tsx benchmark/run.ts --config B-lookup

# See the full plan without running anything
npx tsx benchmark/run.ts --dry-run
```

## Reference Results

`benchmark/reference-results/` contains the maintainers' own runs on this repaired harness — see [`benchmark/REPRODUCING.md`](benchmark/REPRODUCING.md) for exact steps to reproduce every round, and [`benchmark/reference-results/SCALING.md`](benchmark/reference-results/SCALING.md) for the scaling analysis (a measured **cost** crossover; no accuracy crossover is claimed — read its corrections notice first). The reference results span rounds across corpus sizes (15 → ~1,500 decisions), configs (A, B, and three text-file styles including a realistic organizational-exhaust dump), and decision evolution — **including the rounds Brief lost**, with raw and criteria-corrected numbers, per-task costs, and every caveat stated. Compare your runs against those before assuming either a bug or a result.

## Per-Decision Results

The table shape below (per-decision pass rate) is reproducible by running this repo (`benchmark/reporter.ts` generates it from any run). The specific percentages shown are from the paper's run with live Claude Code sessions — expect run-to-run variance, especially before you pin a model (see [Configurations](#configurations)).

| ID | Decision | Claude Code | CC + Brief | Visible in Code? |
|----|----------|-------------|------------|------------------|
| D-001 | DateRangePicker | 100% | 100% | Yes |
| D-002 | Audit log (SOC-2) | 33% | 100% | Partial |
| D-008 | PostHog feature flags | **0%** | 100% | **No** |
| D-014 | @t3-oss/env-nextjs | **0%** | 100% | **No** |

The pattern: 100% on decisions visible in code, 0-33% on decisions requiring product context.

## Scoring

This repo's harness implements automated scoring only:

1. **Automated**: Regex and file-glob pattern matching against git diffs (`benchmark/scorer.ts`) — this is what `run.ts` executes and reports.

The paper additionally used two methods **not implemented in this repo's harness**: an LLM-as-judge pass scoring PRs on five rubrics (0–5 each), and a blind human review pass. Those contributed to the paper's published numbers but are paper-only methodology steps — running this repo gives you the automated-regex score, not the full blended score the paper reports.

Each task runs 3 times per configuration by default (`--runs 3`) to account for non-deterministic behavior.

## Limitations

- Decisions designed to create measurable gap; real-world distributions may differ
- 8 tasks (41 points), 1 repository, 1 model family (Claude) — the paper's reported set; see [Benchmark Tasks](#benchmark-tasks) for the extended 21-task set shipped alongside it
- Results tied to Brief's architecture
- **Retrieval was a limitation in the original paper and the December 2026 reruns.** Paraphrased searches missed rules, and lookup-only agents depended on asking. BRI-11784 improved search and BRI-11799 changed spec selection to use task-relevant decisions. This historical dataset does not measure those fixes end to end or guarantee that every relevant rule reaches an agent. Config B-lookup probes retrieval separately from the spec flow.
- This repo's harness only implements the automated-regex scoring method — see [Scoring](#scoring)

This is a **proof-of-concept benchmark**, not a definitive field result.

## Citation

```bibtex
@article{dillon2025context,
  title={Context-Augmented Code Generation: How Product Context Improves
         AI Coding Agent Decision Compliance by 49\%},
  author={Dillon, Drew and Varanasi, Kasyap},
  year={2026}
}
```

## Links

- **Paper**: [Context-Augmented Code Generation](https://arxiv.org/abs/2605.08112)
- **Brief**: [https://briefhq.ai](https://briefhq.ai)

## License

MIT - see [LICENSE](LICENSE)

---

**Authors**: Drew Dillon (drew@briefhq.ai), Kasyap Varanasi (kasyap@briefhq.ai)
