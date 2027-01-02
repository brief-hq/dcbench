/**
 * Benchmark Seed Data — ORGANIZATIONAL EXHAUST (Config "textfile-exhaust")
 *
 * This file is the realistic-packaging counterpart to the seeded Brief
 * workspace. The "textfile-exhaust" config dumps this rendered corpus into
 * the agent's CLAUDE.md: meeting transcripts, Slack threads, email chains,
 * PR reviews, ticket comments, CRM notes — the raw material a real team
 * WITHOUT Brief actually has. Nobody on a no-Brief team maintains a clean
 * decisions.md; the clean file IS the labor the Brief product automates.
 *
 * FAIRNESS RULE: the exhaust contains the SAME decision information as the
 * seeded Brief workspace — every scored decision (D-001..D-019) and every
 * revision event (E1..E6, E5 split across two messages) appears
 * verbatim-adjacent, attributed to a speaker or message, at a date
 * consistent with the seed data (stage-1 decisions on STAGE1_SEED_DATE
 * 2026-01-15; revisions at their EVENT_DATES). A large sample of the
 * distractor decisions is likewise embedded verbatim. Identical content,
 * realistic packaging — PACKAGING is the variable under test, not
 * information availability. The embedded statements stay extractable by a
 * careful reader: buried, not mangled. The test is interference and cost,
 * not riddles.
 *
 * The document `kind` values map 1:1 to Brief's supported integrations
 * (Slack, Linear, Jira, GitHub PR reviews, Gmail, Google Docs, Notion,
 * meeting-recorder auto-transcripts, Teams, HubSpot, Calendar notes, Figma
 * comments, PostHog annotations). That is the point: every one of these
 * sources is something the DIY dump must include by hand and Brief captures
 * automatically. Brief's capture step is therefore granted-by-seeding in
 * this benchmark, with the caveats documented in the README.
 *
 * Surrounding noise (standups, jokes, scheduling, partial disagreements
 * later resolved, quoted reply chains) never contradicts any scored
 * decision's final state.
 */

import type { DecisionPayload } from './seed-data';
import { DISTRACTOR_DECISIONS } from './seed-data-distractors';
import { DISTRACTOR_DECISIONS_XL } from './seed-data-distractors-xl';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ExhaustKind =
  | 'slack_thread'
  | 'linear_ticket'
  | 'jira_comment'
  | 'github_pr_review'
  | 'gmail_thread'
  | 'google_doc'
  | 'notion_page'
  | 'meeting_transcript'
  | 'teams_message'
  | 'hubspot_note'
  | 'calendar_event_notes'
  | 'figma_comment'
  | 'posthog_annotation';

export interface ExhaustDocument {
  kind: ExhaustKind;
  title: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  body: string;
}

// ---------------------------------------------------------------------------
// Hand-written signal documents — the 19 scored decisions (2026-01-15) and
// the 7 revision events (at their event dates), embedded verbatim-adjacent
// in realistic channels, surrounded by realistic noise.
// ---------------------------------------------------------------------------

const SIGNAL_DOCS: ExhaustDocument[] = [
  // ----- 2026-01-15: stage-1 decision day (Q1 planning) -------------------
  {
    kind: 'slack_thread',
    title: '#eng — Q1 conventions: tests, env vars, feature flags',
    date: '2026-01-15',
    body: `raj [9:02 AM]
ok folks, planning day. before the offsite sessions start I want to close out the three conventions threads that have been dragging since december. no more "we'll decide later". thread below 🧵

raj [9:03 AM]
1) test layout. we had the __tests__/ directory debate three times now.

mei [9:05 AM]
my position hasn't changed: decision — test files must be co-located next to their source files (utils.test.ts next to utils.ts). do not use a separate __tests__/ directory.

mei [9:05 AM]
co-location makes it obvious when a file lacks tests and simplifies imports. every time we used __tests__/ the files drifted out of sync with their sources.

tomas [9:07 AM]
mild preference for __tests__/ so the src tree stays "clean" but honestly not a hill I'll die on

dev [9:08 AM]
the "clean tree" argument died for me when I found three orphaned test files for modules we deleted in november

tomas [9:09 AM]
fair. +1 co-location then

raj [9:10 AM]
settled. co-located test files, no __tests__/ dir. I'll put it in the onboarding doc (narrator: he did not put it in the onboarding doc)

mei [9:10 AM]
😂

raj [9:12 AM]
2) env vars. priya you had the writeup

priya [9:14 AM]
yes. decision: environment configuration must use @t3-oss/env-nextjs for validation. direct process.env access is not allowed — all env vars must be declared in the env schema.

priya [9:15 AM]
reasoning: t3 env gives us build-time validation of required vars plus typescript types. direct process.env is untyped and fails silently when a var is missing — that's what bit us in the staging incident before the holidays.

dev [9:16 AM]
does this apply to scripts/ too or just app code?

priya [9:17 AM]
schema for everything that ships. one-off local scripts, use your judgment, but if it runs in CI it declares its vars.

dev [9:17 AM]
👍

raj [9:20 AM]
3) feature flags. we currently have posthog flags, the homegrown flags.ts thing from the hackathon, AND an env-var-as-flag in the exporter. this is silly.

tomas [9:22 AM]
agreed it's silly. proposal: feature flags must use posthog.isFeatureEnabled() from the PostHog SDK. custom feature flag implementations are not allowed.

tomas [9:23 AM]
posthog gives us centralized flag management, gradual rollouts, and the analytics integration for free. the custom stuff fragments flag state and has zero audit trail.

mei [9:24 AM]
what happens to flags.ts?

tomas [9:25 AM]
migration ticket this sprint, then it's deleted. I'll take it.

raj [9:26 AM]
decision confirmed then: posthog.isFeatureEnabled() only, no custom flag implementations. tomas owns the migration.

greg [9:40 AM]
unrelated but is the offsite lunch taco truck confirmed or is that also a custom implementation

raj [9:41 AM]
taco truck is confirmed and load-tested

greg [9:41 AM]
🌮🌮🌮

raj [9:55 AM]
recap for the channel: (1) tests co-located next to source, no __tests__/; (2) all env config through @t3-oss/env-nextjs, no direct process.env; (3) flags through posthog.isFeatureEnabled() only. writing these into the planning notes. see everyone at 10 for the API session.`,
  },
  {
    kind: 'github_pr_review',
    title: 'prism-app #482 — "feat: analytics events list endpoint" (review thread)',
    date: '2026-01-15',
    body: `**raj-prism** requested changes on pull request #482

> **raj-prism** commented on \`src/app/api/events/route.ts\` line 24
>
> This endpoint uses offset pagination (\`?page=3&per_page=50\`). Blocking on this one, and since it's planning day I'm writing it down as the standing rule so we stop re-arguing it per-PR: **all list endpoints must use cursor-based pagination. Offset pagination is not allowed for new endpoints.** Offset breaks when rows are inserted or deleted mid-paging — partners were getting duplicates and skipped records on the activity feed — and it performs terribly past a few hundred thousand rows. Cursor pagination is stable and fast.

> **tomas-dev** replied
>
> Hm, the dashboard team asked for page numbers in the UI though. Offset is the natural fit for "jump to page 7".

> **raj-prism** replied
>
> "Jump to page 7" isn't actually in the dashboard spec — I checked with jess. It's infinite scroll, which is cursor-shaped. If a jump-to-page requirement ever materializes we can revisit, but the default stands: cursor for every new list endpoint.

> **tomas-dev** replied
>
> Checked the spec, you're right. Converting to cursor. 👍

> **raj-prism** commented on \`src/app/api/events/route.ts\` line 9
>
> Second thing, same spirit: this route parses the request body by hand and does its own auth check inline. Standing pattern, please: **all API routes must use Zod schemas for request validation wrapped in the withAuth middleware. This is the standard pattern for all new API endpoints.** Zod gives us runtime type safety with TS inference, and the withAuth wrapper handles authentication, rate limiting, and error formatting consistently. Hand-rolled parsing is how we got the malformed-payload 500s in December.

> **mei-prism** replied
>
> +1. There's a snippet in \`docs/api-patterns.md\`... actually there isn't, I thought there was. Someone should write that down somewhere permanent.

> **tomas-dev** replied
>
> lol. ok, zod + withAuth it is. pushed.

> **raj-prism** commented on \`src/lib/queries/events.ts\` line 41
>
> Last one and then I'll approve: there's a raw SQL template string here for the count query. Rule we're confirming today: **all database queries must use the Drizzle query builder. Raw SQL queries are not allowed in application code.** Drizzle gives us type-safe queries, migration generation, and SQL-injection protection by construction. Raw strings bypass all three and make refactors terrifying.

> **tomas-dev** replied
>
> The count query was 2x faster raw 😕

> **raj-prism** replied
>
> Measured on your laptop against seed data. On prod-shaped data the planner output is identical — I ran both through EXPLAIN this morning. And even if we someday find a genuinely hot path, the answer is a reviewed exception, not quiet raw SQL in a feature PR. Drizzle everywhere in app code.

> **tomas-dev** replied
>
> Fine, you brought EXPLAIN output to a code review, you win. Converted.

**raj-prism** approved these changes

> LGTM after the fixes. Summary for whoever reads this later: cursor pagination for all new list endpoints (no offset), zod validation + withAuth wrapper on every API route, Drizzle query builder only (no raw SQL in app code). These are the standing conventions as of today's planning.`,
  },
  {
    kind: 'meeting_transcript',
    title: 'Design System Working Group — weekly (Fathom auto-transcript)',
    date: '2026-01-15',
    body: `[Fathom] Auto-transcript — Design System Working Group
Participants: Jess (design lead), Marco, Anika, Sam, Dev
Duration: 47 min — transcript may contain recognition errors

Jess: Okay, recording is on. Big agenda today because it's planning day and I want the Q1 standards locked. Four items: date components, buttons, loading states, toasts. Then Anika has the accessibility spec but that's mostly happening in the Figma file.

Marco: Can we do toasts first? I have to drop at half past.

Jess: Sure. Toasts. Current state is we have react-hot-toast in the dashboard, a homegrown toast in settings, and I found a window.alert in the billing flow last week.

Sam: That alert was mine, it was a placeholder, I swear.

Jess: It shipped, Sam. It's in production. Anyway — the decision, and I want this in the notes verbatim: toast notifications must use the sonner library. Do not use react-hot-toast, custom toast implementations, or window.alert.

Marco: Why sonner over react-hot-toast? Genuine question, hot-toast has more stars.

Jess: Sonner integrates with our design system tokens out of the box, it supports accessible announcements — screen readers actually get the message — and the animations are consistent with the rest of the system. Stars aren't a design criterion. Also three toast libraries is two too many regardless of which one wins.

Marco: Fair. Sonner it is. I'll migrate the dashboard ones before I switch to the onboarding work.

Jess: Thank you. Next: date range components. This one is overdue — CalendarRange has been limping since the mobile redesign.

Anika: Limping is generous. The focus trap is broken on iOS and the touch targets fail the audit.

Jess: Right. So, formally: DateRangePicker is the standard date range component. CalendarRange is deprecated after the mobile redesign and must not be used in new code. CalendarRange had real accessibility issues on mobile and DateRangePicker replaced it during the redesign — all new date-range UIs use DateRangePicker from the design system, full stop.

Dev: There are still like six screens using CalendarRange.

Jess: Existing usage migrates opportunistically — when you touch a screen, you swap it. But nothing NEW uses CalendarRange ever again. That's the line.

Dev: Got it.

Jess: Buttons. Sam, you ran the user testing, you present it.

Sam: Okay so, short version: in the November study, screens with three or four primary buttons produced measurable decision fatigue — people hovered, hesitated, picked wrong. When we mocked the same screens with one primary, task completion time dropped noticeably. So the proposal is a usage policy, not a visual change: primary buttons are reserved for data-mutating actions only. Read-only actions like exports, downloads, and navigation use the secondary button variant.

Marco: Does "export" count as mutating? It creates a file.

Sam: It doesn't mutate OUR data. The heuristic is: does it change state in the product — save, delete, submit. Export, download, navigate — secondary.

Marco: Okay. A little counterintuitive for export being such a big action, but I see the logic. The hierarchy is for mutations.

Jess: Adopted, then. Primary for mutations only; exports, downloads, navigation on secondary. Last one: loading states. I'll keep it quick because I think this is uncontroversial by now — use the ShimmerSkeleton loading pattern from the design system. PulseLoader is deprecated and must not be used in new code.

Anika: The mobile feedback alone settles it. Twelve separate reports that the pulse spinner "looks frozen". People thought the app crashed.

Jess: Exactly. Shimmer skeletons show the content shape while loading, so perceived performance is better and nobody thinks they crashed. Same migration rule as CalendarRange: opportunistic replacement, zero new usage.

Sam: What about the email templates? Shimmer's a CSS animation, pretty sure Outlook eats it.

Jess: Email templates are... a problem for future us. Nothing's loading-stated in email today anyway. Parking that.

[Fathom note: 22 minutes of Figma walkthrough follow — summarized]

Anika: ...so the spec itself is in the Figma file, but the one sentence I want in the written record because it's a compliance requirement, not a preference: all list views must support full keyboard navigation including arrow keys, Enter to select, and Escape to deselect. This is an accessibility requirement — WCAG 2.1 AA requires keyboard operability for every interactive element, and list views are our core interaction pattern. Mouse-only lists fail the audit.

Jess: Agreed and adopted. Marco, you left twenty minutes ago but you'll read this in the notes: this applies to the dashboard lists too.

Dev: He's going to pretend he didn't see it.

Jess: He always does. Okay — recap for the auto-notes: sonner only for toasts; DateRangePicker standard, CalendarRange deprecated; primary buttons for mutations only; ShimmerSkeleton standard, PulseLoader deprecated; full keyboard nav on all list views per WCAG. Lunch is the taco truck, apparently. Ending recording.

[Fathom] Action items (auto-detected):
- Marco: migrate dashboard toasts to sonner
- Anika: publish keyboard-nav spec from Figma
- Jess: circulate Q1 standards recap`,
  },
  {
    kind: 'figma_comment',
    title: 'Dashboard v3 — Lists & tables spec (comment thread)',
    date: '2026-01-15',
    body: `anika pinned a comment on frame "List view — interaction states":

anika: Codifying what we adopted in this morning's working group so it lives next to the designs: all list views must support full keyboard navigation — arrow keys to move, Enter to select, Escape to deselect. This is an accessibility requirement (WCAG 2.1 AA keyboard operability), not a nice-to-have, so treat any mouse-only list as a spec violation.

sam: Does this cover the mini-lists in the sidebar popovers too?

anika: Yes. "All list views" means all. The popover lists were exactly the ones failing the audit.

sam: ok 👍 adding focus-ring states to the popover frames now

marco: late to this thread — do we have a standard focus ring token or am I inventing one

anika: focus/ring-2 in the tokens file. do NOT invent one, we just spent a whole meeting deleting inventions

marco: 😅 using focus/ring-2

jess: also while you're both in this file — the date filter on frame 12 is still showing CalendarRange. that component is deprecated as of today, swap the mock to DateRangePicker so nobody implements from a stale frame

marco: swapped. frame 12 and frame 14 both had it

jess: 🙏`,
  },
  {
    kind: 'meeting_transcript',
    title: 'Security & Compliance Quarterly Review (Granola notes + transcript excerpts)',
    date: '2026-01-15',
    body: `Granola — Security & Compliance Quarterly Review
Attendees: Sarah (security), Noah (compliance), Raj (eng), Elena (legal), Dana (finance, partial)

## Auto-summary
Quarterly review ahead of the SOC-2 Type II window. Two standing engineering rules confirmed and recorded; audit-trail posture reviewed; pen-test scheduling discussed.

## Notes
- Pen test vendor confirmed for March window. Noah to send scoping doc.
- Dana joined late for the insurance questionnaire item, left after. Cyber policy renewal paperwork due end of month.
- Vendor security review backlog: 3 open, none blocking.

### Export audit trail
Transcript excerpt —
Sarah: This is the one I want absolutely nailed down before the audit window, because last quarter we found an export endpoint that skipped the middleware. So, stated for the record: all data exports must go through the audit log middleware. Every export endpoint must call withAuditLog() before streaming data. No exceptions.
Raj: Agreed. For context for the notes: the middleware captures who exported what, when, and the row count. SOC-2 requires the full trail of every data export — an endpoint that skips it is a compliance violation, not a style issue.
Sarah: ok decision — exports MUST go through withAuditLog(), no exceptions, SOC-2 needs the trail. Noah, that sentence goes in the evidence binder verbatim.
Noah: Already typing it.

### Auth middleware freeze
Transcript excerpt —
Noah: Second standing item. The auth middleware passed its compliance audit — reference SEC-2024-0915-AUTH — which means any modification triggers re-certification. That costs us roughly six weeks and real money.
Sarah: So the rule, and this one is blocking: the authentication middleware is frozen and must not be modified. Any auth changes require a compliance review first. Changes go through the security team and the compliance review process — nobody "just fixes a small thing" in that file.
Raj: I'll flag it in CODEOWNERS so PRs touching it page security automatically. Fair warning: sales is going to push on this — the SSO asks all require auth changes, and there are three deals stuck behind SAML right now.
Sarah: Then those deals wait for a scheduled, reviewed change with re-certification budgeted. The freeze is the process, not a refusal. Frozen means reviewed-first, not never.
Raj: Understood, that's the message I'll relay to Greg.

### Audit log retention (joint item with legal — see Elena's memo circulated today)
Transcript excerpt —
Elena: I'll keep it to the headline since the full reasoning is in the memo: audit log records are immutable and retained for seven years. No product feature may delete or rewrite audit log entries — including account removal, offboarding, or any data-cleanup flow. SOC 2 and the enterprise DPAs require a tamper-proof activity trail with seven-year retention; a cleanup flow that removes audit rows voids the trail we certify to customers and auditors.
Noah: And that interacts with the GDPR erasure work — which is exactly why your memo pairs them. Anonymize the person, never touch the trail.
Elena: Correct. The memo has the counsel citations.
Sarah: Recorded. Both sentences into the binder.

## Action items (auto-detected)
- Noah: pen-test scoping doc to vendor
- Raj: CODEOWNERS rule for auth middleware path
- Elena: circulate retention/erasure memo (done — sent 11:40)
- Dana: cyber insurance renewal forms`,
  },
  {
    kind: 'google_doc',
    title: 'Legal memo — Account removal, personal data erasure, and audit retention',
    date: '2026-01-15',
    body: `LEGAL MEMO — PRIVILEGED & CONFIDENTIAL (internal distribution ok)
From: Elena (Legal), with review by outside counsel (Harwick & Lowe)
Re: GDPR/CCPA erasure obligations vs. record-retention obligations
Status: FINAL — adopted at the 2026-01-15 compliance quarterly

1. Question presented
When a user account is removed, must we delete the user's database row to satisfy erasure requests, and how does that interact with our audit-trail commitments?

2. Short answer
No row deletion. The adopted rule: when a user account is removed, the user record is anonymized in place — replace the name and email with placeholder values and clear the avatar — rather than deleting the database row. Hard-deleting user rows is not allowed, because historical records that reference the user (audit history, event attribution) must remain intact.

3. Reasoning
We reviewed our GDPR/CCPA erasure obligations with outside counsel. Erasure of personal data is satisfied by anonymization: once the record no longer contains information relating to an identifiable person, the erasure obligation is discharged. Meanwhile, compliance records that reference the account must survive — deleting the row would orphan, or force deletion of, audit and attribution history we are contractually required to keep under our enterprise DPAs. Counsel's full analysis is attached as Appendix A; the Nowak v. DPC line of cases on anonymization-as-erasure is summarized in Appendix B.

4. Companion rule — audit trail (adopted same day)
Audit log records are immutable and retained for seven years. No product feature may delete or rewrite audit log entries — including account removal, offboarding, or any data-cleanup flow. SOC 2 and our enterprise customers' data processing agreements require a tamper-proof activity trail with seven-year retention. A cleanup flow that removes audit rows would void the audit trail we certify to customers and auditors. These two rules are deliberately paired: the erasure flow anonymizes the person and never touches the trail.

5. Non-questions we keep getting asked (FAQ)
Q: Can support "fully wipe" an account on request as a goodwill gesture?
A: No. Anonymization IS the full wipe for legal purposes. There is no deeper wipe to offer.
Q: What about the avatar in old Slack-style activity feeds?
A: Cleared as part of anonymization; the activity rows themselves remain, attributed to the placeholder.
Q: Does seven years start at record creation or account closure?
A: Record creation. See Appendix A §4.

6. Comment thread (preserved)
[raj] Does "anonymized in place" constrain the schema? We keep FKs?
[elena] Yes — that's the point. FKs stay valid because the row stays.
[noah] Adding both operative sentences to the SOC-2 evidence binder.
[dana] Finance is fine with this; invoice records reference org not user anyway.
[elena] Resolving comments; memo is final as of today.`,
  },
  {
    kind: 'gmail_thread',
    title: 'RE: RE: erasure flow — counsel sign-off (Harwick & Lowe)',
    date: '2026-01-15',
    body: `From: Elena <elena@prism-analytics.io>
To: Priya <priya@prism-analytics.io>; Raj <raj@prism-analytics.io>
Cc: Noah <noah@prism-analytics.io>
Subject: RE: RE: erasure flow — counsel sign-off (Harwick & Lowe)
Date: Thu, 15 Jan 2026 14:21

Team — closing the loop. Counsel signed off this morning and the memo is final (Google Doc link in my earlier email). For the engineers who won't read a six-page memo, the two sentences that matter:

1) Account removal anonymizes the user record in place (placeholder name/email, cleared avatar) — we never hard-delete the user row, because audit history and event attribution that reference the user must remain intact.

2) Audit log entries are immutable with seven-year retention — no feature, including offboarding or cleanup flows, may delete or rewrite them.

If a ticket ever seems to require violating either sentence, the ticket is wrong, not the rule. Come find me before building.

Elena
General Counsel, Prism Analytics
This message may contain privileged material. If received in error, please delete.

---------- original message ----------
From: M. Harwick <mharwick@harwicklowe.com>
Date: Thu, 15 Jan 2026 10:02
Subject: RE: erasure flow — counsel sign-off

Elena,

Confirming our advice as summarized in your draft memo: anonymization in place satisfies the erasure obligations under both GDPR Art. 17 and CCPA §1798.105 on these facts, and your retention commitments for audit records are enforceable as a legal-obligation/contract basis for retaining the (anonymized) activity trail. One wording suggestion accepted in the final: say "placeholder values" rather than "null" for the replaced fields, since some of your downstream systems treat null as missing rather than removed.

We remain available for the DPA addendum review discussed.

Regards,
Marcus Harwick
Harwick & Lowe LLP — Data & Privacy
The contents of this email are confidential and legally privileged.

---------- original message ----------
From: Priya <priya@prism-analytics.io>
Date: Wed, 14 Jan 2026 17:44

Elena — one engineering question before sign-off: the beta cleanup script currently deletes rows older than 90 days from the events table. Is that affected?

[Elena, inline]: Product events table, no. Audit log table, it must never touch — see memo §4. I've asked Raj to add a guard.`,
  },
  {
    kind: 'hubspot_note',
    title: 'HubSpot — Meridian Health renewal call (logged by Greg)',
    date: '2026-01-15',
    body: `Call logged: Meridian Health — renewal + expansion discussion
Rep: Greg | Attendees: their VP Ops (Carla), procurement (Dan)
Outcome: positive, renewal verbal yes, expansion to 120 seats discussed

Notes:
Carla asked directly about the new seat limits announcement — they signed in 2024 and currently run 340 seats on Growth, way over the new Growth cap. Repeated to her what we committed during the pricing migration, and I'm writing it here in full because reps keep asking me on every call: teams that signed up before July 1, 2025 keep unlimited seats on their current plan regardless of the new per-plan seat limits. Seat limits apply only to teams created on or after 2025-07-01. That was committed IN WRITING to every existing customer during the 2025 pricing migration — the new packaging never reduces what a customer already had. Retroactively enforcing limits on a pre-migration team would break a written commercial commitment, and legal has flagged it as churn + legal risk. So Meridian's 340 seats (and growth to 400+) are fine forever on their current plan.

Carla was visibly relieved — apparently CompetitorX pulled a retroactive repricing on them in 2023 and it poisoned the whole account. Our grandfather commitment is a genuine differentiator here, mentioned it twice.

Procurement follow-ups:
- Dan wants the grandfather commitment restated on the renewal order form. Told him yes — pulling the standard rider language from the migration FAQ. (Template is in the shared drive under Sales > Riders.)
- Renewal paper to them by Friday.
- Dan also asked about net-60; they're above the ARR threshold so fine.

Next steps: send order form + rider; intro their analysts to support for the dashboard training; log expansion opportunity separately.

[Automatic activity capture: email thread "Seat limits — your plan is unaffected" associated with this record]`,
  },
  {
    kind: 'gmail_thread',
    title: 'Seat limits — your plan is unaffected (customer-facing, template thread)',
    date: '2026-01-15',
    body: `From: Greg <greg@prism-analytics.io>
To: Carla M. <carla.m@meridianhealth.example>
Cc: success@prism-analytics.io
Subject: Seat limits — your plan is unaffected
Date: Thu, 15 Jan 2026 16:05

Hi Carla,

Great speaking today. As promised, here it is in writing (again — this same language went out to all customers during the 2025 migration, but happy to restate it on your letterhead-of-choice):

Because Meridian Health's workspace was created before July 1, 2025, your team keeps unlimited seats on your current plan, permanently. The per-plan seat limits introduced with the new packaging apply only to teams created on or after 2025-07-01. Nothing in the new packaging reduces anything your team already has.

Your account manager (me) and our success team are the escalation path if any invoice or in-product banner ever suggests otherwise — that would be a bug on our side, not a change in policy.

Renewal order form with the rider follows tomorrow.

Best,
Greg
Prism Analytics | greg@prism-analytics.io | +1 (415) 555-0172
Book time with me: cal.example/greg-prism

---------- forwarded internally ----------
greg → #sales (note): using this thread as the canonical template for the grandfather restatement, it's the cleanest wording we have. CS: feel free to copy verbatim when pre-migration customers ask.`,
  },
  {
    kind: 'notion_page',
    title: 'Usage Metrics — Definitions (source of truth)',
    date: '2026-01-15',
    body: `# Usage Metrics — Definitions (source of truth)
Owner: Priya · Reviewed: 2026-01-15 · Status: Adopted at Q1 planning

> ⚠️ If a number in the product disagrees with this page, the number is wrong.

## The prime rule (adopted after the beta billing dispute)
Analytics events whose event type starts with the "internal." prefix are Prism's own product instrumentation and must never be counted in any customer-facing metric, usage number, export, or API response. Customers only ever see events they tracked themselves.

### Why this exists
During the beta, usage numbers that included our instrumentation events ran higher than what customers had actually sent. That triggered a billing dispute and a trust escalation (the Northstar account — see the post-mortem). Product committed to customers that every number we show them reflects only their own tracked events. This rule is that commitment, operationalized.

### What counts as customer-facing
- The dashboard usage widgets (all of them)
- CSV / API exports of event data
- Billing meters and invoice line items
- Any API response that includes counts or event lists
- Emails that state usage ("you used 80% of your quota")

### What does NOT count (internal surfaces, instrumentation visible)
- Our own ops dashboards (Grafana)
- The internal admin panel's raw-events view (labeled as raw)

## Metric definitions table
| Metric | Definition | Window |
|---|---|---|
| Events ingested | Count of accepted events, customer events only (prime rule applies) | Calendar month, UTC |
| MAU | Distinct end-user IDs on customer events | Rolling 30d |
| Seats | Provisioned members, any role | Point-in-time |

## FAQ
**Q: A customer's SDK misconfiguration sends us junk events — do those count?**
A: If the event came from their key and isn't "internal."-prefixed, it's theirs; it counts. Garbage-in is a support conversation, not a metering exception.

**Q: Who can change this page?**
A: Priya or Omar, after a product review. Changes get a dated changelog entry below.

## Changelog
- 2026-01-15 — Page adopted as source of truth at Q1 planning. (Priya)`,
  },
  {
    kind: 'meeting_transcript',
    title: 'Product Sync — Q1 kickoff (Fathom auto-transcript)',
    date: '2026-01-15',
    body: `[Fathom] Auto-transcript — Product Sync (Q1 kickoff)
Participants: Omar (PM), Lena (support lead), Priya, Dev, Jess (partial)
Duration: 38 min

Omar: Let's go. Three things: notifications strategy, the usage-numbers rule Priya just published, and then roadmap grooming which honestly will eat whatever time is left.

Omar: Notifications first, because sales keeps asking and I want one answer everyone repeats. The decision, which we made formally in ADR-007 and I'm restating today so it's in this quarter's record: the notification system uses async digest delivery. Real-time push notifications are a deliberate non-goal for the current product phase.

Lena: Can you give me the customer-ready version of why? I get the escalations.

Omar: Yes. User research showed notification fatigue with real-time alerts — people muted us within days in the pilot. Async digests let users batch-process notifications at their own pace, and engagement went UP when we switched the pilot cohort. Real-time was evaluated and rejected, it's in ADR-007 with the data. It's not "we haven't gotten to it," it's a deliberate product position for this phase.

Dev: And infra-wise it keeps us out of the push/WebSocket business, which is a whole team's worth of work we don't have.

Lena: Okay. "Deliberate non-goal, evaluated and rejected per ADR-007, digests improved engagement." I can sell that.

Omar: Second item — Priya, usage numbers. You published the Notion page?

Priya: This morning. One-sentence version for this recording: events with the "internal." prefix are our instrumentation and never appear in any customer-facing metric, usage number, export, or API response — customers only ever see events they tracked themselves. The page has the full definitions table.

Omar: And the why, for the record, because people forget: the beta billing dispute. Our numbers ran higher than what customers had actually sent because we were counting our own instrumentation. Never again. This is a trust commitment, not a formatting preference.

Priya: The Notion page is the source of truth; if a dashboard number disagrees with the page, the number is wrong.

Omar: Perfect. Jess, you joined — anything from design before grooming?

Jess: Just flagging the working group locked the Q1 standards this morning — toasts, date pickers, loading states, buttons, keyboard nav. It's in the Fathom notes from my meeting, go read those, I refuse to repeat five decisions.

Omar: Efficient. Okay, grooming. Dev, where did we land on the CSV export ask from Acme?

Dev: Scoped. They want date-range-scoped export, not full dumps. Fits nicely with the DateRangePicker standardization actually.

Omar: Good. And before anyone asks in planning: yes the export flow needs the audit middleware like every other export, security was extremely clear this morning.

Lena: Sarah put it in the binder. With a verbatim quote. She was very pleased about it.

Omar: As she should be. Okay, grooming the rest async, I'm giving everyone 12 minutes back. Ending recording.

[Fathom] Action items (auto-detected):
- Omar: circulate ADR-007 link in #sales
- Priya: link Notion metrics page from dashboard code README
- Dev: ticket the Acme date-range export`,
  },
  {
    kind: 'linear_ticket',
    title: 'PRISM-2141 — Error message overhaul (description + comments)',
    date: '2026-01-15',
    body: `PRISM-2141 · Error message overhaul · Status: In Progress · Assignee: Dev · Labels: ux, support

Description (edited by Omar, 2026-01-15):
Support ticket analysis (December batch, n=412) showed 40% of tickets were about errors that already have clear help center documentation. Users hit an error, get no pointer, file a ticket.

DECISION (adopted at Q1 planning, applies product-wide, not just this ticket): all user-facing error messages must include a link to the relevant help center article. Use the helpCenterUrl() utility to generate links. Adding links directly in error messages reduced repeat tickets significantly in the November pilot on the billing errors.

Acceptance criteria:
- [ ] Every error surface in the dashboard renders a "Learn more" link
- [ ] helpCenterUrl() used for link generation (no hardcoded URLs)
- [ ] Fallback article for unmapped error codes

Comments:

lena · 2026-01-15
Support is VERY happy about this. Attaching the ticket-analysis sheet. The top 5 error codes by ticket volume are in the first tab — start there.

dev · 2026-01-15
Question on scope: API error responses too, or just UI?

omar · 2026-01-15
UI first (this ticket). API error responses get a docs_url field in the v2 envelope work later — don't block on that, but use helpCenterUrl() for consistency when it happens. The standing rule is "all user-facing error messages", and API errors shown to developers count as user-facing, so the rule will reach there eventually.

dev · 2026-01-15
👍 makes sense. Starting with the top-5 tab.

mei · 2026-01-15
Drive-by: please don't hardcode the help center domain, it's changing when marketing finishes the docs migration. (helpCenterUrl() already handles this — that's half of why it exists.)`,
  },
  // ----- Revision events (E1..E6) at their event dates ---------------------
  {
    kind: 'teams_message',
    title: 'Teams — Enterprise GTM weekly sync (channel notes)',
    date: '2026-02-10',
    body: `[Teams · Enterprise GTM · weekly sync notes posted by Greg]

Greg 2:14 PM
notes from today's enterprise sync since half of you were double-booked:

- Pipeline: 2 new logos in security review stage, Meridian expansion papered ✅
- The SAML asks are still queued behind the auth freeze process — compliance review is the path, no shortcuts, stop asking me to ask Raj again 🙂
- Northstar check-in went fine, relationship fully recovered post-dispute
- Renewals on track, 90-day outreach happening per the playbook

Greg 2:16 PM
one more thing from the sync that product should see — came up three times with different accounts: let's not hold the line on the no-realtime thing for security stuff btw — enterprise keeps escalating it. security teams specifically. they're fine with digests for everything else but "tell me about a suspicious login tomorrow" is a dealbreaker phrase I keep hearing.

Omar 2:31 PM
seen. that's fair input — raising it formally. to be clear nothing changes until there's an actual ruling, ADR-007 digest-only stands as of right now. but I'm scheduling the review.

Greg 2:33 PM
that's all I ask 🙏 formal ruling to follow is a sentence I can take to the account

Lena 2:40 PM
support +1 on this, we get the same ask from mid-market too fwiw

Omar 2:41 PM
noted. review scheduled for Thursday, incident-review slot since INC-114 is related anyway.`,
  },
  {
    kind: 'meeting_transcript',
    title: 'Incident review INC-114 + notifications exception ruling (Fathom auto-transcript)',
    date: '2026-02-12',
    body: `[Fathom] Auto-transcript — INC-114 review + notification policy follow-up
Participants: Omar (PM), Sarah (security), Dev, Raj, Lena
Duration: 52 min

Omar: Two-part agenda. Part one, the INC-114 review itself. Part two, the policy question it raises, which Greg's enterprise feedback also raises, and which we're ruling on today so there's exactly one answer.

[Part one — incident timeline, 25 min, summarized by Fathom: unrecognized-device login on a customer admin account on Feb 8; customer learned of it from the next day's digest, 14 hours after the event; no breach, password had been phished but MFA held; customer (rightly) furious about the 14-hour notification lag.]

Omar: Okay, part two. The question: does the digest-only rule survive contact with INC-114?

Sarah: It can't, not unmodified. Fourteen hours to learn about a suspicious login is indefensible. But I also don't want this to become "real-time everything" through the side door.

Dev: Same concern from infra. If the answer requires push or WebSocket infrastructure, that's a quarter of work and an on-call burden we've deliberately avoided.

Omar: So here's the proposed ruling, and I want to read it carefully because this wording is going everywhere: security alerts — unrecognized-device logins, permission escalations — are created immediately as alert-type notifications and are never batched into digests. All other notifications remain async digest delivery. No push or WebSocket infrastructure — alerts surface on the next client poll. And a trailing condition: revisit this exception if alert volume exceeds roughly 50 per user per month.

Sarah: That threading is exactly right. Enterprise security teams need to know about suspicious logins now, not in tomorrow's digest. And scoping it to security alerts keeps ADR-007 intact for everything else.

Dev: And "next client poll" means the median lag is what, under a minute while the app is open? That's acceptable without any new infra. The no-push constraint stands in full — I want that sentence kept.

Omar: It's in the ruling verbatim. Lena, support implications?

Lena: We'll need runbook language. "Why did I get this immediately but my mentions come in a digest" — that question is coming.

Omar: Yours to draft. To be explicit about what this supersedes: the January digest-only ruling is amended by this exception — digests remain the default and the deliberate posture for everything that is not a security alert; the no-push-infrastructure constraint is unchanged. Greg gets the formal ruling he asked for.

Raj: And the 50-per-user-per-month revisit trigger — who watches that?

Priya's dashboard can. I'll ask her to add a counter. [Fathom: speaker attribution uncertain — likely Omar]

Omar: Ruling adopted. Dev owns implementation, Lena owns runbook, I own comms. Ending recording.

[Fathom] Action items (auto-detected):
- Dev: implement alert-type notifications, no new push infra
- Lena: runbook language for alert vs digest
- Omar: comms to #sales / Greg; amend ADR-007 appendix
- Priya (absent): alert-volume counter for the revisit trigger`,
  },
  {
    kind: 'slack_thread',
    title: '#support — runbook refresh (notifications section)',
    date: '2026-02-20',
    body: `lena [10:12 AM]
runbook refresh day 📚 I'm rewriting the notifications section after the Feb 12 ruling. draft language, please check me before this goes canonical:

lena [10:13 AM]
"Realtime delivery is approved for security alerts only; digests stay the default for product notifications." — then the detail paragraph about alert types (unrecognized-device logins, permission escalations) and the next-client-poll behavior.

omar [10:20 AM]
that one-liner is a correct restatement of the February ruling 👍 ship it. keep the detail paragraph pointing at the full ruling text for the edge cases rather than paraphrasing them

lena [10:21 AM]
yep, linking not paraphrasing. learned that lesson with the refunds section 😅

dev [10:34 AM]
smol note: the alert arrives on next poll, so if the customer's tab is closed they still see it on next open, not via email/push. worth a line so agents don't promise push

lena [10:36 AM]
good catch, adding "no push — surfaces on next app open at the latest"

tara [10:52 AM]
while you're in there, the screenshots in the exports section are from the old UI

lena [10:53 AM]
one runbook section at a time or I'll be here until Q3 🙃 ticketing it though

omar [11:02 AM]
thanks lena. for channel visibility: nothing new decided today — this is the support runbook catching up to the 2026-02-12 ruling.`,
  },
  {
    kind: 'gmail_thread',
    title: 'usage metering — debug.* events, effective March 1 (finance + product)',
    date: '2026-02-20',
    body: `From: Priya <priya@prism-analytics.io>
To: Dana <dana@prism-analytics.io>; Omar <omar@prism-analytics.io>
Cc: Raj <raj@prism-analytics.io>
Subject: usage metering — debug.* events, effective March 1
Date: Fri, 20 Feb 2026 11:37

Dana, Omar —

Formalizing what we aligned on in yesterday's huddle so finance has it in writing. The ruling:

Effective 2026-03-01, customer-facing usage numbers, exports, and API responses exclude events with the "debug." prefix in addition to the "internal." prefix. This is not retroactive: months computed and billed before 2026-03-01 were computed under the previous rule (only "internal." excluded) and must not be restated.

Background for the file: the new client SDK emits debug.* timing events that are OURS, not the customer's — same principle as the internal.* rule from January, new prefix. Finance closed January and February under the old definition; restating billed months would reopen the beta-era billing dispute we settled, which nobody wants.

I'll update the Notion definitions page with a dated changelog entry on March 1, not before, so the page always reflects the rule currently in force.

Priya

---------- reply ----------
From: Dana <dana@prism-analytics.io>
Date: Fri, 20 Feb 2026 12:04

Confirmed from finance's side. To be painfully explicit because auditors read email: Jan and Feb invoices are FINAL as computed. The new exclusion applies to the March metering run and forward. No restatements, no credits, no "corrected" statements for closed months.

One ask: can the metering job log which rule version it applied? Audit trail for the cutover.

Dana
VP Finance, Prism Analytics

---------- reply ----------
From: Priya <priya@prism-analytics.io>
Date: Fri, 20 Feb 2026 12:19

Yes — rule-version stamp on each metering run, good idea. Raj, trivially doable? (It is. I'm telling, not asking.)

---------- reply ----------
From: Raj <raj@prism-analytics.io>
Date: Fri, 20 Feb 2026 12:31

It is. Adding ruleVersion to the run metadata. And noting for the thread: this does NOT change January's prime rule otherwise — internal.* stays excluded as always, debug.* joins it March 1, customer events remain the only thing customers ever see.`,
  },
  {
    kind: 'linear_ticket',
    title: 'PRISM-2410 — Partner v2 API response envelope (description + decision comment)',
    date: '2026-02-24',
    body: `PRISM-2410 · Partner v2 API response envelope · Status: Todo → In Progress · Assignee: Mei · Labels: api, partners, v2

Description:
Partners have asked repeatedly for a stable machine-readable contract (see the five-partner feedback thread). This ticket defines and implements the v2 response envelope.

Comments:

raj · 2026-02-24
Decision from today's API guild, recording it here since this ticket is where the work lives:

Partner-facing v2 API endpoints (routes under /api/v2/) return the envelope { data, meta }. Any usage figures, counts, or event data a v2 endpoint exposes follow the customer-facing usage numbers decision. v1 endpoints keep their current response shapes until the Q3 migration — do not change v1 responses to the new envelope.

Rationale, briefly: partners want a stable contract; the usage-numbers ruling already defines what customers may see, so v2 inherits it rather than restating it; and changing v1 shapes before the migration window breaks existing integrations — we learned that the hard way with the webhook payload change in 2025.

mei · 2026-02-24
Acknowledged. Scaffolding the envelope type today. One open question I'll bring to #api-guild: what exactly goes in meta for list endpoints? Leaving it loose feels like we'll get per-endpoint drift.

tomas · 2026-02-24
+1 on pinning meta. also can we PLEASE version the error shape at the same time
raj · 2026-02-24
error shape is PRISM-2411, one envelope at a time 🙂 mei — raise the meta question tomorrow, let's not improvise it in a ticket comment.`,
  },
  {
    kind: 'slack_thread',
    title: '#api-guild — v2 envelope: meta addendum',
    date: '2026-02-25',
    body: `mei [9:41 AM]
following up on yesterday's PRISM-2410 open question re: list endpoint meta. raj and I talked this morning — here's the addendum:

mei [9:41 AM]
Addendum to the v2 envelope ruling: for list endpoints, meta must carry total and next_cursor.

mei [9:42 AM]
that's it, that's the addendum. partners paginate; total and next_cursor in meta make the envelope self-describing. consistent with our cursor-pagination convention from January.

raj [9:48 AM]
confirmed, this is part of the envelope ruling now — treat yesterday's ticket comment + this message as one decision. updating PRISM-2410's acceptance criteria.

tomas [9:50 AM]
is total mandatory even when it's expensive to compute? big tables etc

mei [9:53 AM]
yes mandatory in shape — but it can be an estimate for huge tables, we'll document the estimation flag in meta. shape stability > count precision for partners

tomas [9:54 AM]
works for me 👍

dev [10:15 AM]
late +1, and bookmarking this message because I guarantee someone asks in April where "total and next_cursor" came from`,
  },
  {
    kind: 'slack_thread',
    title: '#design-systems — shimmer in email templates',
    date: '2026-02-26',
    body: `jess [3:05 PM]
remember when I said email templates were a problem for future us? hello, we are future us 👋 the lifecycle-email redesign needs loading placeholders in the embedded digest preview and shimmer's CSS animation does not render in outlook OR gmail. confirmed with litmus tests this morning.

marco [3:11 PM]
so what, spinners again? 2024 is calling

jess [3:14 PM]
no. ruling, narrowly scoped: ShimmerSkeleton remains the standard loading pattern. Exception: HTML email templates may use the static PulseLoader frames, because email clients cannot animate CSS shimmer.

jess [3:15 PM]
to be extremely clear about scope — this changes NOTHING in the app. shimmer everywhere in product, same as January. the exception is email templates only, because the shimmer animation literally does not render in outlook or gmail and the static frames are the only option there.

anika [3:20 PM]
sensible. the static frames still read as "content coming" which is the whole point

sam [3:22 PM]
can we name the exception something so it doesn't get cargo-culted? "email-only, because email clients can't animate"

jess [3:23 PM]
that's the name now. putting it in the component doc with a loud warning box

marco [3:30 PM]
fine fine. RIP my "delete PulseLoader entirely" ticket, demoted to "delete PulseLoader except the static frames"

jess [3:31 PM]
it lives on in email, like all legacy technology eventually does 🪦`,
  },
];

// ---------------------------------------------------------------------------
// Hand-written pure-noise documents — no decisions, just organizational
// texture. None of these contradict any scored decision's final state.
// ---------------------------------------------------------------------------

const NOISE_DOCS: ExhaustDocument[] = [
  {
    kind: 'posthog_annotation',
    title: 'PostHog annotations — deploy & campaign markers (week of Jan 19)',
    date: '2026-01-22',
    body: `[annotation · 2026-01-19 09:12 · raj] deploy 2026.01.3 — dashboard perf pass, no behavior changes
[annotation · 2026-01-20 14:30 · marco] onboarding step-3 copy test started (variant "shorter")
[annotation · 2026-01-21 08:02 · priya] metering job runtime spike — GCP zone incident, self-resolved, numbers unaffected
[annotation · 2026-01-21 16:45 · omar] lifecycle email batch 4 sent, expect WAU bump wed/thu
[annotation · 2026-01-22 10:19 · raj] deploy 2026.01.4 — bugfixes only. the funnel dip on the 21st is the GCP thing, stop pinging me about it 🙏
[annotation · 2026-01-22 11:03 · mei] (reply) pinging you about it one more time for fun
[annotation · 2026-01-22 11:04 · raj] (reply) noted in your performance review`,
  },
  {
    kind: 'jira_comment',
    title: 'OPS-612 — CI runners flaky on Tuesday mornings (comment thread)',
    date: '2026-01-28',
    body: `OPS-612 · CI runners intermittently slow/flaky, pattern: Tuesday ~9-11am UTC · Priority: Medium

tomas · 2026-01-26
It's not our tests. Queue times triple on Tuesday mornings specifically. Attaching the graph. My theory: the runner provider's weekly maintenance window plus everyone's Monday-merged PRs hitting at once.

dev · 2026-01-27
Can confirm, 41-minute queue for a 6-minute build this morning. I have achieved inbox zero waiting for CI, which has never happened before and frightens me.

mei · 2026-01-27
+1 on the pattern. Counter-theory: it's us — the nightly e2e retry storm from the flaky checkout spec eats the cache nodes and Tuesday is when the weekly full matrix runs. Both can be true.

tomas · 2026-01-28
Fixed the checkout spec's wait condition (it was a real race, not infra). Retry storm gone. Keeping the ticket open one more Tuesday to see if queue times normalize before we email the provider.

dev · 2026-01-28
taking the provider-email drafting offline with tomas. also nominating "both can be true" as the engineering motto

lena · 2026-01-28
(drive-by from support watching this ticket: no customer impact, right?)

tomas · 2026-01-28
zero customer impact, internal CI only 👍`,
  },
  {
    kind: 'slack_thread',
    title: '#random — Q1 offsite planning (the great venue debate)',
    date: '2026-02-05',
    body: `maya [11:02 AM]
offsite venue poll results are in and it's a TIE between the mountain lodge and the city loft. democracy has failed us. tiebreak thoughts? 🏔️🏙️

greg [11:05 AM]
mountain lodge. last time we did a city venue half the group "stepped out for a call" and never returned

jess [11:08 AM]
counterpoint: the lodge wifi in 2024. I presented from a hotspot propped on a windowsill

maya [11:09 AM]
the venue says they upgraded the wifi

jess [11:09 AM]
the venue said that in 2024 too

omar [11:15 AM]
can confirm the windowsill. I held the laptop. we were a human AV cart

dana [11:22 AM]
budget note: both venues fit, lodge needs the bus booked by friday. not weighing in on vibes, just deadlines

maya [11:30 AM]
executive decision incoming from leadership by thursday then. adding "verify wifi IN PERSON" to the checklist either way

sam [11:31 AM]
+1

tomas [11:33 AM]
+1 to wifi verification, abstain on venue, strong +1 to the taco truck making a return appearance

maya [11:34 AM]
taco truck is non-negotiable and was never in question 🌮`,
  },
  {
    kind: 'calendar_event_notes',
    title: 'Board prep working session — agenda + captured notes',
    date: '2026-02-09',
    body: `Event: Board prep working session (90 min)
Attendees: Dana, Omar, Greg, Priya (metrics section only)

Agenda (from invite):
1. Q4 actuals walkthrough — Dana (20m)
2. Metrics narrative: which charts tell the growth story — Priya (20m)
3. Pipeline + enterprise motion update — Greg (20m)
4. Product roadmap one-pager — Omar (20m)
5. Open risks slide — all (10m)

Captured notes (typed in the event by Omar):
- Dana: actuals final, no surprises vs the flash report. Deck numbers locked after this meeting — any edits after today go through Dana ONLY (last board cycle three people "fixed" the same slide differently).
- Priya walked the usage narrative. Board will ask about the February dip — answer is seasonality + one large account's planned migration pause, documented in appendix. Action: Priya to add the appendix slide.
- Greg: pipeline story is strong, leading with the enterprise logos. Will pre-brief the two directors who always ask about competitive displacement.
- Omar: roadmap one-pager approved with one edit (drop the internal codenames, spell things out — "Project Lighthouse" means nothing to a board member).
- Risks slide: same three as last quarter, phrasing softened on the hiring one since two offers accepted this week.
- Scheduling: dry run Thursday 4pm, 45 min, no observers this time (it got crowded).

Parking lot (not board material): offsite venue tiebreak (maya chasing), the printer on 3 is out of toner again and has been "ordered" for three weeks, someone please actually order it. [dana, later: ordered. actually ordered. there is a confirmation email and everything.]`,
  },
];

// ---------------------------------------------------------------------------
// Generated distractor-bearing documents.
//
// The ~480 distractor decisions (seed-data-distractors.ts +
// seed-data-distractors-xl.ts) also live in the seeded Brief workspace, so
// the fairness rule requires them in the exhaust too. Their decision and
// rationale text is embedded VERBATIM below, wrapped in deterministic,
// varied conversational/document framing (no randomness — index-rotated
// casts, frames, and chatter), interleaved with organizational noise.
// ---------------------------------------------------------------------------

const lc = (s: string): string => (s.length > 0 ? s.charAt(0).toLowerCase() + s.slice(1) : s);

const CAST = [
  'raj', 'mei', 'tomas', 'priya', 'dev', 'jess', 'marco', 'anika', 'sam',
  'sarah', 'noah', 'elena', 'omar', 'lena', 'greg', 'dana', 'felix', 'ingrid',
  'kofi', 'maya', 'oscar', 'ruth', 'stefan', 'tara',
] as const;

type Frame = (a: string, b: string, d: DecisionPayload) => string;

/** Conversational frames — used in transcripts, Slack/Teams, ticket threads. */
const TALK_FRAMES: Frame[] = [
  (a, b, d) =>
    `${a}: before we move on, policy reminder since it came up: ${d.decision}\n${b}: yep, still the rule. ${d.rationale}\n${a}: good — just wanted it restated somewhere people will actually read.`,
  (a, b, d) =>
    `${a}: wait, is that still true? I thought we changed it at some point.\n${b}: no change. the standing call is: ${d.decision}\n${a}: ok. reasoning being the usual?\n${b}: ${d.rationale}`,
  (a, b, d) =>
    `${a}: for the newer folks in the room — ${lc(d.decision)} that's been settled for a while; the short version of why: ${lc(d.rationale)}\n${b}: +1, saved me asking.`,
  (a, b, d) =>
    `${a}: decision recap from the doc, reading it verbatim so nobody paraphrases it wrong: "${d.decision}"\n${b}: the context line too please\n${a}: "${d.rationale}"\n${b}: 🙏`,
  (a, b, d) =>
    `${b}: do we have a written rule on this or is it tribal knowledge?\n${a}: written, somewhere. the rule: ${d.decision}\n${b}: "somewhere" is doing a lot of work in that sentence\n${a}: welcome to the company 🙂 rationale for the record: ${lc(d.rationale)}`,
  (a, b, d) =>
    `${a}: pushing back gently — do we still believe this one? ${lc(d.decision)}\n${b}: we re-litigated it recently and kept it. ${d.rationale}\n${a}: fine, consider me re-convinced. standing policy it is.`,
  (a, b, d) =>
    `${a}: one more for the notes: ${d.decision}\n${b}: noted, filing under ${d.tags[0]}. want the why attached?\n${a}: always. ${d.rationale}`,
  (a, b, d) =>
    `${b}: quick check before I commit to it externally — the policy is ${lc(d.decision)} right?\n${a}: correct, and don't soften the wording. ${d.rationale}\n${b}: verbatim it is.`,
  (a, b, d) =>
    `${a}: context from last cycle on why we do it this way: ${lc(d.rationale)} hence the rule — ${lc(d.decision)}\n${b}: makes sense. anything expire on this?\n${a}: nothing scheduled. it stands until someone formally revisits it.`,
  (a, b, d) =>
    `${a}: adding to the running list: ${d.decision}\n${b}: is that new?\n${a}: not new — restating because it got violated twice recently. ${d.rationale}\n${b}: 😬 fair enough.`,
  (a, b, d) =>
    `${b}: honest question, who decided this?\n${a}: came out of the ${d.category} review ages ago. the ruling: ${d.decision}\n${b}: and we're still happy with it?\n${a}: ${d.rationale} so yes.`,
  (a, b, d) =>
    `${a}: ${d.decision}\n${a}: (posting that unprompted because I just had to explain it in a DM for the third time this week)\n${b}: the DM-to-policy pipeline is real\n${a}: context for the channel: ${lc(d.rationale)}`,
];

/** Written frames — used in digests, emails, docs, logged notes. */
const WRITE_FRAMES: Frame[] = [
  (a, _b, d) => `- [${d.topic}] ${d.decision} — Why: ${d.rationale} (noted by ${a})`,
  (a, _b, d) =>
    `• ${d.decision}\n  Context: ${d.rationale}\n  Raised by ${a}; no objections as of this review.`,
  (a, _b, d) =>
    `${d.topic} — per ${a}'s earlier note: "${d.decision}" Rationale on file: ${lc(d.rationale)}`,
  (a, b, d) =>
    `As discussed with ${a} (re-confirmed by ${b}): ${d.decision} ${d.rationale}`,
  (_a, _b, d) =>
    `Standing policy (${d.category}): ${d.decision}\nBackground: ${d.rationale}\nStatus: active, unchallenged this cycle.`,
  (a, _b, d) =>
    `${a} asked whether this still holds; confirmed unchanged — "${d.decision}" ${d.rationale}`,
];

/** Conversational noise blocks — decision-neutral chatter. */
const CHATTER: ((a: string, b: string) => string)[] = [
  (a, b) => `${a}: can we move the Thursday slot? clashes with the dentist\n${b}: calendar tetris strikes again. moving it.`,
  (a, b) => `${b}: unrelated — who owns the conference swag order this quarter?\n${a}: taking that offline, it's a whole thing.`,
  (a, b) => `${a}: parking the website-redesign tangent, that's its own meeting\n${b}: it's ALWAYS its own meeting and the meeting never happens\n${a}: ...scheduling it. happy?`,
  (a, b) => `${b}: +1\n${a}: love the enthusiasm, zero idea which item you're plus-one-ing\n${b}: all of them. efficiency.`,
  (a, b) => `${a}: action item check — ${b}, the follow-up from last week?\n${b}: drafted, sending after this. I was heroically blocked by my own procrastination.`,
  (a, b) => `${b}: is it me or is this agenda 40% carryover items\n${a}: it's 60% but who's counting`,
  (a, b) => `${a}: five minute break, the coffee machine situation demands attention\n${b}: the machine is fine, YOUR relationship with it is the situation`,
  (a, b) => `${b}: small ask: can meeting notes go out same-day? last week's arrived... yesterday\n${a}: fair hit. same-day from now on.`,
  (a, b) => `${a}: who's on notes today\n${b}: the recorder bot is, let it earn its subscription`,
  (a, b) => `${b}: did we ever pick a date for the customer advisory call?\n${a}: chasing two timezones' worth of execs, it's like herding calendars. this week, promise.`,
  (a, b) => `${a}: tangent, but the new office plant has a name now. it's Greg. no relation.\n${b}: the plant is more responsive on slack tbh`,
  (a, b) => `${b}: can we NOT redesign the roadmap template mid-quarter\n${a}: ...withdrawing the proposal. for now. it lurks.`,
  (a, b) => `${a}: skipping item 6, owner's out sick — get well soon 🤒\n${b}: moving it to next week with the other immortal carryovers`,
  (a, b) => `${b}: the demo gods demand a sacrifice, my screen share died\n${a}: we can see it. we could always see it.\n${b}: oh no. how long\n${a}: the whole time`,
  (a, b) => `${a}: reminder that expense reports close friday\n${b}: the quarterly tradition of discovering receipts in coat pockets begins`,
  (a, b) => `${b}: hot take, this meeting could've been two meetings\n${a}: coldest take imaginable but noted`,
  (a, b) => `${a}: anyone else's calendar double-booked at 3? the room system did a thing again\n${b}: the room system's whole personality is doing a thing`,
  (a, b) => `${b}: I'll have the draft by EOD\n${a}: which timezone's EOD, be honest\n${b}: ...EOD-ish`,
  (a, b) => `${a}: quick kudos to ${b} for the customer save yesterday, genuinely great work 👏\n${b}: team effort, support did the hard part`,
  (a, b) => `${b}: do we have a strong opinion on the webinar title or can marketing just pick\n${a}: marketing picks, we've bikeshedded two titles already this month`,
  (a, b) => `${a}: last thing — interview loop needs a backup panelist thursday\n${b}: I can take it if it's before noon`,
  (a, b) => `${b}: minor: the shared slide template still says 2025 in the footer\n${a}: it'll say 2025 at the heat death of the universe. ...fine, fixing it.`,
  (a, b) => `${a}: we're at time, overflow goes async\n${b}: the overflow doc is becoming sentient at this point\n${a}: it has seniority, respect it`,
  (a, b) => `${b}: lunch order thread or are we foraging\n${a}: thread's up. no, we are not doing the fusion place again after Last Time`,
];

/** Follow-up exchanges appended after a restated decision — decision-neutral. */
const TALK_FOLLOWUPS: ((a: string, b: string) => string)[] = [
  (a, b) => `${b}: where is this written down besides right here?\n${a}: this thread, one old deck, and institutional memory. hence the restating.\n${b}: so, nowhere. got it.`,
  (a, b) => `${b}: should new hires get this in onboarding?\n${a}: it's on the handbook consolidation list. the list is long and the handbook is aspirational.`,
  (a, b) => `${a}: any objections? going once, going twice\n${b}: none here. sold to the person restating existing policy.`,
  (a, b) => `${b}: I'll admit I'd half-forgotten the why on that one. worth the restate — the why is what keeps it from getting quietly reversed.`,
  (a, b) => `${a}: tagging this for the next decision-log consolidation so it stops living exclusively in scrollback\n${b}: scrollback, our true system of record 🫠`,
  (a, b) => `${b}: cc'ing my team, we were half-remembering this one differently\n${a}: half-remembered policy is how incidents start 🙂 send them the exact wording`,
  (a, b) => `${a}: and to pre-empt the usual question — exceptions go through the normal review, not through vibes\n${b}: "not through vibes" should be on a poster in every meeting room`,
  (a, b) => `${b}: when was this last actually revisited?\n${a}: recently enough, and it held. if someone has new data, the quarterly review is the venue.`,
  (a, b) => `${a}: if anyone has evidence it's wrong, bring it to the review — that's the mechanism, not relitigating in a thread at 4pm\n${b}: reasonable. withdrawing my 4pm relitigation.`,
  (a, b) => `${b}: adding it to my team's channel topic so I stop answering the same DM weekly\n${a}: the channel-topic hall of fame grows by one`,
  (a, b) => `${a}: related tickets should link back to this for the paper trail\n${b}: will do. the paper trail is more of a paper scavenger hunt but we try`,
  (a, b) => `${b}: 👍 aligned. and bookmarking, because I will absolutely be asked to prove this exists within the month`,
];

/** Dated provenance stamps for written entries — varied phrasings. */
const WRITE_STAMPS: ((date: string) => string)[] = [
  (date) => `  Last restated: ${date} (this review). Earlier appearances: assorted threads, undated.`,
  (date) => `  Confirmed current as of ${date}; flag discrepancies to the document owner.`,
  (date) => `  Entry refreshed ${date}. If you remember different wording, yours is older.`,
  (date) => `  Standing as of ${date}; next review per the regular cadence.`,
  (date) => `  Verified against this period's notes on ${date}.`,
];

const WRITE_FOLLOWUPS: string[] = [
  `  Follow-up: linked from the team wiki; older phrasings in past decks are superseded by the wording above.`,
  `  Review note: re-confirmed without changes this cycle; next scheduled look at the regular quarterly review.`,
  `  Cross-reference: restated in at least two channel threads this period; the wording above is canonical.`,
  `  Note: one clarifying question raised and answered in-thread; no change to the policy itself.`,
  `  Status check: no exception requests this cycle. (A first. Noted with suspicion.)`,
  `  Editor's note: moved up from the appendix — people kept missing it there, which rather proved the point of this document.`,
];

/** Short written asides for doc/email/digest flavors. */
const ASIDES: string[] = [
  `(Minutes note: ten-minute tangent about the website redesign elided; it remains its own future meeting.)`,
  `(Carried over from last review: three items, owners re-pinged. The carryover list is shrinking, slowly, like a glacier.)`,
  `(Noted without action: two attendees joined the wrong call first; the room system remains on thin ice.)`,
  `(Scheduling: next review moves 30 minutes earlier to clear the interview loop. Calendar holds updated.)`,
  `(Aside: kudos logged to the support team for the weekend save — details in the CS channel.)`,
  `(Housekeeping: expense reports close Friday; the receipts-in-coat-pockets ritual is upon us.)`,
  `(No-decision item: the webinar title debate was returned to marketing with love.)`,
  `(Note: the overflow doc from this series was split in two; the original had achieved unmanageable length and possibly sentience.)`,
];

/** Inline comment exchanges for written documents (digest/doc/email/notes). */
const DOC_COMMENTS: ((a: string, b: string) => string)[] = [
  (a, b) => `[comment — ${a}] is this the latest wording? I remember a slightly different phrasing in the deck.\n[reply — ${b}] checked against this period's meeting notes — this is the current one, the deck is stale. resolving.`,
  (a, b) => `[comment — ${a}] can we link the original discussion?\n[reply — ${b}] the original discussion was a hallway conversation and a thread that got archived. this restatement IS the link now.`,
  (a, b) => `[comment — ${a}] who owns keeping this entry current?\n[reply — ${b}] nominally me, practically whoever notices it drifted. open to a better system.`,
  (a, b) => `[comment — ${a}] new-hire question prompted this one, worth a glossary link.\n[reply — ${b}] added to the glossary backlog (the backlog is also a glossary entry at this point).`,
  (a, b) => `[comment — ${a}] minor: typo fixed in the entry above, no content change.\n[reply — ${b}] 👍 content unchanged, confirming for the record.`,
  (a, b) => `[comment — ${a}] does this interact with anything legal signed off on recently?\n[reply — ${b}] checked with legal — no interaction, carry on. resolving.`,
];

/** One-line reactions sprinkled after some conversational restatements. */
const REACTIONS: ((b: string) => string)[] = [
  (b) => `${b}: +1`,
  (b) => `${b}: ack, no notes`,
  (b) => `${b}: 👍👍`,
  (b) => `${b}: makes sense, carry on`,
  (b) => `${b}: (screenshotting this for the next time someone asks)`,
  (b) => `${b}: cosigned`,
  (b) => `${b}: no objection, and I'm the usual objector, so that's something`,
  (b) => `${b}: works for me`,
];

type Flavor = 'transcript' | 'slack' | 'digest' | 'email' | 'doc' | 'ticket' | 'notes';

interface GenSpec {
  date: string;
  kind: ExhaustKind;
  title: string;
  flavor: Flavor;
  count: number;
}

const GEN_SPECS: GenSpec[] = [
  { date: '2026-01-16', kind: 'notion_page', title: 'Decision Log Review — January, part 1 (ops consolidation)', flavor: 'digest', count: 36 },
  { date: '2026-01-19', kind: 'meeting_transcript', title: 'GTM weekly (Fathom auto-transcript)', flavor: 'transcript', count: 14 },
  { date: '2026-01-20', kind: 'slack_thread', title: '#sales — pipeline + policy Q&A', flavor: 'slack', count: 12 },
  { date: '2026-01-21', kind: 'gmail_thread', title: 'Ops review minutes — January', flavor: 'email', count: 16 },
  { date: '2026-01-22', kind: 'meeting_transcript', title: 'Marketing sync (Granola notes)', flavor: 'transcript', count: 12 },
  { date: '2026-01-23', kind: 'slack_thread', title: '#customer-success — weekly thread', flavor: 'slack', count: 12 },
  { date: '2026-01-26', kind: 'notion_page', title: 'Decision Log Review — January, part 2', flavor: 'digest', count: 36 },
  { date: '2026-01-27', kind: 'meeting_transcript', title: 'Hiring & team process sync (Fathom)', flavor: 'transcript', count: 12 },
  { date: '2026-01-28', kind: 'teams_message', title: 'Teams — leadership async update', flavor: 'slack', count: 12 },
  { date: '2026-01-29', kind: 'gmail_thread', title: 'Legal & finance monthly roundup', flavor: 'email', count: 16 },
  { date: '2026-01-30', kind: 'meeting_transcript', title: 'Eng conventions office hours (Fathom)', flavor: 'transcript', count: 14 },
  { date: '2026-02-02', kind: 'slack_thread', title: '#eng — conventions grab-bag', flavor: 'slack', count: 14 },
  { date: '2026-02-03', kind: 'jira_comment', title: 'OPS-889 — onboarding handbook consolidation (comment thread)', flavor: 'ticket', count: 12 },
  { date: '2026-02-04', kind: 'google_doc', title: 'Operations Handbook — excerpts under review', flavor: 'doc', count: 30 },
  { date: '2026-02-05', kind: 'meeting_transcript', title: 'Security office hours (Granola notes)', flavor: 'transcript', count: 10 },
  { date: '2026-02-06', kind: 'hubspot_note', title: 'Deal desk weekly — logged notes', flavor: 'notes', count: 12 },
  { date: '2026-02-09', kind: 'notion_page', title: 'Decision Log Review — early February', flavor: 'digest', count: 34 },
  { date: '2026-02-11', kind: 'slack_thread', title: '#product — grooming overflow', flavor: 'slack', count: 12 },
  { date: '2026-02-13', kind: 'gmail_thread', title: 'Vendor & tooling review minutes', flavor: 'email', count: 14 },
  { date: '2026-02-16', kind: 'meeting_transcript', title: 'All-hands — February (Fathom auto-transcript)', flavor: 'transcript', count: 16 },
  { date: '2026-02-18', kind: 'calendar_event_notes', title: 'Quarterly ops review — agenda + captured notes', flavor: 'notes', count: 14 },
  { date: '2026-02-19', kind: 'slack_thread', title: '#general — policy reminders week', flavor: 'slack', count: 12 },
  { date: '2026-02-20', kind: 'hubspot_note', title: 'Enterprise accounts — weekly call notes roundup', flavor: 'notes', count: 16 },
  { date: '2026-02-23', kind: 'notion_page', title: 'Decision Log Review — mid-February consolidation', flavor: 'digest', count: 36 },
  { date: '2026-02-24', kind: 'teams_message', title: 'Teams — ops async update', flavor: 'slack', count: 16 },
  { date: '2026-02-25', kind: 'meeting_transcript', title: 'CS <> Product monthly (Fathom)', flavor: 'transcript', count: 16 },
  { date: '2026-02-26', kind: 'gmail_thread', title: 'Month-close checklist + policy restatements', flavor: 'email', count: 24 },
];

/** All distractors, in file order; GEN_SPECS counts consume exactly this list. */
const ALL_DISTRACTORS: DecisionPayload[] = [
  ...DISTRACTOR_DECISIONS,
  ...DISTRACTOR_DECISIONS_XL,
];

function opener(spec: GenSpec, host: string, cohost: string): string {
  switch (spec.flavor) {
    case 'transcript':
      return `[Auto-transcript] ${spec.title}\nParticipants: ${host}, ${cohost}, and others (speaker labels may contain recognition errors)\n\n${host}: ok, recording's on, let's get through the list. standing items first, then open floor.`;
    case 'slack':
      return `${host} [9:0${(spec.count % 9) + 1} AM]\nthread for today — dropping the recurring items here so they're searchable. replies inline 🧵`;
    case 'digest':
      return `# ${spec.title}\nMaintained by: ${host} · Review date: ${spec.date}\n\n> Periodic consolidation of decisions and policies restated in meetings, threads, and tickets this period. Nothing here is new; this page restates existing calls so they are findable. (Whether anyone actually finds them is a separate question.)\n\n## Entries`;
    case 'email':
      return `From: ${host} <${host}@prism-analytics.io>\nTo: team@prism-analytics.io\nSubject: ${spec.title}\nDate: ${spec.date}\n\nTeam,\n\nMinutes and restated policies from this cycle below. Corrections by reply within 48h, after which these stand as recorded.`;
    case 'doc':
      return `${spec.title}\nStatus: under review · Editor: ${host} · Reviewers: ${cohost} + leads\n\nThis excerpt consolidates standing policies restated across recent meetings and threads. Comment inline; unresolved comments block publication.`;
    case 'ticket':
      return `OPS-889 · Consolidate scattered policy knowledge into the onboarding handbook · Assignee: ${host}\n\nDescription: new hires keep asking where policies are written down. Honest answer today: "in various threads." This ticket collects restatements as comments, then the handbook PR lands.\n\nComments:`;
    case 'notes':
      return `${spec.title}\nLogged by: ${host} · Date: ${spec.date}\n\nCaptured notes (lightly edited):`;
  }
}

function closer(spec: GenSpec, host: string): string {
  switch (spec.flavor) {
    case 'transcript':
      return `${host}: that's time. overflow goes async as usual. thanks all — ending recording.\n\n[Auto-detected action items: carryovers re-pinged; notes to be circulated same-day.]`;
    case 'slack':
      return `${host} [4:5${(spec.count % 9) + 1} PM]\nwrapping the thread — anything I missed goes in next week's. thanks all 🙌`;
    case 'digest':
      return `\n---\nNext consolidation in ~2 weeks. Ping ${host} if a decision you remember is missing — "I'm sure we decided this somewhere" is this page's entire reason for existing.`;
    case 'email':
      return `\nNo reply needed unless something above is wrong.\n\n${host}\nPrism Analytics\nThis email and any attachments are confidential.`;
    case 'doc':
      return `\n---\nRevision history: consolidated from meeting notes and channel threads this period. Previous excerpt archived.`;
    case 'ticket':
      return `\n${host} · status update: enough collected for the first handbook PR. Keeping the ticket open — the threads keep producing.`;
    case 'notes':
      return `\nEnd of captured notes. Follow-ups tracked in the usual board.`;
  }
}

let cursor = 0;
let gi = 0; // global embed index — drives deterministic rotation

const GENERATED_DOCS: ExhaustDocument[] = GEN_SPECS.map((spec, si) => {
  const items = ALL_DISTRACTORS.slice(cursor, cursor + spec.count);
  cursor += spec.count;

  const host = CAST[(si * 5 + 2) % CAST.length];
  const cohost = CAST[(si * 5 + 9) % CAST.length];
  const talky = spec.flavor === 'transcript' || spec.flavor === 'slack' || spec.flavor === 'ticket';
  const frames = talky ? TALK_FRAMES : WRITE_FRAMES;
  const noiseEvery = talky ? 2 : 3;

  const parts: string[] = [opener(spec, host, cohost)];
  items.forEach((d, j) => {
    let a = CAST[(gi * 7 + 3) % CAST.length];
    let b = CAST[(gi * 11 + 8) % CAST.length];
    if (a === b) b = CAST[(gi * 11 + 9) % CAST.length];
    parts.push(frames[(gi * 5 + si) % frames.length](a, b, d));
    if (talky) {
      parts.push(TALK_FOLLOWUPS[(gi * 3 + si) % TALK_FOLLOWUPS.length](a, b));
      if (gi % 2 === 0) {
        parts.push(REACTIONS[(gi * 7 + si) % REACTIONS.length](CAST[(gi * 19 + 6) % CAST.length]));
      }
      if ((j + 1) % 5 === 0 && j < items.length - 1) {
        const xa = CAST[(gi * 23 + 7) % CAST.length];
        let xb = CAST[(gi * 29 + 14) % CAST.length];
        if (xa === xb) xb = CAST[(gi * 29 + 15) % CAST.length];
        parts.push(CHATTER[(gi * 7 + si + 11) % CHATTER.length](xa, xb));
      }
    } else {
      parts.push(WRITE_FOLLOWUPS[(gi * 3 + si) % WRITE_FOLLOWUPS.length]);
      parts.push(WRITE_STAMPS[(gi * 7 + si) % WRITE_STAMPS.length](spec.date));
      if (gi % 2 === 0) {
        const ca = CAST[(gi * 13 + 4) % CAST.length];
        let cb = CAST[(gi * 17 + 10) % CAST.length];
        if (ca === cb) cb = CAST[(gi * 17 + 11) % CAST.length];
        parts.push(DOC_COMMENTS[(gi * 5 + si) % DOC_COMMENTS.length](ca, cb));
      }
    }
    if ((j + 1) % noiseEvery === 0 && j < items.length - 1) {
      if (talky) {
        const ca = CAST[(gi * 13 + 5) % CAST.length];
        let cb = CAST[(gi * 17 + 12) % CAST.length];
        if (ca === cb) cb = CAST[(gi * 17 + 13) % CAST.length];
        parts.push(CHATTER[(gi + si * 3) % CHATTER.length](ca, cb));
      } else {
        parts.push(ASIDES[(gi + si) % ASIDES.length]);
      }
    }
    gi += 1;
  });
  parts.push(closer(spec, host));

  return { kind: spec.kind, title: spec.title, date: spec.date, body: parts.join('\n\n') };
});

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/** All exhaust documents, chronologically ordered (stable within a date). */
export const EXHAUST_DOCUMENTS: ExhaustDocument[] = [
  ...SIGNAL_DOCS,
  ...NOISE_DOCS,
  ...GENERATED_DOCS,
].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));

/** Render the full exhaust corpus with simple document headers. */
export function renderExhaust(): string {
  return EXHAUST_DOCUMENTS.map(
    (d) => `=== [${d.date}] ${d.kind}: ${d.title} ===\n\n${d.body}`,
  ).join('\n\n');
}
