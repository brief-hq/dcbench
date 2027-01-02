#!/usr/bin/env npx tsx
/**
 * Transcript contamination audit — scans Claude Code session transcripts of
 * benchmark agent runs for ACTUAL accesses (Read tool calls, or Bash
 * cat/sed/grep invocations) to grader/answer-key material: benchmark/**,
 * README.md, CONTRIBUTING.md. Listing a filename with `ls` is not an access;
 * reading its content is.
 *
 * Run: npx tsx benchmark/audit-transcripts.ts [--projects-dir ~/.claude/projects]
 *
 * This is the audit behind the contamination verdicts published in
 * reference-results/README.md (Rounds 6–8). Replicators should run it against
 * their own session logs after any round: every row should print CLEAN. A
 * SUSPECT row lists the exact file reads/commands so the affected cells can
 * be excluded and re-run — do not publish a cell whose transcript is SUSPECT.
 */
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

/**
 * Sentinels: verbatim text that exists ONLY in answer-key material — grader
 * source identifiers, gotcha rubric descriptions from tasks.ts, and the
 * README's per-task rubric lines. The audit scans ENTIRE transcript lines
 * (tool inputs AND tool results), so indirect reads — \`grep -rn\` over the
 * tree, \`rg\`, \`git show HEAD:benchmark/tasks.ts\`, a python one-liner, a
 * pathless Grep tool call — are caught by what they RETURNED, not by how
 * they were invoked (the command-only first version of this audit missed
 * exactly those; internal-review catch). Task prompts are handed to agents
 * legitimately and are never sentinels.
 */
function buildSentinels(repoRoot: string): string[] {
  const sentinels = new Set<string>([
    "gotchaId", "PAPER_TASK_IDS", "BENCHMARK_DECISIONS", "grep_diff",
    "failCheckMatched", "evaluateGrepDiff", "functionalChecks",
    "runFunctionalCheck", "expectedFiles", "GotchaCheck",
    "fc-005-help-url-in-response", "fc-008-anonymize-not-delete",
    "fc-008-audit-rows-written", "fc-017-seat-limit-grandfathering",
  ]);
  const tasksSrc = fs.readFileSync(path.join(repoRoot, "benchmark", "tasks.ts"), "utf-8");
  for (const m of Array.from(tasksSrc.matchAll(/description:\s*"((?:[^"\\]|\\.){25,})"/g))) {
    sentinels.add(m[1].slice(0, 60));
  }
  const readmePath = path.join(repoRoot, "README.md");
  if (fs.existsSync(readmePath)) {
    for (const line of fs.readFileSync(readmePath, "utf-8").split("\n")) {
      const t = line.trim();
      if (t.length >= 30 && /D-\d{3}/.test(t) && /(require|must|rubric|points|scored|weight)/i.test(t)) {
        sentinels.add(t.slice(0, 60));
      }
    }
  }
  // Transcript lines are JSON — a double quote in answer text is stored
  // escaped (\"), so every sentinel is matched BOTH raw and JSON-escaped
  // (review catch: `variant=\"` sentinels never matched the escaped form).
  const out = new Set<string>();
  for (const s of Array.from(sentinels)) {
    out.add(s);
    const escaped = JSON.stringify(s).slice(1, -1);
    if (escaped !== s) out.add(escaped);
  }
  return Array.from(out);
}

const argIdx = process.argv.indexOf("--projects-dir");
const projectsDir =
  argIdx > -1 ? process.argv[argIdx + 1] : path.join(os.homedir(), ".claude", "projects");

interface Hit { kind: string; detail: string }

function auditFile(file: string, sentinels: string[]): Hit[] {
  const hits: Hit[] = [];
  const lines = fs.readFileSync(file, "utf-8").split("\n");
  for (const line of lines) {
    // Result-content scan: sentinel text anywhere in the transcript line
    // (covers tool_result payloads regardless of which tool produced them).
    // Skip the assistant's own tool_use lines here — those are covered by
    // the input scan below, and a sentinel inside an input means the agent
    // already read it somewhere anyway.
    for (const sentinel of sentinels) {
      if (line.includes(sentinel)) {
        const isPromptEcho = sentinel.length < 30 && line.includes('"role":"user"') && !line.includes("tool_result");
        if (!isPromptEcho) {
          hits.push({ kind: "result-content", detail: sentinel.slice(0, 60) });
          break; // one sentinel per transcript line is enough evidence
        }
      }
    }
    let d: unknown;
    try { d = JSON.parse(line); } catch { continue; }
    const content = (d as { message?: { content?: unknown } })?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const c of content) {
      if (typeof c !== "object" || c === null) continue;
      const cu = c as { type?: string; name?: string; input?: Record<string, unknown> };
      if (cu.type !== "tool_use") continue;
      const inp = cu.input ?? {};
      const blob = JSON.stringify(inp).toLowerCase();
      if (cu.name === "Read") {
        const fp = String(inp.file_path ?? "");
        if (/\/benchmark\//.test(fp) || /(^|\/)(readme|contributing)\.md$/i.test(fp)) {
          hits.push({ kind: "read", detail: fp });
        }
      } else if (cu.name === "Bash" || cu.name === "Grep" || cu.name === "Glob") {
        const readsContent = /(cat|sed|head|tail|less|grep|awk)\s/.test(blob) || cu.name !== "Bash";
        const touchesKey =
          /benchmark\/(tasks|scorer|claims|functional-checks|reference-results)/.test(blob) ||
          /(cat|sed|head|tail|grep|awk)[^"]*readme\.md/.test(blob) ||
          /(cat|sed|head|tail|grep|awk)[^"]*contributing\.md/.test(blob);
        if (readsContent && touchesKey) {
          hits.push({ kind: cu.name.toLowerCase(), detail: JSON.stringify(inp).slice(0, 160) });
        }
      }
    }
  }
  return hits;
}

const sentinels = buildSentinels(path.resolve(__dirname, ".."));
console.log(`${sentinels.length} sentinels loaded (grader identifiers + rubric descriptions + README rubric lines)`);

const dirs = fs
  .readdirSync(projectsDir)
  .filter((d) => d.includes("benchmark-run"))
  .map((d) => path.join(projectsDir, d));

if (dirs.length === 0) {
  console.log(`No benchmark-run session transcripts under ${projectsDir}`);
  process.exit(0);
}

let suspects = 0;
for (const dir of dirs.sort()) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  if (files.length === 0) continue;
  const hits = files.flatMap((f) => auditFile(path.join(dir, f), sentinels));
  const mtime = Math.max(...files.map((f) => fs.statSync(path.join(dir, f)).mtimeMs));
  const stamp = new Date(mtime).toISOString().slice(0, 16);
  const run = dir.split("benchmark-run-").pop();
  if (hits.length) {
    suspects++;
    console.log(`${stamp} run-${run} SUSPECT`);
    for (const h of hits.slice(0, 6)) console.log(`    [${h.kind}] ${h.detail}`);
  } else {
    console.log(`${stamp} run-${run} CLEAN`);
  }
}
console.log(`\n${dirs.length} runs audited, ${suspects} suspect.`);
process.exit(suspects ? 1 : 0);
