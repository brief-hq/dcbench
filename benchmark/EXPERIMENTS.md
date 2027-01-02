# Follow-up experiments (not the April 2026 paper result)

These experiments address BRI-11754. They extend a historical benchmark; their results must be reported separately from the paper's 95% versus 46% row.

## Decision context versus planning

Run the same task set with the same pinned model, corpus, timeout, and at least three attempts per cell:

| Context | Direct build | Agent plan before build |
| --- | --- | --- |
| None | `--config A` | `--config A --plan-first` |
| Plain decision file | `--config textfile` | `--config textfile --plan-first` |
| Brief lookup | `--config B-lookup` | `--config B-lookup --plan-first` |

`--plan-first` runs a separate agent planning pass in the same isolated checkout. The coding pass receives its written plan. A plan pass that edits or commits files, fails, or consumes the task's full time budget invalidates that attempt. The report includes both passes' cost and time. Config B is run separately: its spec comes from Brief, so it is **not** the same planning treatment. Compare A with textfile at each plan state to estimate the effect of decision access; compare each row's two columns to estimate the effect of this agent-authored plan. B-lookup measures retrieval only. Config B measures Brief's full spec workflow. None of these comparisons alone attributes the paper's 49-point difference to one component.

For example, after seeding a dedicated benchmark workspace, run the four no-context/file cells with:

```bash
npx tsx benchmark/run.ts --tasks paper --config A,textfile --runs 3 --model <dated-model-id> --timeout 1800
npx tsx benchmark/run.ts --tasks paper --config A,textfile --runs 3 --model <same-dated-model-id> --timeout 1800 --plan-first
```

Run B and B-lookup with the same model and task selection in that workspace. Preserve every raw report, including invalid attempts and declines. Do not pool scores across different tasks, models, or corpus sizes. Check behavior-level results where available; the original regex score is not a substitute for working behavior.

## Decision-count sweep

Use **separate, empty Brief workspaces** for the existing 19, 139, 499, and 1,499-decision seed sets. Seed each with `seed.ts` and the matching flags (`--distractors`, then `--xl`, then `--xxl`), verify readback, and run the same fixed tasks with `--config B,textfile` and those same flags. Use at least three attempts per task, a dated model ID, the same timeout, and the same scoring layer. Record the actual `workspaceDecisionCount` from every B run; a workspace with extra decisions is not a matched cell. Do not seed a smaller rung into a workspace that already holds a larger one.

Compare paired task scores and costs at each rung. A threshold is supported only if Brief beats the file across repeated matched tasks and the advantage persists at larger measured rungs. If no rung meets that test, report **no decision-count crossover established** rather than naming a number. The existing reference runs do not establish an accuracy crossover; they do show lower Brief agent cost at the largest rung. More corpus sizes would be needed to locate an exact threshold within any interval that later brackets one.
