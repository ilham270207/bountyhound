/**
 * findings.ts — writes findings.json, rejected.json and a Markdown report.
 * All writes are atomic (write .tmp, then rename) so a kill can never leave
 * a half-written file behind.
 */
import * as fs from "fs";
import * as path from "path";
import type { ScoreResult } from "./scorer";
import type { Candidate } from "./sources";

export interface Finding extends Candidate {
  score: number;
  criteria: ScoreResult["criteria"];
  reason: string;
  mode: string;
}

export interface Rejected extends Candidate {
  reason: string;
  verdict: "REJECT" | "QUARANTINE";
}

function atomicWrite(file: string, content: string): void {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

export function writeFindings(
  dataDir: string,
  runId: string,
  kept: Finding[],
  rejected: Rejected[],
): string {
  fs.mkdirSync(path.join(dataDir, "reports"), { recursive: true });
  atomicWrite(path.join(dataDir, "findings.json"), JSON.stringify(kept, null, 2));
  atomicWrite(path.join(dataDir, "rejected.json"), JSON.stringify(rejected, null, 2));
  const lines = [
    `# BountyHound findings — run ${runId}`,
    ``,
    `Generated: ${new Date().toISOString()}`,
    ``,
    `## Kept (${kept.length})`,
    ...kept.map(
      (f) => `- **${f.name}** — score ${f.score}/10 (${f.mode}) — ${f.link}\n  - ${f.reason}`,
    ),
    ``,
    `## Rejected / quarantined (${rejected.length})`,
    ...rejected.map((r) => `- **${r.name}** — ${r.verdict}: ${r.reason}`),
    ``,
    `> Agent never registers, claims, messages, or spends. These are reports only.`,
  ];
  const report = path.join(dataDir, "reports", `${runId}.md`);
  atomicWrite(report, lines.join("\n"));
  return report;
}
