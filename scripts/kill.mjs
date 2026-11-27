// npm run kill — engage the kill switch. No build needed.
// Creates data/KILL and marks state.json STOPPED.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, "KILL"), `cli at ${new Date().toISOString()}\n`);
const state = {
  status: "STOPPED",
  updatedAt: new Date().toISOString(),
  stoppedAt: new Date().toISOString(),
  stoppedBy: "cli",
  lastCompletedStep: "manual-kill",
};
const tmp = path.join(dataDir, "state.json.tmp");
fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
fs.renameSync(tmp, path.join(dataDir, "state.json"));
console.log("KILL flag set. The agent stops after the current step (or immediately if idle).");
console.log("Resume (manual only): npm run resume");
