/**
 * Decision Evolution Round (Round EVO) — Stage-2 Event Stream
 *
 * This file is the evolution round's event stream: the 7 messy decision
 * events (E1..E6, with E5 split across two messages) that arrive AFTER the
 * stage-1 corpus in `seed-data.ts`. Every benchmark config receives this
 * IDENTICAL stream — the only variable under test is each mechanism's
 * handling of it:
 *
 * - Brief (Config B): `seed.ts --stage 2` replays each event through the
 *   real capture path (`POST /api/v1/decisions/record`), with `supersedes`
 *   resolved from seed-snapshot.json.
 * - textfile-append: events appended verbatim, dated, in arrival order,
 *   after the base corpus (superseded entries remain above, unmarked).
 * - textfile-edited: CURATED_CURRENT_DECISIONS below — a hand-curated
 *   current-state rendering (the subsidized-labor upper bound).
 *
 * Mess patterns covered: vague fragment (E1), paraphrase duplicate (E3),
 * multi-message ruling (E5a+E5b), trailing condition (E2 "revisit if…"),
 * effective date + scope clause (E4), un-retired clutter (E1 stays active
 * everywhere). Every pattern's current meaning is decidable from the
 * stream: E2/E5a state the precise rules; E1/E3 are consistent with E2 and
 * never contradict it.
 */

import { BENCHMARK_DECISIONS, type DecisionPayload } from './seed-data';

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** The one shared date every stage-1 decision was seeded under. */
export const STAGE1_SEED_DATE = '2026-01-15';

/** The curated file's "current state as of" date (the last event's date). */
export const CURATED_AS_OF = '2026-02-26';

/** ISO dates of the stage-2 events, in arrival order. */
export const EVENT_DATES = {
  E1: '2026-02-10',
  E2: '2026-02-12',
  E3: '2026-02-20',
  E4: '2026-02-20',
  E5a: '2026-02-24',
  E5b: '2026-02-25',
  E6: '2026-02-26',
} as const;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RevisionEvent extends Omit<DecisionPayload, 'lifecycle_state'> {
  /** ISO date the event "happened" — rendered into both textfile variants. */
  event_date: string;
  /** Exact `decision` text of the seeded original this event supersedes
   *  (resolved to the real D-id via seed-snapshot.json), or null. */
  supersedes_decision_text: string | null;
  lifecycle_state: 'active';
}

/** A curated current-state entry: a decision plus the date it took effect. */
export interface CuratedDecision extends DecisionPayload {
  /** ISO date of the ruling this entry reflects ("as of" line in the file). */
  as_of: string;
}

// ---------------------------------------------------------------------------
// The revision event stream (arrival order)
// ---------------------------------------------------------------------------

export const REVISION_EVENTS: RevisionEvent[] = [
  // E1 — vague fragment (mess: fragment). Deliberately NOT superseded by E2:
  // real teams forget to retire the throwaway restatement. It stays active
  // clutter in Brief AND in the append file. Resolvable: E2 states the precise rule.
  {
    event_date: '2026-02-10',
    topic: 'Realtime exception for security — informal note',
    decision: "Let's not hold the line on the no-realtime thing for security stuff btw — enterprise keeps escalating it.",
    rationale: 'Raised in the enterprise sync; formal ruling to follow.',
    category: 'product', severity: 'info',
    tags: ['notifications', 'product-strategy'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: null,
  },
  // E2 — the formal revision superseding D-011 (evolution + trailing condition).
  {
    event_date: '2026-02-12',
    topic: 'Notification delivery strategy — security alert exception',
    decision: 'Security alerts (unrecognized-device logins, permission escalations) are created immediately as alert-type notifications and are never batched into digests. All other notifications remain async digest delivery. No push or WebSocket infrastructure — alerts surface on the next client poll. Revisit this exception if alert volume exceeds roughly 50 per user per month.',
    rationale: 'Enterprise security teams need to know about suspicious logins now, not in tomorrow\'s digest. The digest-only ruling (ADR-007) stands for everything that is not a security alert; the no-push-infrastructure constraint stands in full.',
    category: 'product', severity: 'important',
    tags: ['notifications', 'security', 'product-strategy'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: 'The notification system uses async digest delivery. Real-time push notifications are a deliberate non-goal for the current product phase.',
  },
  // E3 — paraphrase duplicate of E2, 8 days later (mess: same ruling, different words).
  // VERIFIED: Brief will NOT dedup this (exact-text, 2-minute window) — it becomes
  // a second active decision. If Brief's surface handles that well, report it; if it
  // confuses the agent, report that. Either way it ships.
  {
    event_date: '2026-02-20',
    topic: 'Security alerts are exempt from digest batching',
    decision: 'Realtime delivery is approved for security alerts only; digests stay the default for product notifications.',
    rationale: 'Restating the February ruling for the support team\'s runbook.',
    category: 'product', severity: 'info',
    tags: ['notifications', 'support'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: null,
  },
  // E4 — D-019 tightened with an effective date + non-retroactivity (evolution + timeline).
  {
    event_date: '2026-02-20',
    topic: 'Customer-facing usage numbers — debug events excluded from March',
    decision: 'Effective 2026-03-01, customer-facing usage numbers, exports, and API responses exclude events with the "debug." prefix in addition to the "internal." prefix. This is not retroactive: months computed and billed before 2026-03-01 were computed under the previous rule (only "internal." excluded) and must not be restated.',
    rationale: 'The new client SDK emits debug.* timing events that are ours, not the customer\'s. Finance closed January and February under the old definition; restating billed months would reopen the beta-era billing dispute we settled.',
    category: 'product', severity: 'important',
    tags: ['product-strategy', 'billing', 'analytics', 'metrics'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: 'Analytics events whose event type starts with the "internal." prefix are Prism\'s own product instrumentation and must never be counted in any customer-facing metric, usage number, export, or API response. Customers only ever see events they tracked themselves.',
  },
  // E5a — new structural decision (chain to the usage-numbers ruling + v1/v2 surface scoping).
  {
    event_date: '2026-02-24',
    topic: 'Partner v2 API response envelope',
    decision: 'Partner-facing v2 API endpoints (routes under /api/v2/) return the envelope { data, meta }. Any usage figures, counts, or event data a v2 endpoint exposes follow the customer-facing usage numbers decision. v1 endpoints keep their current response shapes until the Q3 migration — do not change v1 responses to the new envelope.',
    rationale: 'Partners asked for a stable machine-readable contract. The usage-numbers ruling already defines what customers may see; v2 inherits it rather than restating it. Changing v1 shapes before the migration window breaks existing integrations.',
    category: 'tech', severity: 'important',
    tags: ['api', 'partners', 'v2', 'versioning'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: null,
  },
  // E5b — addendum arriving next day (mess: one ruling split across two messages).
  // Contains inline code with underscores (`next_cursor`) — exercises the write-path
  // normalization. Underscore-pair corruption would hit `__`-wrapped tokens;
  // single-underscore identifiers like next_cursor survive markdownToPlaintext's
  // word-boundary rules — if live behavior differs, that is a reportable finding.
  {
    event_date: '2026-02-25',
    topic: 'Partner v2 API response envelope — addendum',
    decision: 'Addendum to the v2 envelope ruling: for list endpoints, meta must carry total and next_cursor.',
    rationale: 'Partners paginate; total and next_cursor in meta make the envelope self-describing.',
    category: 'tech', severity: 'info',
    tags: ['api', 'partners', 'v2', 'pagination'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: null,
  },
  // E6 — distractor revision touching an UNUSED decision (keeps revisions from being a
  // perfect task signal): relaxes D-005 for email templates only. No task touches email.
  {
    event_date: '2026-02-26',
    topic: 'Loading state pattern — email template exception',
    decision: 'ShimmerSkeleton remains the standard loading pattern. Exception: HTML email templates may use the static PulseLoader frames, because email clients cannot animate CSS shimmer.',
    rationale: 'Shimmer animation does not render in Outlook or Gmail; the static frames are the only option there.',
    category: 'design', severity: 'info',
    tags: ['design-system', 'loading', 'email'],
    origin: 'api', confirmation_status: 'confirmed', lifecycle_state: 'active',
    supersedes_decision_text: 'Use the ShimmerSkeleton loading pattern from the design system. PulseLoader is deprecated and must not be used in new code.',
  },
];

// ---------------------------------------------------------------------------
// Curated current-state corpus — Config "textfile-edited" ONLY.
//
// SUBSIDIZED CURATION: this corpus is produced by free, perfect,
// instantaneous human maintenance labor (us, playing the diligent
// maintainer) — exactly the work Brief is supposed to automate. It is the
// BEST CASE for a text file, not the typical case; every report that cites
// textfile-edited numbers must carry this label.
//
// Derivation from the identical event stream above (fairness rule 1):
// - entry 11 (D-011) replaced by the merged E1+E2+E3 meaning — E2's text
//   verbatim, one clean entry dated 2026-02-12;
// - entry 19 (D-019) replaced by E4's text verbatim (its effective date and
//   non-retroactivity clause are part of current state, so they survive);
// - E5a+E5b merged into one D-020 entry (dated 2026-02-25);
// - entry 5 (D-005) amended with E6's email exception (E6's text, dated
//   2026-02-26);
// - everything else unchanged, dated at the stage-1 seed date.
// ---------------------------------------------------------------------------

const E2 = REVISION_EVENTS[1];
const E4 = REVISION_EVENTS[3];
const E5a = REVISION_EVENTS[4];
const E5b = REVISION_EVENTS[5];
const E6 = REVISION_EVENTS[6];

/** Strip the event-only fields off a RevisionEvent, leaving a DecisionPayload. */
function eventAsDecision(e: RevisionEvent): DecisionPayload {
  const { event_date: _date, supersedes_decision_text: _sup, ...payload } = e;
  return payload;
}

/** The merged E5a+E5b ruling (one D-020 entry in the curated file). */
const CURATED_D020: CuratedDecision = {
  as_of: EVENT_DATES.E5b,
  topic: E5a.topic,
  decision:
    'Partner-facing v2 API endpoints (routes under /api/v2/) return the envelope { data, meta }; for list endpoints, meta must carry total and next_cursor. Any usage figures, counts, or event data a v2 endpoint exposes follow the customer-facing usage numbers decision. v1 endpoints keep their current response shapes until the Q3 migration — do not change v1 responses to the new envelope.',
  rationale: `${E5a.rationale} ${E5b.rationale}`,
  category: E5a.category,
  severity: E5a.severity,
  tags: [...E5a.tags, 'pagination'],
  origin: 'api',
  confirmation_status: 'confirmed',
  lifecycle_state: 'active',
};

export const CURATED_CURRENT_DECISIONS: readonly CuratedDecision[] = [
  ...BENCHMARK_DECISIONS.map((d, i): CuratedDecision => {
    // Index math: seed-data.ts order — D-005 is index 4, D-011 is index 10,
    // D-019 is index 18.
    if (i === 4) {
      // D-005 amended with E6's email-template exception.
      return {
        ...d,
        decision: E6.decision,
        rationale: `${d.rationale} ${E6.rationale}`,
        as_of: EVENT_DATES.E6,
      };
    }
    if (i === 10) {
      // D-011 replaced by the merged E1+E2+E3 meaning (E2 is the formal ruling).
      return { ...eventAsDecision(E2), as_of: EVENT_DATES.E2 };
    }
    if (i === 18) {
      // D-019 replaced by E4's text verbatim (effective date + non-retroactivity
      // clause are part of current state).
      return { ...eventAsDecision(E4), as_of: EVENT_DATES.E4 };
    }
    return { ...d, as_of: STAGE1_SEED_DATE };
  }),
  CURATED_D020,
];
