import test from "node:test";
import assert from "node:assert/strict";
import { scoreCandidate } from "../src/scorer";
import type { Candidate } from "../src/sources";

const env = {
  apiKey: "",
  model: "openai/gpt-oss-120b",
  fallbackModel: "qwen/qwen3.8-27b",
};

test("free + clear prize + no X task scores KEEP (mock)", async () => {
  const c: Candidate = {
    name: "Test Hackathon",
    text: "Free hackathon, $10,000 prize pool, solo builders welcome, organized by DoraHacks.",
    link: "https://dorahacks.io/hackathon/test",
    source: "test",
  };
  const r = await scoreCandidate(c, env, 7);
  assert.equal(r.mode, "mock");
  assert.equal(r.verdict, "KEEP");
  assert.ok(r.score >= 7, `expected score >= 7, got ${r.score}`);
  assert.equal(r.criteria.free, 2);
  assert.equal(r.criteria.prize_clear, 2);
});

test("X task + payment scores REJECT (mock)", async () => {
  const c: Candidate = {
    name: "Pay To Play",
    text: "Deposit $50 to enter. Follow on X and retweet to qualify. Team required.",
    link: "https://example.com/pay",
    source: "test",
  };
  const r = await scoreCandidate(c, env, 7);
  assert.equal(r.verdict, "REJECT");
  assert.equal(r.criteria.no_x, 0);
  assert.equal(r.criteria.free, 0);
  assert.equal(r.criteria.solo, 0);
});

test("mock scoring is deterministic", async () => {
  const c: Candidate = {
    name: "Deterministic",
    text: "Free bounty, $500 prize, solo, instant claim.",
    link: "https://example.com/d",
    source: "test",
  };
  const a = await scoreCandidate(c, env, 7);
  const b = await scoreCandidate(c, env, 7);
  assert.deepEqual(a, b);
});

test("threshold is respected (score 6 < 7 rejects)", async () => {
  const c: Candidate = {
    name: "Borderline",
    text: "Free airdrop, $500 reward, instant claim. To qualify: follow on X and retweet.",
    link: "https://example.com/borderline",
    source: "test",
  };
  const r = await scoreCandidate(c, env, 7);
  assert.equal(r.score, 6);
  assert.equal(r.verdict, "REJECT");
});
