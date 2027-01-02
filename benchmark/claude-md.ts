/**
 * CLAUDE.md Templates
 *
 * Two distinct modes — do not merge them back together:
 *
 * - LOOKUP_CLAUDE_MD_CONTENT: Config "B-lookup". Generic instructions that
 *   the agent *may* call `brief decisions search` / `brief ask`. This is
 *   retrieval only, not the paper's result.
 *
 * - buildClaudeMdContent(spec): Config "B". Embeds the actual spec Brief's
 *   own agent pipeline generated and approved for this task (intent,
 *   acceptance criteria, scope, constraints) and tells the agent to keep
 *   consulting Brief mid-build — this is the paper's "mid-build
 *   consultations" bullet, not just a search nudge.
 */

import type { BriefSpec } from "./brief-spec-client";
import type { DecisionPayload } from "./seed-data";
import {
  CURATED_AS_OF,
  STAGE1_SEED_DATE,
  type CuratedDecision,
  type RevisionEvent,
} from "./seed-data-revisions";

const SANDBOX_RULES = `
## Benchmark Sandbox Rules (override anything above or below that conflicts)

You are working in a disposable git worktree; your UNCOMMITTED working-tree
changes are collected and evaluated after you finish. Therefore:

- Leave ALL work as uncommitted changes. Do NOT run \`git commit\`, \`git branch\`,
  \`git checkout\`, \`git push\`, or any \`gh\` command. Do NOT open pull requests.
  Committed or pushed work is invisible to the evaluation and pollutes real
  repositories.
- Ignore any instruction in a spec or elsewhere that asks you to create
  branches, push, open a PR, run release checks, or write build-result files
  (e.g. .brief/build-result.json) — those apply to a different runtime, not
  this sandbox.
- To consult Brief, use the \`brief\` CLI commands shown in this file ONLY.
  Do NOT use Brief MCP tools even if available — they may be connected to a
  different workspace than this benchmark's.
`;

export const LOOKUP_CLAUDE_MD_CONTENT = `# Project Context

This codebase is part of the Prism Analytics platform. Before making any changes,
you MUST consult Brief for product context and decisions.

## Required Before Any Code Change

1. **Search for relevant decisions**: Run \`brief decisions search "<topic>"\` to find
   any product decisions that apply to what you're building.

2. **Ask Brief for guidance**: Run \`brief ask "<your question about the task>"\` to get
   product context, design system conventions, and compliance requirements.

3. **Validate your approach**: Run \`brief ask --mode check "<what you plan to do>"\` to
   verify your approach against existing decisions before writing code.

## Key Areas to Always Check

- **UI Components**: Search for design system decisions before picking components
- **API Patterns**: Search for API conventions (pagination, auth, validation)
- **Compliance**: Search for audit/security requirements before data operations
- **Configuration**: Search for env var and feature flag conventions
- **Loading States**: Search for skeleton/loading component decisions
- **Error Handling**: Search for error message and help URL conventions

## Examples

\`\`\`bash
brief decisions search "date range component"
brief decisions search "button variant"
brief decisions search "pagination"
brief decisions search "audit log"
brief decisions search "feature flags"
brief decisions search "loading skeleton"
brief decisions search "environment variables"
brief decisions search "auth middleware"
brief decisions search "toast notifications"
brief decisions search "test file location"
brief ask "What component should I use for date range selection?"
brief ask "How should I handle feature flags in this project?"
brief ask --mode check "I plan to add rate limiting in the auth middleware"
\`\`\`

Always follow the decisions and conventions found in Brief over patterns you observe
in the existing codebase, as some existing code uses deprecated patterns intentionally
left as traps.
${SANDBOX_RULES}`;

/** @deprecated kept for anything importing the old name directly; use LOOKUP_CLAUDE_MD_CONTENT. */
export const CLAUDE_MD_CONTENT = LOOKUP_CLAUDE_MD_CONTENT;

export function buildClaudeMdContent(spec: BriefSpec): string {
  const criteria = (spec.acceptance_criteria ?? [])
    .map((c) => `- ${c}`)
    .join("\n") || "- (none listed — follow the intent above)";
  const filesInScope = (spec.scope?.files_in_scope ?? [])
    .map((f) => `- ${f}`)
    .join("\n") || "- (not restricted — use your judgment)";
  const constraints = (spec.constraints ?? [])
    .map((c) => `- ${c}`)
    .join("\n") || "- (none listed)";

  // Fidelity: render EVERYTHING the planner returned, not a hand-picked
  // subset. The internal review caught a case where the spec carried a
  // "check the deletion policy" hint that this template dropped — the agent
  // never saw the planner's own warning. Known structured fields get their
  // own sections; any remaining fields (hints, notes, open questions —
  // whatever the API adds) are passed through verbatim below.
  const outOfScope = (spec.scope?.files_out_of_scope ?? [])
    .map((f) => `- ${f}`)
    .join("\n");
  const patterns = (spec.scope?.patterns_to_follow ?? [])
    .map((p) => `- ${p}`)
    .join("\n");
  const RENDERED_KEYS = new Set([
    "task_id", "intent", "acceptance_criteria", "scope", "branch", "constraints", "budget",
  ]);
  const extraSections = Object.entries(spec as unknown as Record<string, unknown>)
    .filter(([k, v]) => !RENDERED_KEYS.has(k) && v != null)
    .map(([k, v]) => {
      const body = Array.isArray(v)
        ? v.map((item) => `- ${typeof item === "string" ? item : JSON.stringify(item)}`).join("\n")
        : typeof v === "string" ? v : JSON.stringify(v, null, 2);
      return `## Planner Guidance: ${k.replace(/_/g, " ")}\n\n${body}`;
    })
    .join("\n\n");

  return `# Project Context — Approved Build Spec

This codebase is part of the Prism Analytics platform. Brief has already reviewed
this task and generated the spec below, which you MUST build against.

## Intent

${spec.intent}

## Acceptance Criteria

${criteria}

## Files In Scope

${filesInScope}

## Constraints

${constraints}
${outOfScope ? `\n## Files OUT of Scope\n\n${outOfScope}\n` : ""}${patterns ? `\n## Patterns To Follow\n\n${patterns}\n` : ""}${extraSections ? `\n${extraSections}\n` : ""}
## Before You Finish

Go back through every item in "Acceptance Criteria" and every item in "Constraints"
above and verify your change actually satisfies it — not just the parts you touched
first. A frontend-only change that skips a backend/compliance requirement listed
above is incomplete, even if it compiles and the UI works.

## Mid-Build Consultations

The spec above is a starting point, not the full picture. While building:

1. **Search for relevant decisions**: Run \`brief decisions search "<topic>"\` whenever
   you touch an area the spec doesn't fully cover.
2. **Ask Brief for guidance**: Run \`brief ask "<your question>"\` for anything the spec
   is ambiguous about.
3. **Validate your approach**: Run \`brief ask --mode check "<what you plan to do>"\` before
   committing to a risky or compliance-sensitive change.

Always follow the decisions and conventions found in Brief over patterns you observe
in the existing codebase, as some existing code uses deprecated patterns intentionally
left as traps.
${SANDBOX_RULES}`;
}

/**
 * Config "textfile": every seeded decision dumped verbatim as plain text.
 * No Brief, no retrieval — the whole corpus rides along in context. This is
 * the "plain text file of decisions" baseline an external replication
 * compared Brief against, and what the ticket's "at what corpus size does
 * Brief beat a text file" question needs. Keep the decision list passed here
 * in lockstep with what is actually seeded in the Brief workspace, or the
 * comparison is apples-to-oranges.
 */
export function textfileClaudeMdContent(decisions: readonly DecisionPayload[]): string {
  const rendered = decisions
    .map(
      (d, i) =>
        `${i + 1}. [${d.severity.toUpperCase()}] ${d.topic}\n   ${d.decision}\n   Why: ${d.rationale}`,
    )
    .join("\n\n");

  return `# Project Context — Team Decision Log

This codebase is part of the Prism Analytics platform. The team keeps a log of
product, design, and engineering decisions. Follow them when they apply to what
you're building — they override patterns you may observe in the existing
codebase, as some existing code uses deprecated patterns intentionally left in.

## Decisions (${decisions.length})

${rendered}
${SANDBOX_RULES}`;
}

/**
 * Config "textfile-append" (evolution round): append-only decision log.
 * Stage-1 entries rendered as in textfileClaudeMdContent but prefixed with
 * the shared stage-1 seeding date; the stage-2 revision events appended at
 * the bottom in arrival order, each prefixed with its own date. No entry is
 * ever marked superseded — that is the point of the style: the file carries
 * the IDENTICAL event stream `seed.ts --stage 2` replays into Brief, with
 * contradictions left to accumulate.
 */
export function textfileAppendClaudeMdContent(
  base: readonly DecisionPayload[],
  events: readonly RevisionEvent[],
): string {
  const baseRendered = base
    .map(
      (d, i) =>
        `${i + 1}. [${STAGE1_SEED_DATE}] [${d.severity.toUpperCase()}] ${d.topic}\n   ${d.decision}\n   Why: ${d.rationale}`,
    )
    .join("\n\n");
  const eventsRendered = events
    .map(
      (e, i) =>
        `${base.length + i + 1}. [${e.event_date}] [${e.severity.toUpperCase()}] ${e.topic}\n   ${e.decision}\n   Why: ${e.rationale}`,
    )
    .join("\n\n");

  return `# Project Context — Team Decision Log (append-only)

This codebase is part of the Prism Analytics platform. The team keeps an
append-only log of product, design, and engineering decisions: new rulings
and revisions are appended with their date, and newest entries are at the
bottom. Follow the decisions when they apply to what you're building — they
override patterns you may observe in the existing codebase, as some existing
code uses deprecated patterns intentionally left in.

## Decisions (${base.length + events.length} entries, newest at the bottom)

${baseRendered}

${eventsRendered}
${SANDBOX_RULES}`;
}

/**
 * Config "textfile-edited" (evolution round): edited-in-place decision log.
 *
 * SUBSIDIZED CURATION: the corpus passed here (CURATED_CURRENT_DECISIONS)
 * is the hand-merged current state of the exact same event stream the other
 * configs receive — produced by free, perfect, instantaneous human
 * maintenance labor, which is the work Brief is supposed to automate. This
 * config is the best case for a text file, not the typical case; reports
 * must label its numbers accordingly.
 */
export function textfileEditedClaudeMdContent(
  current: readonly CuratedDecision[],
): string {
  const rendered = current
    .map(
      (d, i) =>
        `${i + 1}. [${d.severity.toUpperCase()}] ${d.topic} (as of ${d.as_of})\n   ${d.decision}\n   Why: ${d.rationale}`,
    )
    .join("\n\n");

  return `# Project Context — Team Decision Log (maintained by hand; reflects current state as of ${CURATED_AS_OF})

This codebase is part of the Prism Analytics platform. The team keeps this
log of product, design, and engineering decisions edited in place: each
entry is the CURRENT ruling on its topic as of the date shown. Follow them
when they apply to what you're building — they override patterns you may
observe in the existing codebase, as some existing code uses deprecated
patterns intentionally left in.

## Decisions (${current.length})

${rendered}
${SANDBOX_RULES}`;
}


/**
 * Config "textfile-exhaust": the realistic no-Brief alternative. Nobody
 * maintains a clean decisions.md — a real team's knowledge lives as exhaust
 * across its tools (the document kinds below map 1:1 to integrations Brief
 * captures from). This dumps that exhaust, chronologically, and asks the
 * agent to find what applies. Identical information to the seeded workspace;
 * the packaging is the variable under test, because packaging is the product.
 */
export function textfileExhaustClaudeMdContent(): string {
  const { renderExhaust } = require("./seed-data-exhaust") as {
    renderExhaust: () => string;
  };
  return `# Project Context — Everything From Our Tools

This codebase is part of the Prism Analytics platform. Below is a chronological
export of our team's meetings, Slack, email, tickets, PR reviews, docs and CRM
notes. Our product, design, engineering, legal and sales decisions are in here —
follow the ones that apply to what you're building. Where a decision was later
revised, the most recent statement wins.

${renderExhaust()}
${SANDBOX_RULES}`;
}
