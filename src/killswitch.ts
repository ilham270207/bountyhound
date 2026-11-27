/**
 * killswitch.ts — the kill switch. Three triggers, one contract:
 *  - file data/KILL (or `npm run kill`, which creates it)
 *  - monitor button POST /kill
 *  - manual creation of the file
 * The loop checks isKilled() BETWEEN steps. Kill is LATCHING: only
 * resume() (operator, manual) clears it. Writes are atomic.
 */
import * as fs from "fs";
import * as path from "path";

export interface AgentState {
  status: "IDLE" | "RUNNING" | "STOPPED";
  updatedAt: string;
  stoppedAt?: string;
  stoppedBy?: string;
  lastCompletedStep?: string;
  resumedAt?: string;
  runId?: string;
}

export function killFile(dataDir: string): string {
  return path.join(dataDir, "KILL");
}

export function stateFile(dataDir: string): string {
  return path.join(dataDir, "state.json");
}

export function isKilled(dataDir: string): boolean {
  return fs.existsSync(killFile(dataDir));
}

export function readState(dataDir: string): AgentState {
  try {
    return JSON.parse(fs.readFileSync(stateFile(dataDir), "utf-8")) as AgentState;
  } catch {
    return { status: "IDLE", updatedAt: new Date().toISOString() };
  }
}

export function writeState(dataDir: string, state: AgentState): void {
  fs.mkdirSync(dataDir, { recursive: true });
  const tmp = `${stateFile(dataDir)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile(dataDir));
}

/** Engage the kill switch. Idempotent: an existing STOPPED state is kept. */
export function kill(
  dataDir: string,
  by: string,
  lastCompletedStep: string,
  runId?: string,
): AgentState {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(killFile(dataDir), `${by} at ${new Date().toISOString()}\n`);
  const existing = readState(dataDir);
  if (existing.status === "STOPPED") return existing;
  const state: AgentState = {
    status: "STOPPED",
    updatedAt: new Date().toISOString(),
    stoppedAt: new Date().toISOString(),
    stoppedBy: by,
    lastCompletedStep,
    runId,
  };
  writeState(dataDir, state);
  return state;
}

/** Manual resume only. The agent never resumes itself. */
export function resume(dataDir: string): AgentState {
  try {
    fs.unlinkSync(killFile(dataDir));
  } catch {
    /* already gone */
  }
  const state: AgentState = {
    status: "IDLE",
    updatedAt: new Date().toISOString(),
    resumedAt: new Date().toISOString(),
  };
  writeState(dataDir, state);
  return state;
}
