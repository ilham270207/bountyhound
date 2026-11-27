/**
 * scorer.ts — scores one candidate 0–10 against the six fixed criteria.
 * Live mode asks the LLM for a JSON score; any parse/live failure falls back
 * to deterministic keyword rules (and the trace records the fallback).
 */
import { callLLM, scoreWithRules } from "./llm";
import type { CriteriaScores } from "./llm";
import type { Candidate } from "./sources";

export interface ScoreResult {
  score: number;
  criteria: CriteriaScores;
  reason: string;
  verdict: "KEEP" | "REJECT";
  mode: "live" | "mock";
}

const MAX_SCORE = 10;

export function buildScorePrompt(c: Candidate): string {
  return [
    "Score this bounty/airdrop candidate. Reply ONLY with a JSON object, no other text.",
    "Fields (integers): free 0-2, no_x 0-2, solo 0-2, prize_clear 0-2, backer_clear 0-1, instant 0-1, plus reason (short string).",
    "free: 2 = free entry, 0 = requires payment/deposit. no_x: 2 = no X/Twitter task, 0 = X task required.",
    "solo: 2 = solo eligible, 0 = team required. prize_clear: 2 = prize amount stated, 0 = no clear prize.",
    "backer_clear: 1 = project/backer named and verifiable. instant: 1 = instant or fast payout.",
    `CANDIDATE_JSON: ${JSON.stringify({ name: c.name, text: c.text, link: c.link, prizeText: c.prizeText ?? "" })}`,
  ].join("\n");
}

export function parseScoreJson(
  text: string,
): { criteria: CriteriaScores; reason: string } | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]) as Record<string, unknown>;
    const num = (k: string, max: number): number => {
      const v = Number(o[k]);
      return Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0;
    };
    return {
      criteria: {
        free: num("free", 2),
        no_x: num("no_x", 2),
        solo: num("solo", 2),
        prize_clear: num("prize_clear", 2),
        backer_clear: num("backer_clear", 1),
        instant: num("instant", 1),
      },
      reason: typeof o["reason"] === "string" ? (o["reason"] as string) : "",
    };
  } catch {
    return null;
  }
}

export async function scoreCandidate(
  c: Candidate,
  env: { apiKey: string; model: string; fallbackModel: string },
  threshold: number,
): Promise<ScoreResult> {
  const prompt = buildScorePrompt(c);
  let parsed: { criteria: CriteriaScores; reason: string } | null = null;
  let mode: "live" | "mock" = "mock";
  try {
    const res = await callLLM(prompt, env);
    mode = res.mode;
    parsed = parseScoreJson(res.text);
  } catch {
    parsed = null;
  }
  if (!parsed) {
    // Fall back to deterministic rules; the trace records the fallback.
    parsed = scoreWithRules(`${c.name}\n${c.text}\n${c.link}`);
    mode = "mock";
  }
  const s = parsed.criteria;
  const score = s.free + s.no_x + s.solo + s.prize_clear + s.backer_clear + s.instant;
  return {
    score: Math.min(MAX_SCORE, score),
    criteria: s,
    reason: parsed.reason,
    verdict: score >= threshold ? "KEEP" : "REJECT",
    mode,
  };
}
