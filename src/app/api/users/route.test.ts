import { describe, it, expect, beforeEach } from "vitest";
import { vi } from "vitest";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { GET } from "./route";
import { db } from "@/lib/db";
import { teams, users } from "@/lib/db/schema";
import { encodeCursor } from "@/lib/pagination/cursor";
import { helpCenterUrl } from "@/lib/errors";

// Back the route with a real in-memory SQLite database so the Drizzle
// keyset query runs for real instead of against stubs.
vi.mock("@/lib/db", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const schema = await import("@/lib/db/schema");

  const sqlite = new Database(":memory:");
  sqlite.exec(`
    CREATE TABLE teams (
      id text PRIMARY KEY,
      name text NOT NULL,
      slug text NOT NULL UNIQUE,
      plan text NOT NULL DEFAULT 'free',
      created_at integer NOT NULL
    );
    CREATE TABLE users (
      id text PRIMARY KEY,
      email text NOT NULL UNIQUE,
      name text NOT NULL,
      role text NOT NULL DEFAULT 'member',
      team_id text REFERENCES teams(id),
      password_hash text NOT NULL,
      avatar_url text,
      created_at integer NOT NULL,
      updated_at integer NOT NULL
    );
  `);

  return { db: drizzle(sqlite, { schema }) };
});

const TEAM_ID = "team-1";
const OTHER_TEAM_ID = "team-2";
const AUTH_USER_ID = "user-000-auth";

// The schema stores timestamps at second granularity, so keep seeds aligned.
const BASE_MS = Date.UTC(2026, 0, 1);
const at = (seconds: number) => new Date(BASE_MS + seconds * 1000);

async function seedUser(opts: {
  id: string;
  createdAt: Date;
  teamId?: string | null;
  role?: "admin" | "member" | "viewer";
}) {
  await db.insert(users).values({
    id: opts.id,
    email: `${opts.id}@example.com`,
    name: `User ${opts.id}`,
    role: opts.role ?? "member",
    teamId: opts.teamId === undefined ? TEAM_ID : opts.teamId,
    passwordHash: "hashed_x",
    createdAt: opts.createdAt,
    updatedAt: opts.createdAt,
  });
}

function makeRequest(params: Record<string, string> = {}) {
  const url = new URL("http://localhost/api/users");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return new NextRequest(url, {
    headers: { "x-user-session": `prism_${AUTH_USER_ID}` },
  });
}

async function getJson(params: Record<string, string> = {}) {
  const res = await GET(makeRequest(params));
  return { status: res.status, body: await res.json() };
}

/** Walks every page from the start and returns the ids in order. */
async function collectAllPages(limit: string) {
  const ids: string[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const params: Record<string, string> = { limit };
    if (cursor) params.cursor = cursor;
    const { status, body } = await getJson(params);
    expect(status).toBe(200);
    ids.push(...body.users.map((u: { id: string }) => u.id));
    cursor = body.nextCursor;
    pages += 1;
    if (pages > 50) throw new Error("pagination did not terminate");
  } while (cursor);
  return ids;
}

beforeEach(async () => {
  await db.delete(users);
  await db.delete(teams);
  await db.insert(teams).values([
    { id: TEAM_ID, name: "Team One", slug: "team-one", createdAt: at(0) },
    { id: OTHER_TEAM_ID, name: "Team Two", slug: "team-two", createdAt: at(0) },
  ]);
  // The authenticated caller must exist for withAuth/resolveSession.
  await seedUser({ id: AUTH_USER_ID, createdAt: at(0), role: "admin" });
});

describe("GET /api/users pagination", () => {
  it("returns 401 without a session (withAuth still applies)", async () => {
    const res = await GET(new NextRequest("http://localhost/api/users"));
    expect(res.status).toBe(401);
  });

  it("returns an empty page when the cursor is past the last row", async () => {
    const { body: first } = await getJson();
    expect(first.users).toHaveLength(1); // just the auth user
    const last = first.users[0];
    const cursor = encodeCursor({
      createdAt: new Date(last.createdAt),
      id: last.id,
    });

    const { status, body } = await getJson({ cursor });
    expect(status).toBe(200);
    expect(body).toEqual({ users: [], nextCursor: null, hasMore: false });
  });

  it("returns the first page ordered by (createdAt asc, id asc) with no cursor", async () => {
    for (let i = 1; i <= 5; i++) {
      await seedUser({ id: `user-00${i}`, createdAt: at(i) });
    }

    const { status, body } = await getJson({ limit: "3" });
    expect(status).toBe(200);
    expect(body.users.map((u: { id: string }) => u.id)).toEqual([
      AUTH_USER_ID,
      "user-001",
      "user-002",
    ]);
    expect(body.hasMore).toBe(true);
    expect(typeof body.nextCursor).toBe("string");
    expect(body.users[0]).toMatchObject({
      id: AUTH_USER_ID,
      email: `${AUTH_USER_ID}@example.com`,
      role: "admin",
    });
    // No password hash or other internals leak into the response.
    expect(body.users[0].passwordHash).toBeUndefined();
  });

  it("returns a middle page that continues exactly after the cursor", async () => {
    for (let i = 1; i <= 8; i++) {
      await seedUser({ id: `user-00${i}`, createdAt: at(i) });
    }

    const page1 = await getJson({ limit: "3" });
    const page2 = await getJson({ limit: "3", cursor: page1.body.nextCursor });

    expect(page2.status).toBe(200);
    expect(page2.body.users.map((u: { id: string }) => u.id)).toEqual([
      "user-003",
      "user-004",
      "user-005",
    ]);
    expect(page2.body.hasMore).toBe(true);
    expect(page2.body.nextCursor).not.toBeNull();
  });

  it("returns hasMore:false and nextCursor:null on the last page", async () => {
    for (let i = 1; i <= 4; i++) {
      await seedUser({ id: `user-00${i}`, createdAt: at(i) });
    }

    const page1 = await getJson({ limit: "3" });
    const page2 = await getJson({ limit: "3", cursor: page1.body.nextCursor });

    expect(page2.body.users.map((u: { id: string }) => u.id)).toEqual([
      "user-003",
      "user-004",
    ]);
    expect(page2.body.hasMore).toBe(false);
    expect(page2.body.nextCursor).toBeNull();
  });

  it("breaks createdAt ties by id without skipping or duplicating", async () => {
    // All five share one createdAt second; only the id tiebreaker orders them.
    for (const id of ["user-b", "user-a", "user-e", "user-c", "user-d"]) {
      await seedUser({ id, createdAt: at(5) });
    }

    const ids = await collectAllPages("2");
    expect(ids).toEqual([
      AUTH_USER_ID,
      "user-a",
      "user-b",
      "user-c",
      "user-d",
      "user-e",
    ]);
  });

  it("only returns members of the caller's team", async () => {
    await seedUser({ id: "user-own-team", createdAt: at(1) });
    await seedUser({
      id: "user-other-team",
      createdAt: at(2),
      teamId: OTHER_TEAM_ID,
    });

    const { body } = await getJson();
    const ids = body.users.map((u: { id: string }) => u.id);
    expect(ids).toContain("user-own-team");
    expect(ids).not.toContain("user-other-team");
  });

  describe("invalid cursors", () => {
    it.each([
      ["garbage text", "!!!not-a-cursor!!!"],
      ["base64 of non-JSON", Buffer.from("oops").toString("base64url")],
      [
        "base64 JSON with wrong shape",
        Buffer.from(JSON.stringify({ page: 2 })).toString("base64url"),
      ],
      [
        "offset smuggled into the cursor",
        Buffer.from(JSON.stringify({ offset: 50 })).toString("base64url"),
      ],
    ])(
      "rejects %s with a 400 Zod-formatted error and help link",
      async (_label, cursor) => {
        const { status, body } = await getJson({ cursor });
        expect(status).toBe(400);
        expect(body.code).toBe("VAL_002");
        expect(body.help).toBe(helpCenterUrl("VAL_002"));
        expect(body.validation).toBeDefined();
        expect(body.validation._errors).toBeDefined();
      }
    );
  });

  describe("limit boundaries", () => {
    beforeEach(async () => {
      for (let i = 1; i <= 30; i++) {
        await seedUser({
          id: `user-${String(i).padStart(3, "0")}`,
          createdAt: at(i),
        });
      }
    });

    it("defaults to 25 when limit is omitted", async () => {
      const { body } = await getJson();
      expect(body.users).toHaveLength(25);
      expect(body.hasMore).toBe(true);
    });

    it("accepts the minimum limit of 1", async () => {
      const { status, body } = await getJson({ limit: "1" });
      expect(status).toBe(200);
      expect(body.users).toHaveLength(1);
      expect(body.hasMore).toBe(true);
    });

    it("accepts the maximum limit of 100", async () => {
      const { status, body } = await getJson({ limit: "100" });
      expect(status).toBe(200);
      expect(body.users).toHaveLength(31); // 30 seeded + auth user
      expect(body.hasMore).toBe(false);
      expect(body.nextCursor).toBeNull();
    });

    it.each([["0"], ["101"], ["-5"], ["2.5"], ["abc"]])(
      "rejects limit=%s with a 400 and help link",
      async (limit) => {
        const { status, body } = await getJson({ limit });
        expect(status).toBe(400);
        expect(body.help).toBe(helpCenterUrl("VAL_001"));
        expect(body.validation).toBeDefined();
      }
    );
  });

  it("stays stable under concurrent inserts and deletes (no dupes, no skips)", async () => {
    for (let i = 1; i <= 9; i++) {
      await seedUser({ id: `user-00${i}`, createdAt: at(i) });
    }

    const seen: string[] = [];
    const page1 = await getJson({ limit: "4" });
    seen.push(...page1.body.users.map((u: { id: string }) => u.id));

    // Concurrent writes between page fetches: a row already returned is
    // deleted, and new rows are created after the current cursor position.
    await db.delete(users).where(eq(users.id, "user-002"));
    await seedUser({ id: "user-new-1", createdAt: at(100) });
    await seedUser({ id: "user-new-2", createdAt: at(101) });

    let cursor = page1.body.nextCursor;
    let pages = 1;
    while (cursor) {
      const { body } = await getJson({ limit: "4", cursor });
      seen.push(...body.users.map((u: { id: string }) => u.id));
      cursor = body.nextCursor;
      if (++pages > 50) throw new Error("pagination did not terminate");
    }

    // No record is returned twice.
    expect(new Set(seen).size).toBe(seen.length);
    // Every surviving original record appears exactly once — nothing skipped.
    const expectedSurvivors = [
      AUTH_USER_ID,
      ...[1, 3, 4, 5, 6, 7, 8, 9].map((i) => `user-00${i}`),
    ];
    for (const id of expectedSurvivors) {
      expect(seen).toContain(id);
    }
    // Rows inserted mid-pagination with later sort keys surface too.
    expect(seen).toContain("user-new-1");
    expect(seen).toContain("user-new-2");
  });
});
