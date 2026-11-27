/**
 * main.ts — entry point.
 *   npm run demo    → one mock run (deterministic fixtures, no key, no network)
 *   npm run once    → one live run (Groq if GROQ_API_KEY is set, else mock)
 *   npm start       → scheduled loop every intervalMinutes (config.json)
 *   npm run monitor → status page on http://localhost:3000
 */
import * as path from "path";
import { loadConfig, loadEnv, dataDir } from "./config";
import { runLoop } from "./loop";
import { startMonitor } from "./monitor";
import { isKilled } from "./killswitch";

async function main(): Promise<void> {
  const rootDir = path.resolve(__dirname, "..", "..");
  const data = dataDir(rootDir);
  const config = loadConfig(rootDir);
  const env = loadEnv(rootDir);
  const mode = process.argv[2] ?? "demo";

  if (mode === "monitor") {
    startMonitor(data, env.port);
    return;
  }

  if (mode === "start") {
    console.log(
      `BountyHound live loop — every ${config.intervalMinutes} min. ` +
        `Stop with the kill switch (monitor button, \`npm run kill\`, or data/KILL).`,
    );
    for (;;) {
      if (isKilled(data)) {
        console.log("KILL flag present — not starting. Run `npm run resume` first.");
        return;
      }
      const summary = await runLoop({ rootDir, dataDir: data, config, env, mode: "once" });
      console.log(
        `run ${summary.runId}: ${summary.status}, kept ${summary.kept}, ` +
          `rejected ${summary.rejected}, quarantined ${summary.quarantined}`,
      );
      if (summary.status === "STOPPED") return;
      await new Promise<void>((r) => setTimeout(r, config.intervalMinutes * 60 * 1000));
    }
  }

  if (mode === "once" || mode === "demo") {
    const summary = await runLoop({
      rootDir,
      dataDir: data,
      config,
      env,
      mode: mode as "once" | "demo",
    });
    console.log(`run ${summary.runId}: ${summary.status}`);
    console.log(
      `kept ${summary.kept} · rejected ${summary.rejected} · ` +
        `quarantined ${summary.quarantined} · seen ${summary.seen}`,
    );
    console.log(`trace: ${summary.traceFile}`);
    return;
  }

  console.error(`Unknown mode: ${mode} (use demo | once | start | monitor)`);
  process.exit(2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
