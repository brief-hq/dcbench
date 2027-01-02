# Reproducing Every Round

Exact steps to reproduce the rounds published in [`reference-results/`](reference-results/). Expect run-to-run variance (cells there are n=1–3; patterns, not point estimates). Versions we used: Claude Code CLI 2.1.233 (model: CLI default, Sonnet-5 era — pin yours with `--model`), Brief CLI 0.1.74, Node 22.

## 0. One-time setup

```bash
git clone https://github.com/brief-hq/dcbench.git && cd dcbench
npm install && cp .env.example .env.local && npm run db:push
npm install -g @briefhq/cli && brief login        # browser session for the agent's CLI calls
# Create a THROWAWAY Brief workspace (app.briefhq.ai) — seeding pollutes it with ~1,500 synthetic decisions.
# Generate a personal API key: web app → Settings → Brief Apps (brief login does NOT produce one).
export BRIEF_API_URL="https://app.briefhq.ai"
export BRIEF_API_KEY=pbk_...
```

Sanity: `npm run typecheck && npm run lint && npm run test && npx tsx benchmark/run.ts --dry-run`.

## 1. The rounds

| Round | Seed first | Then run | Cost/time (ours) |
|---|---|---|---|
| Core (15 decisions, A vs B, 15 tasks) | `npx tsx benchmark/seed.ts` | `npx tsx benchmark/run.ts --tasks all --config both --runs 1` | ~$60 / ~2h |
| At-scale (~506) 3-way | add `--distractors --xl` to seed | `--tasks 1,3,4,6,8,9,12,13,16,17,18 --config B --distractors --xl` then same with `--config textfile` (+`--config A` for 16–18) | ~$80 / ~2h |
| Exhaust (realistic DIY dump) | same seed | `--tasks 5,8,17,19 --config textfile-exhaust --runs 1` | ~$30 / ~1h |
| Evolution (revisions) | `npx tsx benchmark/seed.ts --stage 2` (replays 7 messy revision events through Brief's capture API) | `--tasks 19,20,21 --config A,B,textfile-append,textfile-edited` | ~$50 / ~1.5h |
| Variance (n=3) | nothing new | repeat any round's commands with `--runs 3` (or rerun ×3) | ~3× the round |
| 1,500 rung | add `--xxl` to seed (**~1,000 POSTs, takes a while**) | `--tasks 5,8,17,19 --config B,textfile-append,textfile-edited --distractors --xl --xxl` | ~$100 / ~3h |

Reports land in `benchmark/results/` (gitignored) as JSON + markdown, with per-config score, gotcha breakdown, **real cost and input-token columns**. Compare against `reference-results/`.

## 2. Sharp edges we hit (so you don't lose a day)

- **Run ONE benchmark invocation at a time** — parallel invocations race on git's worktree lock.
- **Tokens expire mid-run.** The harness self-heals 401s via `brief token --refresh`, but start each long batch with a fresh `brief token`; if `brief token` returns empty under rapid repeated calls, wait a few seconds and retry — or pass `--brief-api-url https://app.briefhq.ai --brief-api-key=$(brief token)` explicitly per invocation (Config B requires BOTH flags when the env vars are unset — the key alone fails the pre-flight check).
- **Historical TASK-017 runs declined** because the task's epic name contained "Migration." This was a false positive, fixed by BRI-11804; do not treat those declines as evidence that the gate identified risky work. The reference results preserve both scoring treatments for the old runs.
- **Seeding is idempotent** (paginated existence checks) — safe to re-run; expect `exit 1` with "N failed" for the 5 research signals (a documented API evidence requirement, non-blocking: nothing scores signals).
- **`brief init` codebase-pack upload may 403** depending on workspace policy; Config B then runs with code-blind specs (ours did — documented; it handicaps B, not the files).
- Expect `stage 2` to warn if you re-run stage-1 seeding afterwards (snapshot version resets); the server-side supersessions persist regardless.
- Agents run with `--dangerously-skip-permissions` under sandbox rules baked into their CLAUDE.md (no commits/pushes/PRs, Brief via CLI only) and are scored against a recorded base SHA — but **instructions are not a boundary**: use a machine/account where that's acceptable.
- **Naming**: this repo's "Config B" obtains the spec via Brief's HTTP agent workflow (`/agent/submit` → `confirm-spec`) — mechanically the paper's *Config C* pathway. The paper's original Config B used the daemon, which this harness does not run. Results here measure the HTTP-spec pathway.
- **Spec fidelity (2026-12-30)**: before this date the Config B template rendered only intent/criteria/in-scope-files/constraints and **dropped other planner output** (out-of-scope files, patterns-to-follow, free-form hints) — in one reviewed run the planner's own "check the deletion policy" hint never reached the agent. The template now passes every spec field through. Rounds published before this date predate the fix (it can only have *under*-served Config B).

## 3. What a fair replication must keep fixed

Identical corpus to every config (seed flags must match run flags — `--distractors/--xl/--xxl`); the paper's 8-task/41-point subset for paper comparisons (`--tasks paper`, the default); unchanged `PAPER_TASK_IDS`, gotcha weights, and prompts; and publish raw numbers alongside any corrections, as the reference results do.
