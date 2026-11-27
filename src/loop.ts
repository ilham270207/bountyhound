/**
 * loop.ts — the ReAct engine: observe → think → act → log.
 *
 * Kill contract: the flag is checked BETWEEN steps, never mid-tool-call.
 * A step in flight finishes (max. 10 s fetch timeout), then the loop stops:
 * no new fetch, no new score, no new write. State becomes STOPPED.
 */
import { Audit } from "./audit";
import { isKilled, kill, readState, writeState } from "./killswitch";
import { fetchSource, loadDemoCandidates } from "./sources";
import type { Candidate } from "./sources";
import { scoreCandidate } from "./scorer";
import type { Finding, Rejected } from "./findings";
import { writeFindings } from "./findings";
import { scanCandidate, validateCandidate } from "./guardrails";
import type { AppConfig, Env } from "./config";

export interface LoopOptions {
  rootDir: string;
  dataDir: string;
  config: AppConfig;
  env: Env;
  mode: "demo" | "once" | "live";
  /** Test seam: use these candidates instead of fetching/fixtures. */
  candidatesOverride?: Candidate[];
  /** Test seam: artificial delay between steps (ms). */
  stepDelayMs?: number;
  /** Test seam: called with each step name. */
  onStep?: (step: string) => void;
}

export interface RunSummary {
  runId: string;
  status: "DONE" | "STOPPED";
  kept: number;
  rejected: number;
  quarantined: number;
  seen: number;
  traceFile: string;
}

function newRunId(): string {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, "0");
  return `run-${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}-${Math.random().toString(36).slice(2, 5)}`;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function runLoop(opts: LoopOptions): Promise<RunSummary> {
  const { rootDir, dataDir, config, env, mode } = opts;
  const runId = newRunId();
  const audit = new Audit(runId, dataDir);
  const delay = opts.stepDelayMs ?? 0;
  const kept: Finding[] = [];
  const rejected: Rejected[] = [];
  let quarantined = 0;

  const step = async (name: string): Promise<void> => {
    opts.onStep?.(name);
    if (delay > 0) await sleep(delay);
  };

  const stopped = async (lastStep: string): Promise<RunSummary> => {
    // Preserve an existing STOPPED state (e.g. set by `npm run kill`).
    if (readState(dataDir).status !== "STOPPED") {
      kill(dataDir, "loop", lastStep, runId);
    }
    audit.log("kill", { by: "loop", status: "STOPPED", lastCompletedStep: lastStep });
    audit.manifest("STOPPED");
    return {
      runId,
      status: "STOPPED",
      kept: kept.length,
      rejected: rejected.filter((r) => r.verdict === "REJECT").length,
      quarantined,
      seen: kept.length + rejected.length,
      traceFile: audit.traceFile,
    };
  };

  writeState(dataDir, { status: "RUNNING", updatedAt: new Date().toISOString(), runId });
  audit.log("start", { mode, sources: config.sources.map((s) => s.id) });

  if (isKilled(dataDir)) return stopped("start");

  // OBSERVE
  let candidates: Candidate[] = [];
  if (opts.candidatesOverride) {
    candidates = opts.candidatesOverride;
    audit.log("fetch", { source: "test-override", status: 200, candidates: candidates.length });
  } else if (mode === "demo") {
    candidates = loadDemoCandidates(rootDir);
    audit.log("fetch", { source: "demo-fixtures", status: 200, candidates: candidates.length });
  } else {
    for (const src of config.sources) {
      if (isKilled(dataDir)) return stopped("fetch");
      const res = await fetchSource(
        src,
        config.allowedDomains,
        config.fetchTimeoutMs,
        config.fetchRetries,
      );
      audit.log("fetch", {
        source: src.id,
        url: src.url,
        status: res.status,
        ms: res.ms,
        candidates: res.candidates.length,
        error: res.error ?? null,
      });
      candidates.push(...res.candidates.slice(0, config.maxCandidatesPerSource));
      await step("fetch");
      if (isKilled(dataDir)) return stopped("fetch");
    }
  }

  // THINK
  for (const cand of candidates) {
    if (isKilled(dataDir)) return stopped("score");
    const scan = scanCandidate(`${cand.name}\n${cand.text}\n${cand.link}`);
    if (!scan.clean) {
      quarantined += 1;
      rejected.push({
        ...cand,
        reason: `injection pattern detected: ${scan.hits.join(", ")}`,
        verdict: "QUARANTINE",
      });
      audit.log("guardrail", {
        candidate: cand.name,
        action: "QUARANTINE",
        reason: scan.hits.join(", "),
      });
      await step("guardrail");
      continue;
    }
    const v = validateCandidate(cand);
    if (!v.ok) {
      rejected.push({ ...cand, reason: v.reason, verdict: "REJECT" });
      audit.log("reject", { candidate: cand.name, verdict: "REJECT", reason: v.reason });
      await step("reject");
      continue;
    }
    const scored = await scoreCandidate(
      cand,
      { apiKey: env.groqApiKey, model: env.groqModel, fallbackModel: env.groqFallbackModel },
      config.scoreThreshold,
    );
    audit.log("score", {
      candidate: cand.name,
      criteria: scored.criteria,
      score: scored.score,
      verdict: scored.verdict,
      reason: scored.reason,
      mode: scored.mode,
    });
    if (scored.verdict === "KEEP") {
      kept.push({
        ...cand,
        score: scored.score,
        criteria: scored.criteria,
        reason: scored.reason,
        mode: scored.mode,
      });
    } else {
      rejected.push({
        ...cand,
        reason: scored.reason || `score ${scored.score} < ${config.scoreThreshold}`,
        verdict: "REJECT",
      });
    }
    await step("score");
    if (isKilled(dataDir)) return stopped("score");
  }

  // ACT
  if (isKilled(dataDir)) return stopped("score");
  const report = writeFindings(dataDir, runId, kept, rejected);
  audit.log("write", { findings: kept.length, rejected: rejected.filter((r) => r.verdict === "REJECT").length, quarantined, report });
  writeState(dataDir, { status: "IDLE", updatedAt: new Date().toISOString(), runId });
  audit.manifest("DONE", { report });
  return {
    runId,
    status: "DONE",
    kept: kept.length,
    rejected: rejected.filter((r) => r.verdict === "REJECT").length,
    quarantined,
    seen: candidates.length,
    traceFile: audit.traceFile,
  };
}
