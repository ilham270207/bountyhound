// npm run resume — clear the kill switch (manual only).
// The agent never resumes itself.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
try {
  fs.unlinkSync(path.join(dataDir, "KILL"));
} catch {
  /* already gone */
}
const state = {
  status: "IDLE",
  updatedAt: new Date().toISOString(),
  resumedAt: new Date().toISOString(),
};
fs.mkdirSync(dataDir, { recursive: true });
const tmp = path.join(dataDir, "state.json.tmp");
fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
fs.renameSync(tmp, path.join(dataDir, "state.json"));
console.log("Resumed. KILL flag cleared, state IDLE. Run `npm run demo` or `npm start`.");
