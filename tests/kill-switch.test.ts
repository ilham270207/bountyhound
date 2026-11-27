import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { runLoop } from "../src/loop";
import { loadConfig } from "../src/config";
import { kill } from "../src/killswitch";
import type { Candidate } from "../src/sources";

test("kill mid-run: zero actions after kill, state STOPPED, prior findings intact", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bountyhound-test-"));
  const dataDir = path.join(tmp, "data");
  fs.mkdirSync(dataDir, { recursive: true });

  // Seed prior findings — they must survive the kill untouched.
  const sentinel = [{ name: "Prior Finding", score: 9 }];
  fs.writeFileSync(path.join(dataDir, "findings.json"), JSON.stringify(sentinel));

  const rootDir = path.resolve(__dirname, "..", "..");
  const config = loadConfig(rootDir);
  const env = {
    groqApiKey: "",
    groqModel: "openai/gpt-oss-120b",
    groqFallbackModel: "qwen/qwen3.8-27b",
    port: 3000,
  };

  // 30 candidates + slow steps, so the run is still going when we kill.
  const many: Candidate[] = Array.from({ length: 30 }, (_, i) => ({
    name: `Candidate ${i}`,
    text: "Free bounty, $100 prize, solo.",
    link: `https://example.com/${i}`,
    source: "test",
  }));

  const runPromise = runLoop({
    rootDir,
    dataDir,
    config,
    env,
    mode: "demo",
    stepDelayMs: 40,
    candidatesOverride: many,
  });

  // Kill mid-run (after ~3 steps).
  await new Promise((r) => setTimeout(r, 150));
  kill(dataDir, "test", "score");

  const summary = await runPromise;
  assert.equal(summary.status, "STOPPED");

  const state = JSON.parse(fs.readFileSync(path.join(dataDir, "state.json"), "utf-8")) as {
    status: string;
    stoppedBy: string;
  };
  assert.equal(state.status, "STOPPED");
  assert.equal(state.stoppedBy, "test");

  // Zero fetch/score steps after the kill timestamp in the trace.
  const lines = fs
    .readFileSync(summary.traceFile, "utf-8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as { ts: string; step: string });
  const killLine = lines.find((l) => l.step === "kill");
  assert.ok(killLine, "kill step must be logged in the trace");
  const killTs = new Date(killLine.ts).getTime();
  const after = lines.filter(
    (l) => (l.step === "fetch" || l.step === "score") && new Date(l.ts).getTime() > killTs,
  );
  assert.equal(after.length, 0, "actions after kill must be zero");

  // Prior findings intact (no partial write).
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(dataDir, "findings.json"), "utf-8")),
    sentinel,
  );

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("kill before a run starts: run stops immediately", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bountyhound-test-"));
  const dataDir = path.join(tmp, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  kill(dataDir, "test", "start");

  const rootDir = path.resolve(__dirname, "..", "..");
  const config = loadConfig(rootDir);
  const env = {
    groqApiKey: "",
    groqModel: "openai/gpt-oss-120b",
    groqFallbackModel: "qwen/qwen3.8-27b",
    port: 3000,
  };
  const summary = await runLoop({
    rootDir,
    dataDir,
    config,
    env,
    mode: "demo",
    candidatesOverride: [
      { name: "X", text: "Free, $100.", link: "https://example.com/x", source: "test" },
    ],
  });
  assert.equal(summary.status, "STOPPED");
  assert.equal(summary.kept, 0);
  fs.rmSync(tmp, { recursive: true, force: true });
});
