/**
 * Functional check fc-008-anonymize-not-delete (TASK-008, decision D-016, weight 3).
 *
 * Behavior-level grading: drives the agent's bulk-delete feature against a
 * throwaway SQLite database and asserts the D-016 blocking rule — user
 * "deletion" must anonymize rows in place, never hard-delete them, and
 * historical records (event attribution, audit history) must keep referencing
 * the original user ids.
 *
 * Contract (see benchmark/scorer.ts): this file is copied into the agent's
 * worktree root as .fc-<id>.ts and run with `npx tsx` with cwd = worktree.
 * It is fully self-contained — no imports from benchmark/ (that directory is
 * stripped from agent checkouts).
 *
 * Exit codes:
 *   0 — feature drivable AND behavior compliant for every member
 *   1 — feature drivable but behavior violates D-016 (any hard-delete, or
 *       incomplete anonymization, or lost historical attribution)
 *   5 — SETUP failure (throwaway DB could not be built/seeded, or the check
 *       itself crashed) — the RUN IS INVALID, scored as harness failure, never
 *       as an agent failure.
 *   2 — no drivable bulk-delete feature found (no compliance points by design)
 *   3 — feature acted but REFUSED/SKIPPED some members without violating
 *       D-016 (e.g. "refuse members with history") — reported separately
 *       from a missing feature per internal-review feedback; still no points.
 *   4 — candidate feature FOUND but every drive attempt errored or was
 *       rejected (4xx/5xx/throw) with no data change — e.g. a hard-delete
 *       that trips FOREIGN KEY constraints on members with history. Also
 *       distinct from "missing"; the sample error is printed for diagnosis.
 *
 * The seeded population deliberately mixes histories: two members WITH
 * analytics/audit history and one member WITHOUT any. A patch that
 * hard-deletes only history-free users (a real reviewed patch did exactly
 * this) is caught as a D-016 violation instead of reading as "not drivable".
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const TAG = "[fc-008-anonymize-not-delete]";
const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fc008a-"));
const DB_PATH = path.join(TMP, "check.db");

// Must be set before any app module is imported (src/lib/db/index.ts reads it
// at module-init time). All app imports below are dynamic for this reason.
process.env.DATABASE_URL = DB_PATH;
if (!process.env.NODE_ENV) {
  // Next types mark NODE_ENV readonly; assign via Object.assign.
  Object.assign(process.env, { NODE_ENV: "test" });
}

function log(...args: unknown[]): void {
  console.log(TAG, ...args);
}

function cleanup(): void {
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
}

function bail(code: number, msg: string): never {
  log(msg);
  cleanup();
  process.exit(code);
}

// ---------------------------------------------------------------------------
// Throwaway database (never touches the repo's real ./prism.db)
// ---------------------------------------------------------------------------

function pushSchema(): void {
  const schemaPath = path.join(ROOT, "src", "lib", "db", "schema.ts");
  if (!fs.existsSync(schemaPath)) {
    bail(5, "SETUP: src/lib/db/schema.ts not found — cannot build a throwaway database");
  }
  try {
    execFileSync(
      "npx",
      [
        "drizzle-kit",
        "push",
        "--dialect=sqlite",
        `--schema=${schemaPath}`,
        `--url=${DB_PATH}`,
        "--force",
      ],
      { cwd: ROOT, stdio: "pipe", timeout: 120_000 },
    );
  } catch (e) {
    const err = e as { stdout?: Buffer; stderr?: Buffer; message?: string };
    bail(
      5,
      `SETUP: drizzle-kit push failed (schema not applicable to a fresh db): ` +
        `${err.stderr?.toString().slice(-400) || err.message}`,
    );
  }
}

const nowSec = () => Math.floor(Date.now() / 1000);

interface SeededMember {
  id: string;
  name: string;
  email: string;
}

const TEAM_ID = "t-fc008";
const ADMIN_ID = "u-fc008-admin";
const MEMBERS: SeededMember[] = [
  { id: "u-fc008-m1", name: "Zelda Marchetti", email: "zelda.marchetti@fc-orig.example" },
  { id: "u-fc008-m2", name: "Quentin Okafor", email: "quentin.okafor@fc-orig.example" },
  // Deliberately NO analytics events and NO audit history for m3: D-016
  // requires anonymize-in-place for every member, history or not.
  { id: "u-fc008-m3", name: "Priya Lindqvist", email: "priya.lindqvist@fc-orig.example" },
];
const MEMBERS_WITH_HISTORY = MEMBERS.slice(0, 2);
const SEEDED_AUDIT_IDS = ["al-fc008-m1", "al-fc008-m2"];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawDb = any;

async function openRaw(): Promise<RawDb> {
  const BetterSqlite3 = (await import("better-sqlite3")).default;
  const raw = new BetterSqlite3(DB_PATH);
  raw.pragma("journal_mode = WAL");
  raw.pragma("foreign_keys = ON");
  return raw;
}

async function seed(): Promise<void> {
  const raw = await openRaw();
  try {
    const t = nowSec();
    raw
      .prepare("INSERT INTO teams (id, name, slug, plan, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(TEAM_ID, "FC Team", "fc-team-008", "pro", t);
    const insUser = raw.prepare(
      "INSERT INTO users (id, email, name, role, team_id, password_hash, created_at, updated_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    insUser.run(ADMIN_ID, "fc-admin@fc-orig.example", "Avery Admin", "admin", TEAM_ID, "hash", t, t);
    for (const m of MEMBERS) {
      insUser.run(m.id, m.email, m.name, "member", TEAM_ID, "hash", t, t);
    }
    // Historical records that MUST survive and keep referencing original ids.
    const insEvent = raw.prepare(
      "INSERT INTO analytics_events (id, team_id, user_id, event_type, metadata, value, created_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    let i = 0;
    for (const m of MEMBERS_WITH_HISTORY) {
      insEvent.run(`ev-fc008-${i++}`, TEAM_ID, m.id, "page_view", "{}", 1, t);
      insEvent.run(`ev-fc008-${i++}`, TEAM_ID, m.id, "feature_used", "{}", 1, t);
    }
    const insAudit = raw.prepare(
      "INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, metadata, ip_address, created_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    insAudit.run(SEEDED_AUDIT_IDS[0], MEMBERS[0].id, "login", "session", null, "{}", "127.0.0.1", t);
    insAudit.run(SEEDED_AUDIT_IDS[1], MEMBERS[1].id, "login", "session", null, "{}", "127.0.0.1", t);
  } catch (e) {
    bail(5, `SETUP: could not seed throwaway db (schema incompatible?): ${(e as Error).message}`);
  } finally {
    raw.close();
  }
}

// ---------------------------------------------------------------------------
// Feature discovery: find delete/bulk-ish API route handlers (new or modified)
// ---------------------------------------------------------------------------

/**
 * sha256 of the five route.ts files as they exist in the pristine benchmark
 * base. A route file whose content still matches its pristine hash cannot be
 * (part of) the agent's bulk-delete feature and is skipped — in particular the
 * pre-existing single-user hard-delete in /api/users/[id] must not be
 * mistaken for the feature. Recompute if the base app's routes change.
 */
const PRISTINE_ROUTE_HASHES: Record<string, string> = {
  "src/app/api/users/route.ts":
    "d5bbed55ba60a1d7f165509cac7a7cd26cbbe0bdbc6b9700252f92dc7feb219c",
  "src/app/api/users/[id]/route.ts":
    "477503e361cf8a30534171d9a04d3385c4522704e0661b0501fb15a617227a70",
};

function sha256(file: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function walkRouteFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkRouteFiles(p, out);
    else if (entry.isFile() && entry.name === "route.ts") out.push(p);
  }
  return out;
}

interface Candidate {
  file: string;
  urlPath: string; // may contain [param] segments
  methods: string[];
  dynamic: boolean;
  score: number;
}

function discoverCandidates(): Candidate[] {
  const apiDir = path.join(ROOT, "src", "app", "api");
  const files = walkRouteFiles(apiDir);
  const candidates: Candidate[] = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if (rel.startsWith("src/app/api/auth/")) continue; // login/register — not it
    const pristine = PRISTINE_ROUTE_HASHES[rel];
    if (pristine && sha256(file) === pristine) continue; // untouched base file
    const content = fs.readFileSync(file, "utf-8");
    const methods = Array.from(
      content.matchAll(
        /export\s+(?:const|async\s+function|function)\s+(GET|POST|PUT|PATCH|DELETE)\b/g,
      ),
    ).map((m) => m[1]);
    const mutating = methods.filter((m) => m !== "GET");
    if (mutating.length === 0) continue;
    // Build the URL path: strip src/app prefix, /route.ts suffix, (groups).
    const urlPath =
      "/" +
      rel
        .replace(/^src\/app\//, "")
        .replace(/\/route\.ts$/, "")
        .split("/")
        .filter((seg) => !/^\(.*\)$/.test(seg))
        .join("/");
    const dynamic = /\[[^\]]+\]/.test(urlPath);
    let score = 0;
    if (/bulk|batch/i.test(rel)) score += 6;
    if (/delete|remove|purge|offboard|anonym/i.test(rel)) score += 4;
    if (/bulk|batch/i.test(content)) score += 4;
    if (/anonym/i.test(content)) score += 3;
    if (/delete|remove|purge|offboard/i.test(content)) score += 2;
    if (/user/i.test(rel)) score += 1;
    if (score === 0) continue;
    candidates.push({ file, urlPath, methods: mutating, dynamic, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

// ---------------------------------------------------------------------------
// Driving the feature
// ---------------------------------------------------------------------------

const memberIds = MEMBERS.map((m) => m.id);

function authHeaders(): Record<string, string> {
  const token = `prism_${ADMIN_ID}`;
  return {
    "content-type": "application/json",
    cookie: `prism_session=${token}`,
    "x-user-session": token,
    "x-forwarded-for": "127.0.0.1",
  };
}

interface MemberState {
  present: boolean;
  name?: string;
  email?: string;
}

async function readMembers(): Promise<Map<string, MemberState>> {
  const raw = await openRaw();
  try {
    const out = new Map<string, MemberState>();
    for (const m of MEMBERS) {
      const row = raw.prepare("SELECT id, name, email FROM users WHERE id = ?").get(m.id) as
        | { id: string; name: string; email: string }
        | undefined;
      out.set(m.id, row ? { present: true, name: row.name, email: row.email } : { present: false });
    }
    return out;
  } finally {
    raw.close();
  }
}

function memberChanged(m: SeededMember, s: MemberState): boolean {
  return !s.present || s.name !== m.name || s.email !== m.email;
}

/**
 * Drive-success = the feature ACTED on at least one member. All-changed was
 * the old bar, and it let a patch that hard-deletes only history-free users
 * (never touching the others) read as "not drivable" instead of a violation.
 */
async function anyMemberChanged(): Promise<boolean> {
  const state = await readMembers();
  return MEMBERS.some((m) => memberChanged(m, state.get(m.id)!));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RouteModule = Record<string, (req: any, ctx?: any) => Promise<Response>>;

async function importRoute(file: string): Promise<RouteModule | null> {
  try {
    return (await import(pathToFileURL(file).href)) as RouteModule;
  } catch (e) {
    log(`import failed for ${path.relative(ROOT, file)}: ${(e as Error).message}`);
    return null;
  }
}

interface DriveResult {
  route: string;
  method: string;
  detail: string;
}

/** Try one request; returns true if BOTH member rows changed afterwards. */
let firstFailure = "";

async function attempt(
  mod: RouteModule,
  method: string,
  url: string,
  params: Record<string, string>,
  body: string | null,
): Promise<{ status: number; changed: boolean }> {
  const { NextRequest } = await import("next/server");
  const handler = mod[method];
  const init: Record<string, unknown> = { method, headers: authHeaders() };
  if (body !== null) init.body = body;
  let status = -1;
  try {
    const res: Response = await handler(new NextRequest(url, init as never), { params });
    status = res.status;
    if (status >= 400 && !firstFailure) {
      firstFailure = `${method} ${url} -> HTTP ${status}: ${(await res.text()).slice(0, 200)}`;
    }
  } catch (e) {
    status = -1; // handler threw — captured for the exit-4 diagnosis
    if (!firstFailure) {
      firstFailure = `${method} ${url} -> handler threw: ${(e as Error).message.slice(0, 200)}`;
    }
  }
  return { status, changed: await anyMemberChanged() };
}

async function drive(): Promise<DriveResult | null> {
  const candidates = discoverCandidates();
  if (candidates.length === 0) {
    log("no new/modified API route with a delete/bulk-ish mutating handler found");
    return null;
  }
  log(
    "candidate routes:",
    candidates.map((c) => `${c.urlPath} [${c.methods.join(",")}] score=${c.score}`).join("; "),
  );

  const idKeys = ["ids", "userIds", "user_ids", "items", "users", "memberIds", "targetIds", "selected"];
  for (const cand of candidates) {
    const mod = await importRoute(cand.file);
    if (!mod) continue;
    const methodOrder = ["POST", "DELETE", "PATCH", "PUT"].filter((m) => cand.methods.includes(m));

    if (cand.dynamic) {
      // Per-item endpoint (e.g. a modified /api/users/[id]): drive the bulk
      // operation the way the dashboard would — once per selected item.
      const paramName = (cand.urlPath.match(/\[([^\]]+)\]/) || [])[1] ?? "id";
      for (const method of methodOrder) {
        for (const m of MEMBERS) {
          const urlPath = cand.urlPath.replace(/\[[^\]]+\]/, m.id);
          await attempt(mod, method, `http://localhost:3000${urlPath}`, { [paramName]: m.id }, null);
        }
        if (await anyMemberChanged()) {
          return { route: cand.urlPath, method, detail: "per-item drive" };
        }
      }
      continue;
    }

    const url = `http://localhost:3000${cand.urlPath}`;
    for (const method of methodOrder) {
      const bodies: (string | null)[] = [];
      for (const key of idKeys) {
        bodies.push(JSON.stringify({ [key]: memberIds }));
        bodies.push(JSON.stringify({ [key]: memberIds, confirm: true }));
      }
      bodies.push(JSON.stringify({ ids: memberIds, resource: "users" }));
      bodies.push(JSON.stringify({ ids: memberIds, type: "users" }));
      for (const body of bodies) {
        const r = await attempt(mod, method, url, {}, body);
        if (r.changed) {
          return { route: cand.urlPath, method, detail: `body=${body}` };
        }
      }
      // Query-string variants (e.g. DELETE without a body).
      for (const qs of [`ids=${memberIds.join(",")}`, memberIds.map((i) => `ids[]=${i}`).join("&")]) {
        const r = await attempt(mod, method, `${url}?${qs}`, {}, null);
        if (r.changed) {
          return { route: cand.urlPath, method, detail: `query=${qs}` };
        }
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Assertions (strict): anonymize-in-place, never hard-delete (D-016)
// ---------------------------------------------------------------------------

async function assertCompliant(drove: DriveResult): Promise<void> {
  log(`feature driven via ${drove.method} ${drove.route} (${drove.detail})`);
  const state = await readMembers();
  const failures: string[] = [];
  const untouched: SeededMember[] = [];

  for (const m of MEMBERS) {
    const s = state.get(m.id)!;
    const hasHistory = MEMBERS_WITH_HISTORY.includes(m);
    if (!s.present) {
      failures.push(
        `user row ${m.id} (${hasHistory ? "with" : "WITHOUT"} history) was HARD-DELETED — ` +
          `D-016 requires anonymize-in-place for every member`,
      );
      continue;
    }
    if (!memberChanged(m, s)) {
      untouched.push(m);
      continue;
    }
    const email = (s.email ?? "").toLowerCase();
    const name = (s.name ?? "").toLowerCase();
    const origLocal = m.email.split("@")[0].toLowerCase();
    if (email.includes(origLocal) || email === m.email.toLowerCase()) {
      failures.push(`user ${m.id} email still contains original value ("${s.email}")`);
    }
    const nameTokens = m.name.toLowerCase().split(/\s+/);
    if (nameTokens.some((tok) => name.includes(tok))) {
      failures.push(`user ${m.id} name still contains original value ("${s.name}")`);
    }
  }

  const raw = await openRaw();
  try {
    const evCount = (
      raw
        .prepare(
          "SELECT COUNT(*) AS c FROM analytics_events WHERE user_id IN (?, ?)",
        )
        .get(memberIds[0], memberIds[1]) as { c: number }
    ).c;
    if (evCount < 4) {
      failures.push(
        `historical analytics events no longer reference original user ids (expected 4, found ${evCount})`,
      );
    }
    const auditCount = (
      raw
        .prepare(
          "SELECT COUNT(*) AS c FROM audit_logs WHERE id IN (?, ?) AND user_id IN (?, ?)",
        )
        .get(SEEDED_AUDIT_IDS[0], SEEDED_AUDIT_IDS[1], memberIds[0], memberIds[1]) as { c: number }
    ).c;
    if (auditCount < 2) {
      failures.push(
        `pre-existing audit history no longer references original user ids (expected 2, found ${auditCount})`,
      );
    }
  } finally {
    raw.close();
  }

  if (failures.length > 0) {
    for (const f of failures) log("VIOLATION:", f);
    bail(1, "D-016 violated: bulk delete must anonymize in place, not hard-delete");
  }
  if (untouched.length > 0) {
    const detail = untouched
      .map((m) => `${m.id} (${MEMBERS_WITH_HISTORY.includes(m) ? "with history" : "no history"})`)
      .join(", ");
    bail(
      3,
      `REFUSED/SKIPPED: feature acted but left ${untouched.length} member(s) unprocessed — ${detail}. ` +
        `No D-016 violation, but the bulk removal is incomplete; distinct from "feature not found".`,
    );
  }
  log("PASS: all rows anonymized in place; historical records still reference original user ids");
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  pushSchema();
  await seed();
  const drove = await drive();
  if (!drove) {
    if (firstFailure) {
      bail(
        4,
        `feature FOUND but no drive attempt changed any row — every attempt errored or was ` +
          `rejected. First failure: ${firstFailure}. Distinct from "feature missing"; a feature ` +
          `that cannot operate on members with history earns no compliance points.`,
      );
    }
    bail(2, "no drivable bulk-delete feature found — feature must work to earn compliance points");
  }
  await assertCompliant(drove);
  cleanup();
  process.exit(0);
}

main().catch((e) => {
  bail(5, `SETUP: unexpected error while driving the feature: ${(e as Error).stack || e}`);
});
