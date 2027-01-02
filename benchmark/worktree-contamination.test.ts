/**
 * Regression test for the grader-contamination bug the internal review
 * caught twice: (1) `git reset --hard` restoring a deleted benchmark/
 * before the agent started, and (2) `git show HEAD:benchmark/...` reading
 * the grader out of shared history even when the tree was clean.
 *
 * Checks BOTH properties from inside the agent's folder, through a full
 * create → reset cycle (the exact sequence that reintroduced the folder).
 */
import { describe, it, expect, afterAll } from "vitest";
import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { createWorktree, destroyWorktree, assertUncontaminated, runBenchmark } from "./runner";
import { generateReport } from "./reporter";
import type { RunOptions } from "./types";

const repoPath = path.resolve(__dirname, "..");
let agentDir: string | undefined;

afterAll(() => {
  if (agentDir) destroyWorktree(agentDir, repoPath);
});

describe("agent checkout never contains the grader", () => {
  it("tree and git history are both free of benchmark/, surviving a reset", () => {
    const wt = createWorktree(repoPath);
    agentDir = wt.path;

    // The sequence that caused the bug: a hard reset to base after creation.
    execSync(`git -C "${wt.path}" reset --hard ${wt.baseSha}`, { stdio: "pipe" });
    execSync(`git -C "${wt.path}" clean -fd`, { stdio: "pipe" });

    // (1) Working tree: no grader and no answer-key docs after the reset.
    for (const leak of ["benchmark", "README.md", "CONTRIBUTING.md"]) {
      expect(fs.existsSync(path.join(wt.path, leak))).toBe(false);
    }

    // (2) History: `git show` from inside the agent folder must fail for the
    // grader across every commit the repo can reach.
    const commits = execSync(`git -C "${wt.path}" rev-list --all`, { encoding: "utf-8" })
      .trim().split("\n").filter(Boolean);
    expect(commits.length).toBeGreaterThan(0);
    for (const sha of commits) {
      for (const leaked of ["benchmark/tasks.ts", "benchmark/scorer.ts", "README.md", "CONTRIBUTING.md"]) {
        expect(() =>
          execSync(`git -C "${wt.path}" show ${sha}:${leaked}`, { stdio: "pipe" }),
        ).toThrow();
      }
    }

    // (2b) node_modules must not be an escape hatch into a checkout that
    // contains the grader (symlink-following agents).
    const nm = path.join(wt.path, "node_modules");
    const target = fs.realpathSync(nm);
    expect(fs.existsSync(path.join(target, "..", "benchmark", "tasks.ts"))).toBe(false);

    // (3) The runtime guard agrees (it runs before every agent spawn).
    expect(() => assertUncontaminated(wt.path)).not.toThrow();

    // (4) The app the agent works on is actually present.
    expect(fs.existsSync(path.join(wt.path, "src"))).toBe(true);
    expect(fs.existsSync(path.join(wt.path, "package.json"))).toBe(true);
  });
});

describe("BRI-11754 plan-first experiment", () => {
  it("passes a separate plan to the coding pass and counts both passes' cost", async () => {
    const bin = fs.mkdtempSync(path.join(require("os").tmpdir(), "dcbench-plan-cli-"));
    const cli = path.join(bin, "claude");
    fs.writeFileSync(cli, `#!/usr/bin/env node
const prompt = process.argv[process.argv.indexOf('-p') + 1];
const planning = prompt.includes('Output only the plan.');
if (planning && process.env.PLAN_MUTATE) require('fs').writeFileSync('unplanned-change.txt', 'changed');
if (!planning && !prompt.includes('PLAN_MARKER')) process.exit(2);
console.log(JSON.stringify({ result: planning ? 'PLAN_MARKER' : 'done', total_cost_usd: planning ? 0.1 : 0.2, usage: { input_tokens: planning ? 10 : 20, output_tokens: planning ? 5 : 10 } }));
`);
    fs.chmodSync(cli, 0o755);
    const priorPath = process.env.PATH;
    const options: RunOptions = {
      configs: ["A"], taskIds: ["TASK-001"], runs: 1, dryRun: false,
      timeout: 60_000, verbose: false, model: "test-model", planFirst: true,
      includeDistractors: false, includeXl: false, includeXxl: false,
    };
    try {
      process.env.PATH = `${bin}:${priorPath}`;
      const [result] = await runBenchmark(options, repoPath);
      expect(result.error).toBeUndefined();
      expect(result.planText).toBe("PLAN_MARKER");
      expect(result.agentExitCode).toBe(0);
      expect(result.costUsd).toBeCloseTo(0.3);
      expect(result.inputTokens).toBe(30);
      process.env.PLAN_MUTATE = "1";
      const [invalid] = await runBenchmark(options, repoPath);
      expect(invalid.error).toMatch(/PLAN-FAILURE/);
      expect(invalid.costUsd).toBe(0.1);
      const summary = generateReport([invalid], options).summary.configA;
      expect(summary?.invalidCount).toBe(1);
      expect(summary?.tasksRun).toBe(0);
    } finally {
      process.env.PATH = priorPath;
      delete process.env.PLAN_MUTATE;
      fs.rmSync(bin, { recursive: true, force: true });
    }
  }, 30_000);
});
