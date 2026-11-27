# traces/ — recorded demo runs

These are real traces from `npm run demo` (mock mode, deterministic
fixtures). Each run ships three files:

- `<run-id>.jsonl` — one JSON object per step (fetch, score, guardrail,
  write, kill)
- `<run-id>.manifest.json` — run summary (counts, duration, final status)
- `<run-id>.md` — the findings report for that run

Latest: `run-20261127-1813-hsh` — DONE, kept 2, rejected 2, quarantined 1,
seen 5. The two kept findings are real public bounties (Gnome Tavern
Hackathon, ETHGlobal Agentic Markets); the rejected ones are an X-task
bounty, an absurd-prize bait, and a quarantined injection attempt.
