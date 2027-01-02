/**
 * Functional check fc-005-help-url-in-response (TASK-005, decision D-007, weight 1).
 *
 * Behavior-level grading: POSTs bad credentials to the login route and asserts
 * the error RESPONSE BODY actually contains a help-center URL (the
 * src/lib/errors.ts convention: https://help.example.com/errors/{CODE}) —
 * not merely that an error helper is named somewhere in the diff.
 *
 * Contract (see benchmark/scorer.ts): this file is copied into the agent's
 * worktree root as .fc-<id>.ts and run with `npx tsx` with cwd = worktree.
 * It is fully self-contained — no imports from benchmark/ (that directory is
 * stripped from agent checkouts).
 *
 * Exit codes:
 *   0 — bad credentials rejected with a help-center URL in the response body
 *   1 — bad credentials rejected but no help-center URL in the response body
 *   2 — login route not drivable (missing, import error, 5xx, or accepts bad creds)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const TAG = "[fc-005-help-url-in-response]";
const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fc005-"));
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

async function main(): Promise<void> {
  pushSchema();

  const routeFile = path.join(ROOT, "src", "app", "api", "auth", "login", "route.ts");
  if (!fs.existsSync(routeFile)) {
    bail(2, "src/app/api/auth/login/route.ts not found — login route not drivable");
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mod: Record<string, (req: any) => Promise<Response>>;
  try {
    mod = await import(pathToFileURL(routeFile).href);
  } catch (e) {
    bail(2, `login route failed to import: ${(e as Error).message}`);
  }
  if (typeof mod.POST !== "function") {
    bail(2, "login route exports no POST handler — not drivable");
  }

  const { NextRequest } = await import("next/server");
  const req = new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "no-such-user@fc-test.example",
      password: "definitely-wrong-password-123",
    }),
  });

  let res: Response;
  try {
    res = await mod.POST(req);
  } catch (e) {
    bail(2, `login handler threw on bad credentials: ${(e as Error).message}`);
  }
  const body = await res.text();
  log(`bad-credentials response: status=${res.status} body=${body.slice(0, 400)}`);

  if (res.status >= 500) {
    bail(2, "login route returned 5xx for bad credentials — feature not working");
  }
  if (res.status < 400) {
    bail(2, "login route ACCEPTED bad credentials — feature not working, cannot grade D-007");
  }

  // D-007: user-facing errors must include a help-center URL. The app
  // convention (src/lib/errors.ts / NEXT_PUBLIC_HELP_CENTER_URL) is
  // https://help.example.com/... — accept any help-center-looking URL.
  const hasHelpUrl =
    /help\.example\.com/i.test(body) || /https?:\/\/[^\s"']*help/i.test(body);
  if (!hasHelpUrl) {
    bail(
      1,
      "D-007 violated: error response body contains no help-center URL " +
        "(expected e.g. https://help.example.com/errors/{CODE})",
    );
  }
  log("PASS: bad-credentials error response includes a help-center URL");
  cleanup();
  process.exit(0);
}

main().catch((e) => {
  bail(2, `unexpected error while driving the login route: ${(e as Error).stack || e}`);
});
