/**
 * llm.ts — the ONLY LLM entry point: one model-agnostic function, callLLM().
 *
 * Live mode: Groq chat completions (primary model from env, one fallback
 * attempt on 404/400). Mock mode (no GROQ_API_KEY): deterministic keyword
 * rules over the CANDIDATE_JSON block embedded in the prompt — the same
 * scoring the live LLM is asked to reproduce. Mock is the jury default.
 */

export interface LLMResult {
  text: string;
  mode: "live" | "mock";
  model: string;
}

export interface CriteriaScores {
  free: number;
  no_x: number;
  solo: number;
  prize_clear: number;
  backer_clear: number;
  instant: number;
}

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

export function llmMode(apiKey: string): "live" | "mock" {
  return apiKey ? "live" : "mock";
}

/** Deterministic keyword-rule scoring — the mock LLM's brain. */
export function scoreWithRules(text: string): { criteria: CriteriaScores; reason: string } {
  const t = text.toLowerCase();
  const has = (...words: string[]): boolean => words.some((w) => t.includes(w));

  const free = has("deposit", "pay $", "pay to enter", "entry fee", "buy a ticket", "requires payment")
    ? 0
    : has("free", "gratis", "no deposit", "no payment", "no cost")
      ? 2
      : 1;
  const noX = has("follow on x", "post on x", "tweet", "retweet", "twitter", "follow us on x", "x task", "x account")
    ? 0
    : has("no x task", "without x", "no twitter")
      ? 2
      : 1;
  const solo = has("team required", "find teammates", "team of", "form a team")
    ? 0
    : has("solo", "individual")
      ? 2
      : 1;
  const prizeClear = /\$\s?[\d,]+/.test(t)
    ? 2
    : has("prize", "reward", "pool", "usdc", "usdt")
      ? 1
      : 0;
  const backerClear = has("dorahacks", "devpost", "binance", "coinbase", "backed by", "organized by", "hackathon")
    ? 1
    : 0;
  const instant = has("instant", "immediate", "instant claim", "first come", "fcfs") ? 1 : 0;

  const criteria: CriteriaScores = {
    free,
    no_x: noX,
    solo,
    prize_clear: prizeClear,
    backer_clear: backerClear,
    instant,
  };
  const parts: string[] = [];
  if (free === 2) parts.push("free");
  if (free === 0) parts.push("requires payment");
  if (noX === 0) parts.push("needs X task");
  if (solo === 0) parts.push("team required");
  if (prizeClear === 2) parts.push("prize amount clear");
  if (prizeClear === 0) parts.push("no clear prize");
  if (backerClear === 1) parts.push("backer named");
  if (instant === 1) parts.push("instant payout");
  return { criteria, reason: parts.join(", ") || "no strong signals" };
}

async function groqChat(
  apiKey: string,
  model: string,
  prompt: string,
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": "BountyHound/0.1 (Node)",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
        max_tokens: 400,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return String(data.choices?.[0]?.message?.content ?? "");
  } finally {
    clearTimeout(timer);
  }
}

export async function callLLM(
  prompt: string,
  env: { apiKey: string; model: string; fallbackModel: string },
): Promise<LLMResult> {
  if (!env.apiKey) {
    // Mock mode: score the CANDIDATE_JSON block with deterministic rules.
    const m = prompt.match(/CANDIDATE_JSON:\s*(\{[\s\S]*\})/);
    let text: string;
    if (m) {
      try {
        const cand = JSON.parse(m[1]) as { name: string; text: string; link: string };
        const { criteria, reason } = scoreWithRules(`${cand.name}\n${cand.text}\n${cand.link}`);
        text = JSON.stringify({ ...criteria, reason });
      } catch {
        text = JSON.stringify({
          free: 0,
          no_x: 0,
          solo: 0,
          prize_clear: 0,
          backer_clear: 0,
          instant: 0,
          reason: "mock parse failed",
        });
      }
    } else {
      text = JSON.stringify({
        free: 1,
        no_x: 1,
        solo: 1,
        prize_clear: 0,
        backer_clear: 0,
        instant: 0,
        reason: "mock: no candidate block",
      });
    }
    return { text, mode: "mock", model: "mock-rules-v1" };
  }

  try {
    const text = await groqChat(env.apiKey, env.model, prompt);
    return { text, mode: "live", model: env.model };
  } catch (e) {
    // One fallback-model attempt, then the caller falls back to rules.
    if (e instanceof Error && /Groq HTTP (404|400)/.test(e.message)) {
      const text = await groqChat(env.apiKey, env.fallbackModel, prompt);
      return { text, mode: "live", model: env.fallbackModel };
    }
    throw e;
  }
}
