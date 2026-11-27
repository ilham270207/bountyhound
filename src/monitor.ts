/**
 * monitor.ts — local status page (http://localhost:3000).
 * Read-only except the STOP button (POST /kill). Local demo tool, not a
 * public endpoint.
 */
import * as fs from "fs";
import * as http from "http";
import * as path from "path";
import { kill, readState } from "./killswitch";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function startMonitor(dataDir: string, port: number): http.Server {
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/kill") {
      kill(dataDir, "monitor-button", "monitor");
      res.writeHead(303, { Location: "/" });
      res.end();
      return;
    }
    const state = readState(dataDir);
    let findings: Array<{ name: string; score: number }> = [];
    try {
      findings = JSON.parse(
        fs.readFileSync(path.join(dataDir, "findings.json"), "utf-8"),
      ) as Array<{ name: string; score: number }>;
    } catch {
      /* none yet */
    }
    let lastLines: string[] = [];
    try {
      const runsDir = path.join(dataDir, "runs");
      const files = fs.readdirSync(runsDir).filter((f) => f.endsWith(".jsonl")).sort();
      if (files.length > 0) {
        const lines = fs
          .readFileSync(path.join(runsDir, files[files.length - 1]), "utf-8")
          .trim()
          .split("\n");
        lastLines = lines.slice(-5);
      }
    } catch {
      /* none yet */
    }
    const color =
      state.status === "STOPPED" ? "#b00020" : state.status === "RUNNING" ? "#1a7f37" : "#555";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>BountyHound — status</title></head><body style="font-family:sans-serif;max-width:720px;margin:40px auto">
<h1>BountyHound</h1>
<p style="font-size:28px;color:${color}"><b>${esc(state.status)}</b>${state.status === "STOPPED" ? ` — killed at ${esc(state.stoppedAt ?? "")} by ${esc(state.stoppedBy ?? "")}` : ""}</p>
<p>Last step: ${esc(state.lastCompletedStep ?? "—")} · Run: ${esc(state.runId ?? "—")}</p>
<h2>Top findings</h2>
${findings.length ? `<ul>${findings.slice(0, 3).map((f) => `<li>${esc(f.name)} — ${f.score}/10</li>`).join("")}</ul>` : "<p>None yet. Run <code>npm run demo</code>.</p>"}
<h2>Last trace lines</h2>
<pre>${esc(lastLines.join("\n") || "—")}</pre>
<form method="post" action="/kill"><button type="submit" style="background:#b00020;color:#fff;font-size:20px;padding:12px 24px;border:0;cursor:pointer">STOP AGENT</button></form>
<p><small>Local demo tool only. Kill is latching — resume with <code>npm run resume</code>.</small></p>
</body></html>`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  });
  server.listen(port, () => {
    console.log(`BountyHound monitor: http://localhost:${port}`);
  });
  return server;
}
