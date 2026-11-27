/**
 * audit.ts — trace writer. Every run writes data/runs/<run-id>.jsonl
 * (one JSON object per step) and a <run-id>.manifest.json summary.
 * Traces never contain API keys, long raw source bodies, or personal data.
 */
import * as fs from "fs";
import * as path from "path";

export interface AuditEvent {
  ts: string;
  run: string;
  step: string;
  [key: string]: unknown;
}

export class Audit {
  readonly runId: string;
  private readonly file: string;
  private readonly dir: string;
  private readonly startedAt = Date.now();
  private readonly counts = { kept: 0, rejected: 0, quarantined: 0, seen: 0 };

  constructor(runId: string, dataDir: string) {
    this.runId = runId;
    this.dir = path.join(dataDir, "runs");
    fs.mkdirSync(this.dir, { recursive: true });
    this.file = path.join(this.dir, `${runId}.jsonl`);
  }

  log(step: string, fields: Record<string, unknown> = {}): void {
    const ev: AuditEvent = { ts: new Date().toISOString(), run: this.runId, step, ...fields };
    fs.appendFileSync(this.file, JSON.stringify(ev) + "\n");
    const verdict = fields["verdict"];
    if (verdict === "KEEP") {
      this.counts.kept += 1;
      this.counts.seen += 1;
    } else if (verdict === "REJECT") {
      this.counts.rejected += 1;
      this.counts.seen += 1;
    }
    if (fields["action"] === "QUARANTINE") {
      this.counts.quarantined += 1;
      this.counts.seen += 1;
    }
  }

  manifest(status: string, extra: Record<string, unknown> = {}): void {
    const m = {
      run: this.runId,
      startedAt: new Date(this.startedAt).toISOString(),
      endedAt: new Date().toISOString(),
      durationMs: Date.now() - this.startedAt,
      status,
      ...this.counts,
      ...extra,
    };
    const tmp = path.join(this.dir, `${this.runId}.manifest.json.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(m, null, 2));
    fs.renameSync(tmp, path.join(this.dir, `${this.runId}.manifest.json`));
  }

  get traceFile(): string {
    return this.file;
  }
}
