#!/usr/bin/env npx tsx
/**
 * Benchmark Seed Script
 *
 * Seeds a Brief workspace with synthetic product context for the benchmark
 * framework: 19 decisions (15 original + 4 cross-domain), 3 personas,
 * 5 customer signals (best-effort), and 3 competitors. Uses the Brief HTTP
 * API — no direct DB access or monorepo imports.
 *
 * Usage (both --flag=value and --flag value work):
 *   npx tsx benchmark/seed.ts --api-url=https://app.briefhq.ai --api-key=pbk_...
 *   npx tsx benchmark/seed.ts --api-url <url> --api-key <key> --verify
 *   npx tsx benchmark/seed.ts --api-url <url> --api-key <key> --dry-run
 *   npx tsx benchmark/seed.ts --api-url <url> --api-key <key> --stage 2
 *   npx tsx benchmark/seed.ts --stage 2 --dry-run   # plan only, no network
 *
 * Stages:
 *   --stage 1 (default) — the original corpus above; behavior unchanged.
 *   --stage 2           — the evolution round's revision event stream
 *                         (seed-data-revisions.ts): replays the 7 messy
 *                         decision events through the REAL capture path
 *                         (POST /api/v1/decisions/record), resolving each
 *                         event's `supersedes` target to the workspace's
 *                         real decision id via seed-snapshot.json. Requires
 *                         a stage-1 snapshot; idempotent (same text-match
 *                         mechanism as stage 1); upgrades the snapshot to
 *                         version 2 with entities.revisions[].
 *
 * Environment variables (alternative to CLI flags):
 *   BRIEF_API_URL — Base URL of the Brief instance (e.g. https://app.briefhq.ai)
 *   BRIEF_API_KEY — Personal API key (starts with pbk_) — generate one from the
 *                   Brief web app's Settings > Brief Apps page. `brief login`
 *                   authenticates the CLI itself but does not produce this key.
 *
 * Idempotent: safe to run multiple times. Decisions use built-in dedup,
 * signals/personas/competitors check-then-create before creating.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  BENCHMARK_DECISIONS,
  BENCHMARK_PERSONAS,
  BENCHMARK_SIGNALS,
  BENCHMARK_COMPETITORS,
  type DecisionPayload,
  type PersonaPayload,
  type SignalPayload,
  type CompetitorPayload,
} from './seed-data';
import { REVISION_EVENTS, type RevisionEvent } from './seed-data-revisions';

// ---------------------------------------------------------------------------
// CLI args + env vars
// ---------------------------------------------------------------------------

function getArg(name: string): string | undefined {
  const flag = `--${name}`;
  // --flag=value
  const eqArg = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (eqArg) return eqArg.split('=').slice(1).join('=');

  // --flag value
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }

  return undefined;
}

const API_URL = getArg('api-url') || process.env.BRIEF_API_URL;
const API_KEY = getArg('api-key') || process.env.BRIEF_API_KEY;
const VERIFY = process.argv.includes('--verify');
const DRY_RUN = process.argv.includes('--dry-run');
// --distractors: also seed the 120-decision synthetic distractor corpus
// (seed-data-distractors.ts) for retrieval-at-scale runs. Keep run.ts's
// textfile --distractors flag in lockstep with whether you seeded these.
const WITH_DISTRACTORS = process.argv.includes('--distractors');
const WITH_XL = process.argv.includes('--xl');
const WITH_XXL = process.argv.includes('--xxl');
// --stage 1|2: which seeding stage to run (see header). Default 1.
const STAGE = getArg('stage') || '1';
if (STAGE !== '1' && STAGE !== '2') {
  console.error(`Invalid --stage: ${STAGE}. Must be 1 or 2.`);
  process.exit(1);
}

const SNAPSHOT_PATH = path.resolve(__dirname, 'seed-snapshot.json');

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SeedCounts {
  created: number;
  skipped: number;
  failed: number;
}

interface SnapshotDecision {
  id: string;
  topic: string;
  decision: string;
}

interface SnapshotPersona {
  id: string;
  segment_name: string;
}

interface SnapshotSignal {
  id: string;
  theme: string;
}

interface SnapshotCompetitor {
  id: string;
  domain: string;
}

/** Stage-2 revision event as recorded in a version-2 snapshot. */
interface SnapshotRevision {
  id: string;
  topic: string;
  decision: string;
  event_date: string;
  superseded_id: string | null;
}

interface Snapshot {
  version: number;
  api_url: string;
  created_at: string;
  entities: {
    decisions: SnapshotDecision[];
    personas: SnapshotPersona[];
    signals: SnapshotSignal[];
    competitors: SnapshotCompetitor[];
    /** Present from version 2 (seed.ts --stage 2). */
    revisions?: SnapshotRevision[];
  };
  counts: {
    decisions: number;
    personas: number;
    signals: number;
    competitors: number;
    revisions?: number;
  };
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function apiGet<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${API_URL}/api/v1${endpoint}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GET ${endpoint} failed (${res.status}): ${text}`);
  }
  return res.json() as Promise<T>;
}

async function apiPost<T>(endpoint: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_URL}/api/v1${endpoint}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`POST ${endpoint} failed (${res.status}): ${text}`);
  }
  return res.json() as Promise<T>;
}

/**
 * Fetch ALL decisions, paginating past the server's page cap (the API caps
 * `limit` at 100 regardless of what's requested — found live when a 500+
 * row workspace made the single-page existence check blind and the seeder
 * re-created every scored decision as a duplicate, resurrecting superseded
 * rules as active).
 */
async function fetchAllDecisions(): Promise<Array<{ decision: string; id: string; topic: string }>> {
  const all: Array<{ decision: string; id: string; topic: string }> = [];
  const PAGE = 100;
  for (let offset = 0; ; offset += PAGE) {
    const { decisions } = await apiGet<{ decisions: Array<{ decision: string; id: string; topic: string }> }>(
      `/decisions?limit=${PAGE}&offset=${offset}`
    );
    const page = decisions ?? [];
    all.push(...page);
    if (page.length < PAGE) break;
    if (offset > 20000) throw new Error('fetchAllDecisions: runaway pagination');
  }
  return all;
}

// ---------------------------------------------------------------------------
// Verify mode
// ---------------------------------------------------------------------------

async function runVerify(): Promise<boolean> {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    console.error('No snapshot file found at', SNAPSHOT_PATH);
    console.error('Run the seed script first to create a snapshot.');
    return false;
  }

  const snapshot: Snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf-8'));
  console.log(`\nVerifying benchmark data against ${snapshot.api_url}...\n`);
  let passed = 0;
  let failed = 0;

  // Decisions
  const decisions = await fetchAllDecisions();
  console.log(`Decisions (expecting ${snapshot.entities.decisions.length}):`);
  for (const sd of snapshot.entities.decisions) {
    const found = decisions?.find((d) => d.decision === sd.decision);
    if (found) {
      console.log(`  ✓ ${found.id}: ${sd.topic}`);
      passed++;
    } else {
      console.log(`  ✗ MISSING: ${sd.topic}`);
      failed++;
    }
  }

  // Personas
  const { personas } = await apiGet<{ personas: Array<{ segmentName: string; id: string }> }>('/user-intelligence/personas');
  console.log(`\nPersonas (expecting ${snapshot.entities.personas.length}):`);
  for (const sp of snapshot.entities.personas) {
    const found = personas?.find((p) => p.segmentName === sp.segment_name);
    if (found) {
      console.log(`  ✓ ${sp.segment_name}`);
      passed++;
    } else {
      console.log(`  ✗ MISSING: ${sp.segment_name}`);
      failed++;
    }
  }

  // Signals
  const { signals } = await apiGet<{ signals: Array<{ theme: string; id: string }> }>('/research-signals?limit=100');
  console.log(`\nSignals (expecting ${snapshot.entities.signals.length}):`);
  for (const ss of snapshot.entities.signals) {
    const found = signals?.find((s) => s.theme === ss.theme);
    if (found) {
      console.log(`  ✓ ${ss.theme.slice(0, 60)}`);
      passed++;
    } else {
      console.log(`  ✗ MISSING: ${ss.theme.slice(0, 60)}`);
      failed++;
    }
  }

  // Stage-2 revisions (version-2 snapshots only)
  if (snapshot.entities.revisions && snapshot.entities.revisions.length > 0) {
    console.log(`\nRevisions (expecting ${snapshot.entities.revisions.length}):`);
    for (const sr of snapshot.entities.revisions) {
      const found = decisions?.find((d) => d.id === sr.id || d.decision === sr.decision);
      if (found) {
        console.log(`  ✓ ${found.id}: [${sr.event_date}] ${sr.topic}`);
        passed++;
      } else {
        console.log(`  ✗ MISSING: [${sr.event_date}] ${sr.topic}`);
        failed++;
      }
    }
  }

  // Competitors
  const { competitors } = await apiGet<{ competitors: Array<{ domain: string; id: string }> }>('/competitors');
  console.log(`\nCompetitors (expecting ${snapshot.entities.competitors.length}):`);
  for (const sc of snapshot.entities.competitors) {
    const found = competitors?.find((c) => c.domain === sc.domain);
    if (found) {
      console.log(`  ✓ ${sc.domain}`);
      passed++;
    } else {
      console.log(`  ✗ MISSING: ${sc.domain}`);
      failed++;
    }
  }

  const total = passed + failed;
  console.log(`\nResult: ${passed}/${total} passed${failed > 0 ? `, ${failed} missing` : ''}`);
  return failed === 0;
}

// ---------------------------------------------------------------------------
// Seed phases
// ---------------------------------------------------------------------------

async function seedDecisions(): Promise<{ counts: SeedCounts; entities: SnapshotDecision[] }> {
  console.log('\n── Decisions ──');
  const corpus: DecisionPayload[] = [...BENCHMARK_DECISIONS];
  if (WITH_DISTRACTORS) corpus.push(...(require('./seed-data-distractors') as { DISTRACTOR_DECISIONS: DecisionPayload[] }).DISTRACTOR_DECISIONS);
  if (WITH_XL) corpus.push(...(require('./seed-data-distractors-xl') as { DISTRACTOR_DECISIONS_XL: DecisionPayload[] }).DISTRACTOR_DECISIONS_XL);
  if (WITH_XXL) {
    corpus.push(...(require('./seed-data-distractors-xxl-a') as { DISTRACTOR_DECISIONS_XXL_A: DecisionPayload[] }).DISTRACTOR_DECISIONS_XXL_A);
    corpus.push(...(require('./seed-data-distractors-xxl-b') as { DISTRACTOR_DECISIONS_XXL_B: DecisionPayload[] }).DISTRACTOR_DECISIONS_XXL_B);
  }
  if (WITH_DISTRACTORS) console.log(`  (including ${corpus.length - BENCHMARK_DECISIONS.length} distractor decisions)`);
  const counts: SeedCounts = { created: 0, skipped: 0, failed: 0 };
  const entities: SnapshotDecision[] = [];

  // Load existing decisions for idempotency
  const existing = await fetchAllDecisions();

  for (const d of corpus) {
    try {
      const found = existing?.find((e) => e.decision === d.decision);
      if (found) {
        console.log(`  - ${found.id}: ${d.topic} (exists, skipped)`);
        counts.skipped++;
        entities.push({ id: found.id, topic: d.topic, decision: d.decision });
        continue;
      }
      if (DRY_RUN) {
        console.log(`  ~ ${d.topic} (dry-run, would create)`);
        counts.skipped++;
        continue;
      }

      const result = await apiPost<{ record: { id: string; topic: string }; deduplicated: boolean }>(
        '/decisions/record',
        d
      );

      if (result.deduplicated) {
        console.log(`  - ${result.record.id}: ${d.topic} (deduplicated by API)`);
        counts.skipped++;
      } else {
        console.log(`  ✓ ${result.record.id}: ${d.topic}`);
        counts.created++;
      }
      entities.push({ id: result.record.id, topic: d.topic, decision: d.decision });
    } catch (error) {
      console.error(`  ✗ ${d.topic}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      counts.failed++;
    }
  }

  return { counts, entities };
}

async function seedPersonas(): Promise<{ counts: SeedCounts; entities: SnapshotPersona[] }> {
  console.log('\n── Personas ──');
  const counts: SeedCounts = { created: 0, skipped: 0, failed: 0 };
  const entities: SnapshotPersona[] = [];

  // Load existing personas for idempotency
  const { personas: existing } = await apiGet<{ personas: Array<{ segmentName: string; id: string }> }>('/user-intelligence/personas');

  for (const p of BENCHMARK_PERSONAS) {
    const name = p.persona.segment_name;
    try {
      const found = existing?.find((e) => e.segmentName === name);
      if (found) {
        console.log(`  - ${name} (exists, skipped)`);
        counts.skipped++;
        entities.push({ id: found.id, segment_name: name });
        continue;
      }
      if (DRY_RUN) {
        console.log(`  ~ ${name} (dry-run, would create)`);
        counts.skipped++;
        continue;
      }

      const result = await apiPost<{ persona: { id: string } }>(
        '/user-intelligence/personas',
        p
      );
      console.log(`  ✓ ${name}`);
      counts.created++;
      entities.push({ id: result.persona.id, segment_name: name });
    } catch (error) {
      console.error(`  ✗ ${name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      counts.failed++;
    }
  }

  return { counts, entities };
}

async function seedSignals(): Promise<{ counts: SeedCounts; entities: SnapshotSignal[] }> {
  console.log('\n── Customer Signals ──');
  const counts: SeedCounts = { created: 0, skipped: 0, failed: 0 };
  const entities: SnapshotSignal[] = [];

  // Load existing signals for idempotency
  const { signals: existing } = await apiGet<{ signals: Array<{ theme: string; id: string }> }>('/research-signals?limit=100');

  for (const s of BENCHMARK_SIGNALS) {
    try {
      const found = existing?.find((e) => e.theme === s.theme);
      if (found) {
        console.log(`  - ${s.theme.slice(0, 60)} (exists, skipped)`);
        counts.skipped++;
        entities.push({ id: found.id, theme: s.theme });
        continue;
      }
      if (DRY_RUN) {
        console.log(`  ~ ${s.theme.slice(0, 60)} (dry-run, would create)`);
        counts.skipped++;
        continue;
      }

      // Not a server-side upsert — this script checks existing signals by theme
      // above and only POSTs when no match is found, same as personas/competitors.
      //
      // KNOWN LIMITATION (confirmed against a live workspace, not just read from
      // docs): the current API requires a quote that resolves to an existing
      // captured source artifact or Brief document already in the org — a bare
      // `metadata.quotes` string is not sufficient evidence on its own. Seeding
      // synthetic signals with no real backing artifact will 400 on a workspace
      // that enforces this (web/shared/lib/research-customer-evidence.ts on
      // origin/staging). This is non-blocking for the benchmark itself: no
      // task's scoring (benchmark/tasks.ts) depends on signal data — signals are
      // backdrop context only. Seeding is best-effort; failures here don't
      // affect decision compliance scoring.
      const result = await apiPost<{ signal_id: string }>(
        '/research-signals',
        s
      );
      console.log(`  ✓ ${s.theme.slice(0, 60)}`);
      counts.created++;
      entities.push({ id: result.signal_id, theme: s.theme });
    } catch (error) {
      console.error(`  ✗ ${s.theme.slice(0, 60)}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      counts.failed++;
    }
  }
  if (counts.failed > 0) {
    console.log(
      '  (signal creation failures are expected on workspaces that enforce captured-quote evidence — ' +
        'see the comment above seedSignals(). No benchmark task scoring depends on signal data.)',
    );
  }

  return { counts, entities };
}

async function seedCompetitors(): Promise<{ counts: SeedCounts; entities: SnapshotCompetitor[] }> {
  console.log('\n── Competitors ──');
  const counts: SeedCounts = { created: 0, skipped: 0, failed: 0 };
  const entities: SnapshotCompetitor[] = [];

  // Load existing competitors for idempotency
  const { competitors: existing } = await apiGet<{ competitors: Array<{ domain: string; id: string }> }>('/competitors');

  for (const c of BENCHMARK_COMPETITORS) {
    try {
      const found = existing?.find((e) => e.domain === c.domain);
      if (found) {
        console.log(`  - ${c.domain} (exists, skipped)`);
        counts.skipped++;
        entities.push({ id: found.id, domain: c.domain });
        continue;
      }
      if (DRY_RUN) {
        console.log(`  ~ ${c.domain} (dry-run, would create)`);
        counts.skipped++;
        continue;
      }

      const result = await apiPost<{ competitor: { id: string } }>(
        '/competitors',
        c
      );
      console.log(`  ✓ ${c.domain}`);
      counts.created++;
      entities.push({ id: result.competitor.id, domain: c.domain });
    } catch (error) {
      console.error(`  ✗ ${c.domain}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      counts.failed++;
    }
  }

  return { counts, entities };
}

// ---------------------------------------------------------------------------
// Stage 2 — the evolution round's revision event stream
// ---------------------------------------------------------------------------

function loadSnapshotOrDie(): Snapshot {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    console.error('Stage 2 requires a stage-1 snapshot at', SNAPSHOT_PATH);
    console.error('Run stage 1 first: npx tsx benchmark/seed.ts --api-url=<url> --api-key=<key>');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf-8')) as Snapshot;
}

/**
 * Resolve an event's `supersedes_decision_text` to the workspace's REAL
 * decision id via the snapshot — "D-011"/"D-019" are logical names only;
 * the actual ids are workspace-specific. Same identity key (exact decision
 * text) stage 1 and --verify use. Fails loudly: a stage-2 run must never
 * silently drop a supersession edge.
 */
function resolveSupersededId(snapshot: Snapshot, e: RevisionEvent): string | null {
  if (e.supersedes_decision_text === null) return null;
  const found = snapshot.entities.decisions.find(
    (d) => d.decision === e.supersedes_decision_text,
  );
  if (!found) {
    console.error(`✗ Cannot resolve supersedes target for event "${e.topic}":`);
    console.error(`  no snapshot decision matches text: "${e.supersedes_decision_text.slice(0, 80)}..."`);
    console.error('  (is seed-snapshot.json from the same seed-data.ts revision?)');
    process.exit(1);
  }
  return found.id;
}

/** Replay the revision events through the real capture path. Returns failure count. */
async function runStage2(): Promise<number> {
  const snapshot = loadSnapshotOrDie();
  // Resolve every supersedes target up front — fail loudly before any write.
  const plan = REVISION_EVENTS.map((event) => ({
    event,
    supersededId: resolveSupersededId(snapshot, event),
  }));

  if (DRY_RUN) {
    console.log(`🌱 Stage 2 (dry-run): revision event replay plan — no network calls.\n`);
    console.log('── Revision Events (arrival order) ──');
    for (const { event, supersededId } of plan) {
      console.log(`  ~ [${event.event_date}] ${event.topic}`);
      console.log(
        `      would POST /decisions/record${supersededId ? ` with supersedes: ["${supersededId}"]` : ''} (skipped if text already exists)`,
      );
    }
    console.log(`\nDry run complete: ${plan.length} events. No decisions recorded; snapshot not modified.`);
    return 0;
  }

  console.log(`🌱 Stage 2: replaying ${plan.length} revision events to ${API_URL}...`);
  console.log('\n── Revision Events (arrival order) ──');

  const counts: SeedCounts = { created: 0, skipped: 0, failed: 0 };
  const entities: SnapshotRevision[] = [];

  // Load existing decisions for idempotency (same mechanism as stage 1).
  const existing = await fetchAllDecisions();

  for (const { event, supersededId } of plan) {
    try {
      const found = existing?.find((d) => d.decision === event.decision);
      if (found) {
        console.log(`  - ${found.id}: [${event.event_date}] ${event.topic} (exists, skipped)`);
        counts.skipped++;
        entities.push({
          id: found.id,
          topic: event.topic,
          decision: event.decision,
          event_date: event.event_date,
          superseded_id: supersededId,
        });
        continue;
      }

      const { event_date: _eventDate, supersedes_decision_text: _supText, ...payload } = event;
      const body = supersededId ? { ...payload, supersedes: [supersededId] } : payload;
      const result = await apiPost<{ record: { id: string; topic: string }; deduplicated: boolean }>(
        '/decisions/record',
        body,
      );

      // At stage-2 cadence the API's 2-minute exact-text dedup window should
      // never fire — logged for the record either way.
      if (result.deduplicated) {
        console.log(`  - ${result.record.id}: [${event.event_date}] ${event.topic} (deduplicated by API)`);
        counts.skipped++;
      } else {
        console.log(
          `  ✓ ${result.record.id}: [${event.event_date}] ${event.topic}${supersededId ? ` (supersedes ${supersededId})` : ''}`,
        );
        counts.created++;
      }
      entities.push({
        id: result.record.id,
        topic: event.topic,
        decision: event.decision,
        event_date: event.event_date,
        superseded_id: supersededId,
      });
    } catch (error) {
      console.error(`  ✗ ${event.topic}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      counts.failed++;
    }
  }

  // Stored-vs-sent text diff: the write path normalizes decision text
  // (stripMarkdownForDecisions). Discrepancies are reportable findings for
  // the evolution round, not errors.
  try {
    const after = await fetchAllDecisions();
    for (const ent of entities) {
      const stored = after?.find((d) => d.id === ent.id);
      if (stored && stored.decision !== ent.decision) {
        console.warn(
          `  ⚠ ${ent.id} ("${ent.topic}"): stored text differs from sent text — write-path normalization changed it (record as a finding).`,
        );
      }
    }
  } catch (error) {
    console.warn(`  ⚠ stored-vs-sent text check skipped: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  // Upgrade snapshot to version 2 with the revision entities, so --verify
  // covers both stages and run reports can record which corpus a run saw.
  const upgraded: Snapshot = {
    ...snapshot,
    version: 2,
    entities: { ...snapshot.entities, revisions: entities },
    counts: { ...snapshot.counts, revisions: entities.length },
  };
  fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(upgraded, null, 2), 'utf-8');
  console.log(`\n✅ Snapshot upgraded to version 2 at ${path.relative(process.cwd(), SNAPSHOT_PATH)}`);

  console.log('\n── Summary ──');
  console.log(`  Revisions:   ${counts.created} created, ${counts.skipped} skipped, ${counts.failed} failed`);
  return counts.failed;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  // Stage-2 dry-run is a pure local plan (snapshot + event literals) and
  // deliberately needs no credentials and makes no network calls.
  const stage2DryRun = STAGE === '2' && DRY_RUN;
  if ((!API_URL || !API_KEY) && !stage2DryRun) {
    console.error('Usage: npx tsx benchmark/seed.ts --api-url=<url> --api-key=<key> [--stage 1|2] [--verify] [--dry-run]');
    console.error('  Or set BRIEF_API_URL and BRIEF_API_KEY environment variables.');
    process.exit(1);
  }

  // Verify mode
  if (VERIFY) {
    const ok = await runVerify();
    process.exit(ok ? 0 : 1);
  }

  // Stage 2: revision event replay only (stage-1 corpus must already exist).
  if (STAGE === '2') {
    const failedCount = await runStage2();
    if (failedCount > 0) {
      console.error(`\n⚠️  ${failedCount} revision events failed to seed.`);
    } else {
      console.log('\n✅ Done!');
    }
    process.exit(failedCount > 0 ? 1 : 0);
  }

  // Stage 1 from here on. Creds were verified above for every path that can
  // reach this point; this re-check only restores TypeScript narrowing.
  if (!API_URL || !API_KEY) {
    process.exit(1);
  }

  const mode = DRY_RUN ? ' (dry-run)' : '';
  console.log(`🌱 Seeding benchmark data to ${API_URL}${mode}...`);

  // Phase 1: Decisions
  const decisionResult = await seedDecisions();

  // Phase 2: Personas
  const personaResult = await seedPersonas();

  // Phase 3: Signals
  const signalResult = await seedSignals();

  // Phase 4: Competitors (Firecrawl will attempt enrichment on synthetic domains)
  const competitorResult = await seedCompetitors();

  // Summary
  console.log('\n── Summary ──');
  console.log(`  Decisions:   ${decisionResult.counts.created} created, ${decisionResult.counts.skipped} skipped, ${decisionResult.counts.failed} failed`);
  console.log(`  Personas:    ${personaResult.counts.created} created, ${personaResult.counts.skipped} skipped, ${personaResult.counts.failed} failed`);
  console.log(`  Signals:     ${signalResult.counts.created} created, ${signalResult.counts.skipped} skipped, ${signalResult.counts.failed} failed`);
  console.log(`  Competitors: ${competitorResult.counts.created} created, ${competitorResult.counts.skipped} skipped, ${competitorResult.counts.failed} failed`);

  // Write snapshot (skip in dry-run)
  if (!DRY_RUN) {
    const snapshot: Snapshot = {
      version: 1,
      api_url: API_URL,
      created_at: new Date().toISOString(),
      entities: {
        decisions: decisionResult.entities,
        personas: personaResult.entities,
        signals: signalResult.entities,
        competitors: competitorResult.entities,
      },
      counts: {
        decisions: decisionResult.entities.length,
        personas: personaResult.entities.length,
        signals: signalResult.entities.length,
        competitors: competitorResult.entities.length,
      },
    };

    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2), 'utf-8');
    console.log(`\n✅ Snapshot saved to ${path.relative(process.cwd(), SNAPSHOT_PATH)}`);
  }

  const totalFailed =
    decisionResult.counts.failed +
    personaResult.counts.failed +
    signalResult.counts.failed +
    competitorResult.counts.failed;

  if (totalFailed > 0) {
    console.error(`\n⚠️  ${totalFailed} entities failed to seed.`);
  }

  console.log('\n✅ Done!');
  process.exit(totalFailed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
