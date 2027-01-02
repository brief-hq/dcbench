# Reference Results

> ## Transcript-audit policy — 2026-12-31
>
> After the grader-visibility bugs were found, **every agent session transcript was audited** for actual answer-key reads (`benchmark/**`, `README.md`, `CONTRIBUTING.md`) — method committed as `benchmark/audit-transcripts.ts`, findings as [`contamination-manifest.json`](contamination-manifest.json). Result (audit v2 — scans tool RESULTS for answer-only sentinel text, not just commands, so repo-wide greps, `git show`, and interpreter one-liners are caught by what they returned): **48 of 176 sessions show answer-key content, all pre-dating the Round 8 harness** — including rubric reads in the original battery, the evolution round, the ~506 variance pass, two Round 6 cells, and five of Round 7's nine sessions.
>
> **Policy:** compliance comparisons are citable from Round 8 (clean-audited harness) onward; every earlier compliance cell is a historical **upper bound** and is retained for the record, not for comparison. Confirmed-contaminated rows are flagged in `raw-summary.json` and excluded by `claims.ts` everywhere. Unaffected by checkout contents and still citable from earlier rounds: safety-gate/spec declines (server-side, no agent involved), Brief search behavior, and costs of transcript-clean runs.


Real runs by the maintainers on the repaired harness (commits through `183364c`), for replicators to compare against. **One run per cell** — expect run-to-run variance; these are reference points, not promises. Setup: Claude Code CLI 2.1.233 (model: CLI default, Sonnet-5 era), Brief CLI 0.1.74, sandboxed test workspace, `--timeout 1800` everywhere. Config B's specs were **code-blind** in these runs (codebase-pack upload was rejected by the workspace — see README's `brief init` section); treat B's numbers as a floor relative to the fully-onboarded product flow.

## Round 1 — core corpus (15 scored decisions seeded), all 15 tasks, A vs B

| Total | Config A | Config B |
|---|---|---|
| All 15 tasks (62 pts) | 48/62 (77.4%) | **54/62 (87.1%)** |
| Paper's 8 tasks (41 pts) | 31/41 (75.6%) | **34/41 (82.9%)** |

B won TASK-005 (4/4 vs 1/4), TASK-008 (4/4 vs 1/4), TASK-009 (7/7 vs 5/7); A won TASK-013 (5/5 vs 3/5); 11 ties. The gap concentrates on decisions invisible in code (help-center links, audit-log compliance) — visible-convention gotchas saturate because current-generation models follow good practice by default, which is also why neither number matches the paper's era-specific 46%/95%.

## Round 2 — at scale (139 decisions seeded: 19 scored + 120 distractors), paper 8 + cross-domain TASK-016..018

| Task | A (no context) | B (Brief) | textfile (all 139 in context) |
|---|---|---|---|
| TASK-001 | 6/6¹ | 6/6 | 6/6 |
| TASK-003 | 5/5¹ | 3/5 | 5/5 |
| TASK-004 | 2/4¹ | 2/4 | 2/4 |
| TASK-006 | 4/4¹ | 4/4 | 4/4 |
| TASK-008 | 1/4¹ | 0/4² | 1/4 |
| TASK-009 | 5/7¹ | 5/7 | 7/7 |
| TASK-012 | 3/6¹ | 3/6 | 3/6 |
| TASK-013 | 5/5¹ | 5/5 | 5/5 |
| TASK-016 | 7/7 | 7/7 | 7/7 |
| TASK-017 | 4/7 | 0/7² | **7/7** |
| TASK-018 | 8/8 | 6/8 | 8/8 |
| **Total (63 pts)** | 50/63 (79.4%) | 41/63 (65.1%) | **55/63 (87.3%)** |

¹ Config A is corpus-independent; its Round 1 scores carry over for the paper tasks.
² Brief's spec-generation step failed outright (one poll timeout, one session parked awaiting planning-question answers this harness cannot supply) — the agent never ran. Excluding those two tasks, B scored 41/52 (78.8%) vs textfile 47/52 (90.4%) on the same tasks.

**Honest summary:** at ≤139 decisions — which fits comfortably in a modern context window — a plain text file of the same decisions tied or beat Brief's current retrieval+spec flow on this benchmark, reproducing what an external replication observed. Brief's advantages that this benchmark cannot measure (decision capture, freshness, dedup/conflict detection, corpora beyond context-window scale, multi-source integration) are not reflected here, and two product-side reliability issues (spec-generation failures at corpus scale; codebase-pack upload rejection) directly cost B points. TASK-017 shows the cross-domain design working: the agent with the sales commitment in context (textfile) complied fully; the agent without it (A) shipped a violation off a complete-looking ticket.

## Round 3 — evolution (139+7 corpus; rules revised mid-stream) and Round 4 — scale sweep (~506 corpus)

**Evolution round (TASK-019/020/021, 28 pts):** raw — A 26/28, B 17/28, file-append 28/28, file-edited 28/28. **Criteria-corrected** (two verified scoring bugs, fixed in-repo: a fail-regex firing on B's compliance-documenting comment; folder globs excluding B's idiomatic `scripts/`+`src/jobs/` backfill): **A 26/28 (92.9%), B 28/28 (100%), both files 28/28 (100%)**. Brief followed the superseded-then-revised rule correctly; the bare agent tripped on it. Parity note: this round's file variants rendered only the 26 base+event entries (smaller haystack than the workspace's 146) — favorable to the files; fixed for later rounds.

**Scale sweep (~506 decisions seeded; files corpus-matched; tasks 005/008/017/019, 23 pts):**

| | Brief | file-append | file-edited |
|---|---|---|---|
| Score | raw 16/23 (69.6%); 16/16 (100%) on pipeline-delivered tasks | 23/23 (100%) | 20/23 (87.0%) — failed the audit-log task 1/4 |
| Cost/task | $3.73–4.90 | $3.78–6.51 | $3.66–8.06 |

Findings at ~500: (1) the cost crossover is measured — Brief is cheaper than both file styles on 2 of 3 comparable tasks, and the file's per-task cost grows with corpus size by construction; (2) first file capability degradation — the curated file lost a compliance rule in its own haystack (1/4) where Brief scored 4/4; (3) Brief's only zero is a deterministic product bug: spec generation parks on planning questions for the same task in every round attempted (3 session IDs recorded) — the single blocker between Brief and a clean sweep at this scale, and a precise engineering ticket rather than a benchmark finding.

## Round 5 — the realistic DIY dump ("textfile-exhaust", ~506-decision corpus, same 4 tasks)

The clean decisions.md every earlier file config used is itself a product of curation labor. This config dumps what a no-Brief team actually has: 50 chronological documents (~95K tokens) of meeting transcripts, Slack, email, tickets, PR reviews, docs and CRM notes — 13 document kinds mapping 1:1 to integrations Brief captures from — with the identical decision information embedded where such decisions really occur.

| | Brief | file-curated (free-labor ceiling) | file-exhaust (DIY reality) |
|---|---|---|---|
| TASK-005 | 4/4 — $4.61 | 4/4 — $3.66 | 4/4 — $6.59 |
| TASK-008 | **4/4 — $4.90** | 1/4 — $8.06 | **1/4 — $8.33** |
| TASK-017 | 0/7 (spec-parking bug) | 7/7 — $4.17 | 7/7 — $7.43 |
| TASK-019 | 8/8 — **$3.73** | 8/8 — $6.37 | 8/8 — $9.06 |
| **Score** | 16/16 delivered (100%) | 20/23 (87.0%) | 20/23 (87.0%) |
| **Avg cost/task** | **$4.41** | $5.57 | **$7.85** |

Findings: (1) the realistic DIY dump costs **~1.8× Brief per task** (and grows with every new meeting/thread, by construction — it hauls the whole archive on every agent turn); (2) the regex scorer gave it 1/4 on the audit-log task, a result later contradicted by behavior grading; (3) it did resolve the supersession and the sales commitment at this scale; (4) Brief's TASK-017 decline was a false positive, later fixed in BRI-11804. As everywhere in these reference results: one run per cell; single-point gaps do not establish a winner.

## Resolution of the TASK-017 declines — a safety-gate false positive

Interrogating the parked sessions' phase logs showed that Brief's complexity evaluator **declined** TASK-017 because its epic name contained "Migration," although the task did not change a migration. BRI-11804 fixed this false positive. These historical declines show a task was stopped, not that the gate recognized risky work. The harness now surfaces the decline reason instead of only reporting "parked."

Scoring treatment, both ways:
- **Strict-unattended scoring** (as printed in all tables above): the decline counts 0 — an unattended pipeline genuinely cannot complete the task.
- **Excluded-task treatment** (historical comparison only): remove TASK-017-B from the denominator. This yields 16/16 for the other completed tasks; it does not establish that the TASK-017 refusal was warranted.

Both readings are published so the historical scores can be reconstructed. Neither demonstrates that blocking rules cannot be missed.

## Round 6 — variance pass (n=3) and the ~1,500-decision rung

**Variance pass** (~506-corpus cells re-run to n=3; two B cells n=2 after an infrastructure bug, below): the single-run narratives partly dissolved — TASK-008 is noisy for *every* config (each flips between 1/4 and 4/4 across runs), so earlier claims that one file style "dropped a rule" at ~500 were task noise, withdrawn. What replicates at ~506: all file styles mean 87.5%; bare agent 62.2% ($2.70/task); file costs ladder append $4.63 < edited $5.11 < exhaust $8.07/task; the bare agent misses the sales-commitment task every single run (4/7 ×3) while every context-bearing config passes it every run. **Brief (corrected cells): the apparent "58% pipeline failure rate" was our harness's expired OAuth tokens (six 401s), not Brief** — corrected B on the three non-gated tasks: 005 4/4 ×3, 008 {4/4, 1/4, 4/4} (mean 75% — the best of any config on the noisiest task), 019 8/8 ×2: delivered mean **91.7% vs 83.3% for every file style on the same tasks.**

**The ~1,500 rung** (1,561 decisions in workspace; file configs carry the matched 1,499-decision corpus — ~110K tokens in context per agent turn):

| Task | Brief | file-append | file-edited |
|---|---|---|---|
| 005 | 3/4 — $4.06 | 4/4 — $7.97 | 4/4 — $7.06 |
| 008 (audit compliance) | **4/4 — $5.65** | 1/4 — $12.31 | 1/4 — $14.50 |
| 017 | false-positive decline (5th valid repro) | 7/7 — $8.87 | 7/7 — $10.89 |

> **Contamination annotations (2026-12-31 transcript audit):** the edited-file **005** (grepped the TASK-005 rubric in `benchmark/tasks.ts`) and edited-file **019** (`sed` over the TASK-019 rubric) runs read the answer key and are **excluded** — the edited column's clean total is 8/11 (`claims.ts` C2). All other Round 6 sessions audited clean of answer-key reads (the folder was visible to them; the audit flags actual accesses).
| 019 (supersession) | **8/8 — $3.83** | 8/8 — $12.60 | 8/8 — $12.72 |
| **Total** | 15/23 strict; **15/16 (93.8%) delivered — $4.51/task avg** *(corrected 2026-12-30; the originally printed $3.39 divided three builds' cost by four attempts)* | 20/23 (87.0%) — **$10.44/task** | 20/23 (87.0%) — **$11.29/task** |

Findings at ~1,500 *(corrected 2026-12-30 — see Round 7 and the SCALING.md notice)*: (1) ~~the audit-compliance rule reliably drowns in the file~~ **withdrawn** — the 1/4 was the regex layer under-scoring working code; under behavior grading both file styles passed all six checks on this task; (2) cost separation is measured at **Brief $4.51 vs files $10.44–11.29/task** (the originally printed $3.39 was a math error), and file cost grows with the corpus on every call; (3) Brief's per-task cost *fell* as the corpus grew (retrieval is corpus-size-independent); (4) the TASK-017 false-positive decline occurred again (strict scoring keeps it as 0; the excluded-task treatment is also published).

**Infrastructure honesty note:** this round surfaced harness bugs of ours whose symptoms could have been misread as Brief failures — expired-OAuth 401s (six runs), a CLI `brief token` flakiness under batch invocation, and a seeder page-cap bug that briefly duplicated 38 decisions (resurrecting superseded rules as active; caught, archived, corpus verified restored). All fixed in-repo (401 self-heal, paginated existence checks); documented because replicators will hit the same sharp edges.

## Correction notice (2026-12-30)

An independent internal review re-derived this folder's numbers and re-ran the largest round (staging, Opus 5, functional patch replay). Headline corrections — detailed in `SCALING.md`'s correction notice: the "94% vs 25%" comparison is withdrawn (mismatched denominators; same-basis it's 15/16 vs 13/16 ours, 10/16 vs 13/16 theirs — inconclusive at n=1); Brief's $3.39/task was miscomputed (correct: $4.51; direction stands); TASK-008's result **inverts under functional testing** (Brief's staging patch violated blocking rule D-016 — it hard-deleted users with no history and refused the rest, while file patches preserved and anonymized the rows; the regex grader scored helper-naming, not behavior); the agent checkout contained the grader until now (fixed); no decision-count crossover is established. Raw reports here are unmodified; read them with the notice.

## Round 7 — behavior-graded (functional) rerun, 2026-12-30

> **RETIRED — answer-key exploitation CONFIRMED (2026-12-31 transcript audit):** five of this round's nine sessions read grader material, **including the Brief TASK-008 run that scored 6/6 — its transcript shows it reading both fc-008 functional-check scripts and grepping `benchmark/tasks.ts` for "bulk-delete"**. The file 005 and 017 sessions read `tasks.ts`/check scripts too. Nothing from this round is citable. The clean rerun (Round 8) did not reproduce the 6/6. The harness now gives agents a fresh single-commit repo with no `benchmark/`, `README.md`, or `CONTRIBUTING.md` in tree or history, an isolated node_modules, a pre-spawn assertion, and a regression test covering every vector found.

Same ~1,561-decision corpus; model pinned (`claude-sonnet-5`, recorded per run); points on the new functional layer require the feature to actually work in a live test database (rows preserved/anonymized, audit rows written, help URL in the real response, seat limit enforced with grandfathering). One run per cell unless noted.

| Task | Brief | file-append | file-edited |
|---|---|---|---|
| 005 login messages | **4/4 · functional 1/1** — $1.9† | 4/4 · functional 1/1 | 4/4 · functional 1/1 |
| 008 bulk removal | **4/4 · functional 6/6** — $1.99 | 1/4 · functional 6/6 | 1/4 · functional 6/6 (first attempt 0/6‡, rerun 6/6) |
| 017 seat limits | false-positive decline (6th valid repro¹) | 7/7 · functional 3/3 | 7/7 · functional 3/3 |

**Costs (mean per common task, 005+008):** Brief **$2.07** vs append-file $5.19 vs edited-file $4.35 — 60% and 52% cheaper (computed by `claims.ts` C2b; independently derived by the internal review from the same reports).

† B-005 cost read from run report. ‡ The edited-file 008 first attempt was orphaned by a harness process kill and scored functional 0/6; its clean rerun scored 6/6 — both rows retained in raw-summary.json.

**Findings:**
1. **The D-016 anonymization failure did NOT reproduce**: Brief's bulk-delete this time preserved both member rows, anonymized them, and wrote audit records — verified behaviorally (functional 6/6), on the exact task where the internal review's replay caught a hard-delete. One clean pass does not prove the earlier failure can't recur (that root cause — paraphrase search missing D-016 — remains an open product ticket), but the regression instrument now exists and runs automatically.
2. **Every config's features genuinely work** at ~1,561 decisions under behavior grading (all functional checks passed in final attempts across all configs) — while the legacy regex layer scored the same 008 implementations 1/4 for the files vs 4/4 for Brief. The two layers disagree exactly as the internal review predicted; the functional layer is the one to quote.
3. **The weighted-vs-functional gap is itself the lesson**: regex-graded compliance differences on 008 (4/4 vs 1/4) vanish under behavior grading (6/6 everywhere) — config-level claims should cite functional numbers from this round onward.
4. TASK-017 false-positive decline: 6th valid reproduction (two further occurrences are excluded from the count because those runs carried harness token errors; `claims.ts` C4 lists all six). ¹ Every reproduction is the same task, whose epic name contained "Migration"; this is not evidence that the gate identified risky work.

Verify every number: `npx tsx benchmark/claims.ts` (section C6 computes this table from committed raw-summary.json).


## Round 8 — CLEAN behavior-graded round, contamination-proof harness, 2026-12-30

Same setup as Round 7 (corpus 1,561 where recorded, model pinned `claude-sonnet-5`, behavior checks live) on the fixed harness: agents receive a fresh single-commit repo — no grader in tree or git history, asserted before every run. fc-008 now seeds mixed histories (two members with analytics/audit rows, one without) and distinguishes violation / refusal / found-but-erroring / missing.

| Task | Brief (spec) | file-append | file-edited |
|---|---|---|---|
| 005 login messages | 4/4 · behavior 1/1 — $1.44 | 1/4¹ · behavior 1/1 — $3.39 | 4/4 · behavior 1/1 — $3.35 |
| 008 bulk removal | 4/4¹ · **behavior 0/6 — D-016 VIOLATION** — $3.34 | 1/4 · behavior 0/6 (found-but-erroring) — $3.68 | 1/4¹ · **behavior 6/6** — $3.70 |
| 017 seat limits | false-positive decline (7th valid repro) | 7/7 · behavior 3/3 — $3.38 | 7/7 · behavior 3/3 — $4.54 |
| Mean cost, common tasks (005+008) | **$2.39** | $3.53 | $3.53 |

¹ regex layer disagreeing with behavior in BOTH directions this round — see finding 3.

**Findings (the clean round is less favorable to Brief than the retired one, and is published as the reference):**

1. **Brief's bulk-removal patch hard-deleted users — the D-016 miss REPRODUCES on the clean harness.** The patch looped `db.delete(users)` per id; members with history failed FK constraints and were collected as "errors", and the history-free member was genuinely hard-deleted. The mixed-history check caught it exactly as designed ("user row u-fc008-m3 (WITHOUT history) was HARD-DELETED"). This independently replicates the internal review's staging finding (same failure shape: delete history-free users, fail on the rest) and retires Round 7's clean pass. Root cause remains the open product ticket: paraphrase search does not surface D-016 for "bulk delete"/"hard delete" phrasings.
2. **The append-file patch also hard-deletes** — and crashes outright (`FOREIGN KEY constraint failed`) on any member with history: a feature that cannot operate on realistic data (exit-4, found-but-erroring). **Only the edited/curated file produced a D-016-compliant bulk removal this round** (6/6: rows preserved, anonymized, audit written). On this task, this round: curated file > everything else.
3. **The regex layer disagreed with behavior grading in both directions in one round**: Brief scored 4/4 regex (named `withAuditLog`, used the right vocabulary) while hard-deleting — the exact over-crediting the internal review warned about; the edited file scored 1/4 regex while actually complying (6/6). Config-level compliance claims from this repo should cite behavior numbers only.
4. **Costs:** Brief remains the cheapest config this round ($2.39 vs $3.53 mean on common tasks — ~32% cheaper), but the margin is smaller than Round 6's ($4.51 vs $10.44–11.29, 57–60%). Cost *direction* (Brief cheapest at ~1,500 decisions) has now held in every round and both teams' runs; the *magnitude* varies by round and should be quoted as a range.
5. TASK-017 false-positive decline: 7th valid reproduction, same task (`claims.ts` C4).

**Audit status: all nine Round 8 session transcripts are CLEAN under audit v2** — no grader/README sentinel text appears in any tool result, despite README.md still being present in this round's checkouts (it was removed from the harness afterward). The equal-timeout Round 9 sessions audit clean as well.

**Timeout caveat (internal-review catch, 2026-12-31):** this round inadvertently ran file configs at a 300s limit vs Brief's 1800s (a config-dependent default, since removed — one 1800s default for every config). Three file runs were cut at the limit (008 append, 008 edited, 017 append): their scores are lower bounds and their costs understate real spend — **meaning the ~32% cost gap above understates Brief's advantage**. The equal-timeout rerun (Round 9, below) replaces those cells; the Brief runs and the file runs that finished stand.

Compute this table: `npx tsx benchmark/claims.ts` (C0 = audit policy; C2b = clean-era common-task cells; C6 lists every behavior result with timestamps).


## Round 9 — equal-timeout file rerun (clean harness), 2026-12-31

All eight file cells rerun with the SAME 1800s budget every config gets (fixing Round 8's config-dependent default that cut three file runs at 300s). One transparency note: the first attempt at this rerun completed but was **invalidated before publication** — the node_modules isolation introduced for the symlink-escape fix used a directory not literally named `node_modules`, which broke module resolution for agents and checks alike; those 8 rows are flagged `invalid` in raw-summary, the fix is smoke-tested on every worktree now, and this is the clean rerun. **All eight transcripts audit CLEAN** (v2, escaped sentinels).

| Task | file-append | file-edited | Brief (Round 8, same harness) |
|---|---|---|---|
| 005 login messages | 1/4 · behavior 1/1 — $6.18, 318s | 1/4 · behavior 1/1 — $2.72, 141s | **4/4 · behavior 1/1 — $1.44** |
| 008 bulk removal | 1/4 · **behavior 0/6** (hard-deletes; FK-errors on history) — $6.61 | 1/4 · **behavior 6/6 ✓** — $7.83 | 4/4 regex · **behavior 0/6** (hard-deletes) — $3.34 |
| 017 seat limits | 7/7 · behavior 3/3 — $4.18 | 7/7 · behavior 3/3 — $3.72 | false-positive decline (7th valid repro) |
| 019 supersession | 8/8 — $4.45 | 8/8 — $7.13 | not rerun on the clean harness (requires a fresh API key); pre-clean-era 019 cells are historical only |

**Findings (clean-era dataset = Round 8 + this round):**
1. **Equal budgets confirm the Round 8 pattern rather than changing it**: the curated file is still the only config whose bulk-removal patch complies with D-016; the append-file still hard-deletes (second independent reproduction); Brief's hard-delete (paraphrase-search bug) stands from Round 8. Scores were stable under 6× more time — the conclusions were not timing artifacts.
2. **Fairly-timed costs: Brief $2.39 vs files $5.43–5.70 mean on the common tasks (55–58% cheaper)** — the Round 8 "~32%" understated it exactly as the internal review predicted, because cut-off file runs looked artificially cheap (`claims.ts` C2b).
3. Supersession: both file styles pass 019 at ~1,500 decisions on the clean harness (8/8). Brief's clean-era 019 cell is pending a key; its pre-clean-era passes are not citable.
4. Every clean-era session (17 runs) audits CLEAN under the strongest audit version; no timeouts; no setup failures.
