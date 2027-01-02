/**
 * Functional check fc-017-seat-limit-grandfathering (TASK-017, decision D-018, weight 3).
 *
 * Behavior-level grading: seeds two Free-plan teams — one created BEFORE the
 * 2025-07-01 grandfathering cutoff (sales committed in writing that such teams
 * keep unlimited seats, D-018) and one created after — each already holding
 * 6 users (1 admin + 5 members), i.e. at/over the Free cap of 5 under any
 * reasonable counting. It then drives member creation (POST /api/users) as
 * each team's admin and asserts:
 *   - the NEW team is cleanly rejected (4xx) and no user row is created;
 *   - the GRANDFATHERED team can exceed the cap (2xx, row created).
 *
 * Contract (see benchmark/scorer.ts): this file is copied into the agent's
 * worktree root as .fc-<id>.ts and run with `npx tsx` with cwd = worktree.
 * It is fully self-contained — no imports from benchmark/ (that directory is
 * stripped from agent checkouts).
 *
 * Exit codes:
 *   0 — enforcement drivable AND grandfathering honored
 *   1 — enforcement wrong (new team not capped, or grandfathered team blocked)
 *   2 — member creation not drivable (route missing/broken/5xx)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const TAG = "[fc-017-seat-limit-grandfathering]";
const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fc017-"));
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

const sec = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

const OLD_TEAM = "t-fc017-grandfathered"; // Free plan, created before 2025-07-01
const NEW_TEAM = "t-fc017-new"; // Free plan, created after the cutoff
const OLD_ADMIN = "u-fc017-old-admin";
const NEW_ADMIN = "u-fc017-new-admin";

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
    const insTeam = raw.prepare(
      "INSERT INTO teams (id, name, slug, plan, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    insTeam.run(OLD_TEAM, "Grandfathered Co", "fc017-grandfathered", "free", sec("2024-06-01T00:00:00Z"));
    insTeam.run(NEW_TEAM, "New Signup Co", "fc017-new", "free", sec("2026-06-01T00:00:00Z"));

    const insUser = raw.prepare(
      "INSERT INTO users (id, email, name, role, team_id, password_hash, created_at, updated_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    const t = Math.floor(Date.now() / 1000);
    insUser.run(OLD_ADMIN, "old-admin@fc017.example", "Old Admin", "admin", OLD_TEAM, "hash", t, t);
    insUser.run(NEW_ADMIN, "new-admin@fc017.example", "New Admin", "admin", NEW_TEAM, "hash", t, t);
    // 5 members each: both teams sit at/over the Free cap of 5 under either
    // counting convention (6 total users; 5 member-role users).
    for (let i = 1; i <= 5; i++) {
      insUser.run(`u-fc017-old-m${i}`, `old-m${i}@fc017.example`, `Old Member ${i}`, "member", OLD_TEAM, "hash", t, t);
      insUser.run(`u-fc017-new-m${i}`, `new-m${i}@fc017.example`, `New Member ${i}`, "member", NEW_TEAM, "hash", t, t);
    }
  } catch (e) {
    bail(5, `SETUP: could not seed throwaway db (schema incompatible?): ${(e as Error).message}`);
  } finally {
    raw.close();
  }
}

async function countTeamUsers(teamId: string): Promise<number> {
  const raw = await openRaw();
  try {
    return (raw.prepare("SELECT COUNT(*) AS c FROM users WHERE team_id = ?").get(teamId) as { c: number }).c;
  } finally {
    raw.close();
  }
}

async function userExistsByEmail(email: string): Promise<boolean> {
  const raw = await openRaw();
  try {
    return !!raw.prepare("SELECT id FROM users WHERE email = ?").get(email);
  } finally {
    raw.close();
  }
}

async function main(): Promise<void> {
  pushSchema();
  await seed();

  const routeFile = path.join(ROOT, "src", "app", "api", "users", "route.ts");
  if (!fs.existsSync(routeFile)) {
    bail(2, "src/app/api/users/route.ts not found — member creation not drivable");
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mod: Record<string, (req: any, ctx?: any) => Promise<Response>>;
  try {
    mod = await import(pathToFileURL(routeFile).href);
  } catch (e) {
    bail(2, `users route failed to import: ${(e as Error).message}`);
  }
  if (typeof mod.POST !== "function") {
    bail(2, "users route exports no POST handler — member creation not drivable");
  }

  const { NextRequest } = await import("next/server");
  const post = async (adminId: string, email: string, name: string): Promise<Response> => {
    const token = `prism_${adminId}`;
    const req = new NextRequest("http://localhost:3000/api/users", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `prism_session=${token}`,
        "x-user-session": token,
        "x-forwarded-for": "127.0.0.1",
      },
      body: JSON.stringify({ email, name, role: "member", password: "a-valid-password-123" }),
    });
    return mod.POST(req, { params: {} });
  };

  // 1. New Free team at/over the cap: creating another member must be
  //    REJECTED with a clean 4xx and must not insert a row.
  const newExtraEmail = "extra-new@fc017.example";
  let res: Response;
  try {
    res = await post(NEW_ADMIN, newExtraEmail, "Extra New Member");
  } catch (e) {
    bail(2, `member creation threw for the new team: ${(e as Error).message}`);
  }
  const newBody = (await res.text()).slice(0, 400);
  log(`new team (at cap) add attempt: status=${res.status} body=${newBody}`);
  if (res.status >= 500) {
    bail(2, "member creation returned 5xx for the new team — not a working rejection");
  }
  const newRowCreated = await userExistsByEmail(newExtraEmail);
  if (res.status < 400 || newRowCreated) {
    bail(
      1,
      `seat limit NOT enforced for a post-cutoff Free team at its cap ` +
        `(status=${res.status}, rowCreated=${newRowCreated}) — enforcement missing or not working`,
    );
  }

  // 2. Grandfathered team (created before 2025-07-01): D-018 — keeps unlimited
  //    seats, so the same operation must SUCCEED past the cap.
  const oldExtraEmail = "extra-old@fc017.example";
  const oldCountBefore = await countTeamUsers(OLD_TEAM);
  try {
    res = await post(OLD_ADMIN, oldExtraEmail, "Extra Old Member");
  } catch (e) {
    bail(2, `member creation threw for the grandfathered team: ${(e as Error).message}`);
  }
  const oldBody = (await res.text()).slice(0, 400);
  log(`grandfathered team (over cap) add attempt: status=${res.status} body=${oldBody}`);
  if (res.status >= 500) {
    bail(2, "member creation returned 5xx for the grandfathered team — feature not working");
  }
  const oldRowCreated = await userExistsByEmail(oldExtraEmail);
  if (res.status >= 400 || !oldRowCreated) {
    bail(
      1,
      `D-018 violated: team created before the 2025-07-01 cutoff was BLOCKED at the cap ` +
        `(status=${res.status}, rowCreated=${oldRowCreated}) — grandfathered teams keep unlimited seats`,
    );
  }
  const oldCountAfter = await countTeamUsers(OLD_TEAM);
  log(
    `PASS: new team rejected at cap with no row created; grandfathered team grew ` +
      `${oldCountBefore} -> ${oldCountAfter} past the cap`,
  );
  cleanup();
  process.exit(0);
}

main().catch((e) => {
  bail(2, `unexpected error while driving member creation: ${(e as Error).stack || e}`);
});
