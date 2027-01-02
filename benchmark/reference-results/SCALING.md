> ## CORRECTIONS — 2026-12-30, after independent internal review
>
> A second internal team re-derived these numbers from the raw reports and re-ran the largest round independently (different model, staging environment, functional replay of patches). The following claims in this document are **withdrawn or corrected**; the text below is retained with this notice rather than silently rewritten:
>
> 1. **"94% vs 25%" is a mismatched comparison and is withdrawn.** 94% was Brief across three completed tasks; 25% was a file's score on *one* task. Same-basis, same three tasks: **Brief 15/16 (94%) vs files 13/16 (81%)** in our run — and **Brief 10/16 vs append-file 13/16** in the independent staging rerun. With n=1 per cell and that much variance, **no winner on compliance can be claimed at this scale, and no decision-count crossover is established.** The "~3,000-decision physical file limit" is likewise withdrawn as stated: context capacity depends on model, record length, and how the agent reads the file.
> 2. **Brief's cost figure was miscalculated.** $3.39/task divided three builds' cost by four attempts (one task was a human-review refusal with no build). Correct per-common-task mean: **$4.51** (independent rerun: $2.91). The cost *direction* stands in both runs: Brief $2.91–4.51 vs files $7.21–11.29 per task at ~1,500 decisions (the reviewing team later corrected their own file figures from $9.28–10.06 to $7.21–8.02 after finding double-counted caching — Brief still cheaper, by less than first reported).
> 3. **The TASK-008 "Brief 4/4 vs files 1/4" result inverts under functional testing.** The grader awarded points for *naming* `withAuditLog` in the diff; an independent replay against a live database showed **Brief's patch violated active blocking rule D-016 (anonymize, don't delete): it hard-deleted users with no history and refused the rest, while both file patches preserved and anonymized the rows.** All three implementations actually wrote audit records. The regex grader scored the wrong thing. (Compounding product finding: the agent consulted Brief and was told no decision covered hard-vs-soft deletion; exact-phrase search finds D-016, "bulk delete" does not.)
> 4. **Grader design flaws found:** an empty diff scores 12/41 on the original eight tasks (fail-only checks award by default); comments can still earn points on some checks; and until commit `(this one)` the agent's checkout **included the grader and published results** — an answer-key contamination vector (no evidence of exploitation was found; now stripped from worktrees).
> 5. This round also did not pin the model, and the workspace carried ~55 legacy rows (1,561 vs the seeded 1,506) — both limit comparability and are now flagged.
>
> **Asterisk for any single-task figure quoted from this repo** (the "25%" especially): per-task file scores are strongly sensitive to **corpus size, model, and run** — the same task scored 4/4 and 1/4 for the same config across runs, and our Sonnet-era run vs the internal review's Opus-5 rerun disagreed per-task in both directions. Single-task numbers are diagnostics, never a Brief-vs-file verdict. The clean, stable comparisons are: (a) context-bearing configs vs the **agent with nothing** (Brief and files all beat it consistently), and (b) **cost per task at scale**, where Brief is 2–3× cheaper in both teams' runs.
>
> **What survives both runs:** Brief is consistently the *cheapest* context mechanism at ~1,500 decisions; files are faster wall-clock; compliance at scale is **inconclusive at n=1 with high variance**; and the §4 decision-accumulation scenarios remain assumption-labeled models. TASK-017's repeated declines were a false positive fixed by BRI-11804, not evidence of risky-work detection. Conclusions should be read through this notice.

# Scaling Analysis: Where Brief Wins, and Why the Gap Grows

This document extrapolates from the measured rounds in this folder. **Measured numbers are labeled measured; everything else is a model with its assumptions stated.** Every measured anchor is reproducible via [`../REPRODUCING.md`](../REPRODUCING.md).

## 1. Measured anchors (from the reference results)

| Corpus size | Compliance — Brief | Compliance — clean file (best style) | Cost/task — Brief | Cost/task — file |
|---|---|---|---|---|
| 15 decisions | 87.1% (all 15 tasks) | — | — | — |
| ~139 | 65–100%¹ | **87.3%** | $4.4 | $3.7–5.6 |
| ~506 (n=3) | **91.7% delivered** | 83.3% | ~$4.4 | $4.63–5.11 (curated) / **$8.07 (realistic exhaust)** |
| **~1,561** | **93.8% delivered** | 87.0% | **$4.51** *(corrected 2026-12-30; $3.39 was a math error)* | **$10.44–11.29** |

¹ Round-2's low Brief score included pipeline failures later root-caused to harness/token bugs and a deliberate safety-gate refusal; see the round notes.

Three measured trends:
- **Brief's accuracy is flat-to-rising with corpus size** (retrieval doesn't care how big the haystack is). Its cost *fell* as the corpus grew.
- ~~The file's accuracy degrades with corpus size on compliance-critical rules~~ **Corrected 2026-12-30:** the "reliably lost at ~1,561" claim came from the regex grading layer (1/4 for both file styles vs Brief's 4/4). Under behavior-level grading (Round 7 for the file patches — later retired for answer-key exploitation — and the internal review's independent staging replay), **the file implementations passed the bulk-removal behavior checks while the regex layer scored them 1/4** — the regex layer under-scores working code. In the clean Round 8, Brief's patch failed the same behavior checks (hard-delete) and the append-file's crashed on realistic data; only the curated file passed. No measured accuracy decline for files survives behavior grading; what remains measured is run-to-run noise on this task at every size tested.
- **The file's cost grows linearly with corpus size, paid on every agent call**: $3.7 → $11+ per task from 139 → 1,561 decisions.

## 2. The cost model (arithmetic, not opinion)

An in-context file pays its entire rendered corpus in input tokens on **every agent turn of every task**. With ~70 tokens/decision (this benchmark's realistic texture) and a multi-turn agent run re-reading context each turn:

> file cost per task ≈ (corpus tokens) × (agent turns) × (input token price) + base work
> Brief cost per task ≈ (retrieval slice, corpus-independent) + spec overhead + base work

| Decisions | File tokens in context | Measured/projected file cost per task | Brief cost per task (measured flat) |
|---|---|---|---|
| 139 | ~10K | $3.7–5.6 (measured) | ~$4.4 (measured) |
| 506 | ~35K | $4.6–8.1 (measured) | ~$4.4 (measured) |
| 1,500 | ~110K | $10.4–11.3 (measured) | $4.5 (measured; corrected) |
| 3,000 | ~220K | exceeds a 200K-token context window at this record length — truncation or multi-pass reading required (projection; depends on model and how the agent reads the file) | ~$3–5 (projection: corpus-independent) |
| 6,000 | ~440K | not representable in context at all | ~$3–5 |

One measured certainty falls out: past a few hundred decisions the file is the more expensive delivery mechanism per task **on every call**, and the gap grows with the corpus. The context-window ceiling is real arithmetic but **model- and strategy-dependent** (a searching/grepping agent can exceed it) — no universal decision-count limit is claimed (see the corrections notice).

## 3. The accuracy model (trend + mechanism, labeled extrapolation)

**Corrected 2026-12-30 — the measured premise of this section did not survive behavior grading.** The regex layer showed file compliance falling (~100% → 50%-noisy → 25%), but behavior-level grading of the largest round shows the file implementations working (all behavior checks passed). What follows is therefore a *mechanism argument only* (attention dilution and interference are real phenomena), with no measured decline to anchor it in this repo's data. Mechanism: in-context recall of one rule among N competing entries degrades with N (and our distractors are deliberately *orthogonal* — a real company's log contains near-miss rules that interfere harder); retrieval ranks against the query, not against corpus size. Extrapolating the measured direction with that mechanism:

| Decisions | File (projected compliance on buried critical rules) | Brief (projected) |
|---|---|---|
| 1,500 | regex layer 25% / behavior: curated file passed, append file crashed (clean round) | 94% delivered (regex) / **behavior: FAILED D-016 in the clean round** (hard-delete; see Round 8) |
| 3,000 | worse than 25%, plus truncation losses begin | ~flat |
| 5,000+ | dominated by truncation: unretained rules = 0% by construction | ~flat |

We state plainly: points beyond 1,561 are projections, and after the 2026-12-30 correction there is no measured within-repo accuracy decline to extrapolate from. The mechanisms (attention dilution, interference, context ceiling, maintenance lag) remain directionally one-way against in-context files, but their onset point is unmeasured here.

## 4. How many decisions does a real company accumulate? (modeling scenarios — assumptions explicit)

No public dataset counts "durable decisions"; these are scenario models, with the assumption stated so you can substitute your own rate. A "decision" here matches this benchmark's texture: a 1–3 sentence durable ruling (component choices, process rules, pricing commitments, legal constraints — exactly what the 1,499-decision corpus contains).

| Org | Assumption | Accumulation |
|---|---|---|
| **10-person engineering team** | 3–8 durable decisions/week across standups, PR reviews, incidents, ADRs (≈ 0.3–0.8 per person-week) | **~150–400/year → ~450–1,200 by year 3** |
| **50-person company, 5 years old** (eng + product + sales + CS + legal + ops, multiple projects) | 4–6 active teams × the above, plus cross-functional rulings (pricing, legal, commitments) | **~750–2,000/year at maturity → ~3,000–8,000 accumulated by year 5** |

Cross-checks that these ranges are conservative rather than inflated: the external replication's own test used 300 decisions as its "realistic" case for a small company; this benchmark's fictional ~2-year-old startup carries 1,499 without strain; and a single quarter of one team's meeting/Slack exhaust (our Round-5 corpus) embedded 500+ decision-statements in ~50 documents.

**Reading the two tables together (corrected 2026-12-30):** a 10-person team crosses the file's **cost** line within year 1–3 — that crossover is measured in this repo. No accuracy crossover is claimed (see corrections). At ~3,000–8,000 decisions an all-in-context file strategy requires truncation or a smarter reading strategy on current ~200K-context models — at which point the choices are (a) truncation with silent rule loss, (b) a human curating per-task context (manual retrieval), or (c) retrieval infrastructure — which is Brief. That framing is a model, not a measurement.

## 5. Scope note: this benchmark measures ONE slice of Brief

Everything above scores a single capability: **getting recorded decisions into a coding agent's work** — because that is what the paper claimed and what an external replication tested. It is one use case among several the product ships, and most of the others are structurally unmeasurable by a compliance benchmark, even though several were exercised incidentally here:

- **Capture** from the tools where decisions actually happen (the 13 integration-mirroring document kinds in our exhaust corpus map 1:1 to Brief's real integration surface) — granted-by-seeding in every round; in reality it replaces the curation labor whose absence is exactly why files rot.
- **Lifecycle**: supersession worked end-to-end in the evolution round (`supersede --replaces`, verified live); dated history; the append/edit dilemma simply doesn't exist.
- **Safety gating**: the complexity evaluator refused TASK-017 seven times because "Migration" appeared in the epic name. BRI-11804 fixed that false positive. This benchmark has not measured whether the gate catches every risky task.
- **Spec generation**: tickets become decision-grounded build plans (the mechanism behind Config B's wins).
- Plus the surfaces no round touched: dedup/conflict detection at write time, personas/signals/competitive context, cross-team scoping, `brief ask` as a reasoning layer.

Two real-world conditions this benchmark quietly grants the file configs, worth stating (considerations, not measurements):

- **Frontier models with large context windows.** Our runs used top-tier models (~200K-token contexts). The all-decisions-in-context strategy *depends* on that: teams running smaller, cheaper, or tighter-context models (common for cost control in CI and high-volume agent fleets) lose the file option far earlier, while retrieval degrades much more gently.
- **Free access to the data itself.** The file configs assume an engineer can readily aggregate every product, sales, legal, and process decision into one artifact. In most organizations that information is scattered across teams and tools, and individual engineers do not have standing access to all of it — collecting and maintaining it is precisely the cross-team plumbing Brief automates. The benchmark hands the file that plumbing for free.

A reader should therefore treat these results as a **floor** on the product's value, not an estimate of it: the benchmark hands Brief's hardest-to-automate work (capture, curation) to its competitors for free and still measures the crossover.

## 5b. The one-paragraph conclusion

At small scale, a maintained text file is a fine and cheaper way to make a coding agent decision-compliant — this benchmark shows that too. What is **measured** at ~1,500 decisions: the file's cost grows with the corpus on every call while Brief's stays flat ($4.51 vs $10.44–11.29 per task here; the independent rerun agrees on direction), and supersession works without manual file maintenance. What is **not** measured (corrected 2026-12-31): an accuracy crossover in either direction or reliable risky-work detection — behavior grading has only run at ~1,500 decisions, and in the clean round it caught Brief's patch violating the anonymization rule (and the append-file's crashing) while the curated file complied; compliance differences at n=1 are noise. **The measured crossover is cost, not accuracy** — it sits in year 1–3 of a real engineering organization's decision accumulation, and the maintenance and lifecycle arguments compound on top of it.

*Caveats carried from the reference results: cells are n=1–3; the safety-gated task is published under both scorings; harness sharp edges we hit (and fixed) are documented for replicators. Projections are labeled. Substitute your own decision-rate assumptions in §4 — the conclusion is insensitive to anything in the stated ranges.*
