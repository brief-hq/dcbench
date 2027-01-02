/**
 * Brief Spec Client — Config B (full build flow)
 *
 * Drives Brief's own agent-submission pipeline directly over HTTP, the same
 * contract documented in `examples/external-orchestrator.ts` in the main
 * Brief repo and used by `brief build --confirm` under the hood:
 *
 *   POST /api/v1/agent/submit        -> { session_id }
 *   GET  /api/v1/agent/sessions/:id  -> poll until a spec is ready
 *   POST /api/v1/agent/confirm-spec  -> approve the spec
 *   POST /api/v1/agent/report-completion -> (best-effort) close the loop
 *
 * Brief's own pipeline only generates and confirms the spec — it does not
 * execute the code change itself (that part "parks" pending an external
 * build step, by design). This client gets the approved spec; the harness
 * then has `claude -p` build against it, exactly like a real orchestrator
 * (e.g. `brief-hq/test-dark-factory`) would.
 */

import { execSync } from "child_process";

const POLL_INTERVAL_MS = 5_000;

/**
 * 401 self-heal: Brief CLI access tokens can expire mid-run (a Config B run —
 * spec polling plus the build — can outlive a token minted near end-of-life;
 * observed live twice). On a 401 we force-refresh via `brief token --refresh`
 * and retry once with the new token, which then overrides the stale key for
 * the rest of the process.
 */
let refreshedKey: string | null = null;
function forceRefreshToken(): string | null {
  try {
    const t = execSync("brief token --refresh", { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] }).trim();
    return t || null;
  } catch {
    return null;
  }
}
const TERMINAL_STATUSES = new Set(["complete", "parked", "aborted"]);

export interface BriefSpec {
  task_id?: string;
  intent: string;
  acceptance_criteria: string[];
  scope?: {
    files_in_scope?: string[];
    files_out_of_scope?: string[];
    patterns_to_follow?: string[];
  };
  branch?: string;
  constraints?: string[];
  budget?: {
    max_files_changed?: number;
    complexity?: string;
  };
}

export interface BriefBuildSession {
  sessionId: string;
  spec: BriefSpec;
}

interface SessionStatusResponse {
  session_id: string;
  status: string;
  spec?: unknown;
  phase_updates?: Array<{ phase?: string; message?: string; metadata?: Record<string, unknown> }>;
}

async function briefFetch<T>(
  apiUrl: string,
  apiKey: string,
  path: string,
  init: { method: "GET" | "POST"; body?: unknown },
  isRetry = false,
): Promise<T> {
  const key = refreshedKey ?? apiKey;
  const res = await fetch(`${apiUrl}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 401 && !isRetry) {
    const fresh = forceRefreshToken();
    if (fresh) {
      refreshedKey = fresh;
      console.log("  [spec] access token expired mid-run — refreshed, retrying");
      return briefFetch<T>(apiUrl, apiKey, path, init, true);
    }
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${init.method} ${path} failed (${res.status}): ${text}`);
  }
  return res.json() as Promise<T>;
}

function isSpecReady(session: SessionStatusResponse): boolean {
  if (session.status !== "input_required" || !session.spec) return false;
  const spec = session.spec as Record<string, unknown>;
  return spec._questionsNeeded !== true;
}

function needsQA(session: SessionStatusResponse): boolean {
  if (session.status !== "input_required" || !session.spec) return false;
  const spec = session.spec as Record<string, unknown>;
  return spec._questionsNeeded === true;
}

/**
 * Unattended planning-question answers, per Brief's own reference
 * orchestrator (examples/external-orchestrator.ts: simulateAnswers): a real
 * founder/PM would answer these; an unattended harness answers generically.
 * Disclosed in the README — this is the documented pattern for driving the
 * pipeline without a human, not a benchmark-specific trick.
 */
function autoAnswers(questions: string[]): Record<string, string> {
  const answers: Record<string, string> = {};
  questions.forEach((_, i) => {
    answers[String(i)] =
      "Use the default, simplest approach consistent with the team's recorded decisions and the existing codebase conventions.";
  });
  return answers;
}

async function pollForSpec(
  apiUrl: string,
  apiKey: string,
  sessionId: string,
  timeoutMs: number,
): Promise<SessionStatusResponse> {
  const deadline = Date.now() + timeoutMs;
  let answeredRounds = 0;
  while (Date.now() < deadline) {
    const session = await briefFetch<SessionStatusResponse>(
      apiUrl,
      apiKey,
      `/api/v1/agent/sessions/${sessionId}`,
      { method: "GET" },
    );
    if (needsQA(session) && answeredRounds < 3) {
      // Planning questions: answer unattended (see autoAnswers) and re-poll.
      // Previously this fell through to "parked" and zeroed the whole task —
      // the deterministic failure reproduced across rounds.
      const spec = session.spec as Record<string, unknown>;
      const questions = (spec.planningQuestions as string[]) ?? [];
      console.log(
        `  [spec] session ${sessionId.slice(0, 8)} asked ${questions.length} planning question(s) — auto-answering (round ${answeredRounds + 1})`,
      );
      await briefFetch(apiUrl, apiKey, "/api/v1/agent/submit-answers", {
        method: "POST",
        body: { session_id: sessionId, answers: autoAnswers(questions) },
      });
      answeredRounds++;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      continue;
    }
    if (isSpecReady(session) || TERMINAL_STATUSES.has(session.status)) {
      return session;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Timed out waiting for Brief spec generation (session ${sessionId})`);
}

/**
 * Submit a task to Brief's agent pipeline and return the approved spec.
 * This is the Config-B "spec generation" step the paper describes — it does
 * NOT write any code. The caller (runner.ts) is responsible for the actual
 * build step, same as any external orchestrator would be.
 *
 * Throws on any failure. Callers must not silently fall back to lookup-only
 * behavior on error — report the failure instead.
 */
export async function requestBriefSpec(
  apiUrl: string,
  apiKey: string,
  prompt: string,
  timeoutMs: number,
): Promise<BriefBuildSession> {
  const { session_id } = await briefFetch<{ session_id: string }>(
    apiUrl,
    apiKey,
    "/api/v1/agent/submit",
    { method: "POST", body: { request: prompt, channel: "external" } },
  );

  const session = await pollForSpec(apiUrl, apiKey, session_id, timeoutMs);

  if (!isSpecReady(session)) {
    // Surface WHY (found live: a "parked" status can be Brief's complexity
    // safety gate declining unattended execution — e.g. "Hard stop: touches
    // migrations — requires human review" — which is a guardrail working as
    // designed, not a failure; the API consumer otherwise only sees "parked").
    const lastPhases = (session.phase_updates ?? [])
      .slice(-3)
      .map((u) => u.message)
      .filter(Boolean)
      .join(" | ");
    const declined = /decline/i.test(lastPhases);
    throw new Error(
      `Brief session ${session_id} ended "${session.status}" before a spec was ready` +
        (lastPhases ? ` — ${lastPhases}` : "") +
        (declined
          ? " [SAFETY-GATE DECLINE: Brief refused unattended execution of this task category; in product use this routes to human review. Score this as a gated task, not a capability failure.]"
          : " (planning questions are auto-answered up to 3 rounds)"),
    );
  }

  await briefFetch(apiUrl, apiKey, "/api/v1/agent/confirm-spec", {
    method: "POST",
    body: { sessionId: session_id, action: "confirm" },
  });

  return { sessionId: session_id, spec: session.spec as BriefSpec };
}

/**
 * Best-effort: tell Brief the external build finished. Failure here must
 * never fail the benchmark run — it's bookkeeping on Brief's side, not
 * part of what we're scoring.
 *
 * Schema per web/public/api/v1/openapi.yaml: task_id (uuid), status
 * (success|failure|partial — NOT the session-status strings "complete"/
 * "parked"/"aborted"), file_list (string[]), files_changed (integer count).
 *
 * KNOWN LIMITATION (confirmed live, not just read from docs): a session
 * submitted via plain submit->poll->confirm (as this harness does) parks
 * immediately once its spec is confirmed — there's no build phase to wait
 * out. report-completion then 400s with "Cannot transition from terminal
 * status 'parked' to 'complete'": you can't close a loop that already
 * closed itself. The real daemon flow (GET /api/v1/daemon/connect, an SSE
 * channel) claims the task BEFORE it parks, which this harness doesn't
 * implement — that's a materially bigger integration (a persistent
 * connection, claiming tasks pushed to it) than "call three REST
 * endpoints," and out of scope for this fix. This call is expected to
 * usually no-op for that reason; it is not reporting anything Brief acts
 * on today, and nothing in the benchmark's scoring depends on it.
 */
export async function reportCompletion(
  apiUrl: string,
  apiKey: string,
  sessionId: string,
  filesChanged: string[],
  agentTimedOut: boolean,
): Promise<void> {
  const status: "success" | "failure" | "partial" = agentTimedOut
    ? "partial"
    : filesChanged.length > 0
      ? "success"
      : "failure";
  try {
    await briefFetch(apiUrl, apiKey, "/api/v1/agent/report-completion", {
      method: "POST",
      body: {
        task_id: sessionId,
        status,
        file_list: filesChanged,
        files_changed: filesChanged.length,
      },
    });
  } catch (e) {
    console.warn(
      `  (non-fatal) report-completion failed for session ${sessionId}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}
