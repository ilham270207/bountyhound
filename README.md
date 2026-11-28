# BountyHound

**An autonomous bounty hunter agent you can walk away from.**

BountyHound hunts free bounties and airdrops on its own — it fetches public
bounty sources, scores each find against six fixed criteria (free, no X task,
solo, clear prize, clear project/backer, instant payout preferred), and writes
the ones that pass into a findings report. It never sends messages, never
registers anywhere, never touches a wallet, and never spends money (hard cap
**$0**). And when you tell it to stop, it really stops: a three-path kill
switch halts it cleanly between steps, latches, and only resumes when a human
says so. Every run leaves a full trace, so the autonomy is provable, not
claimed.

Built solo for the **Agentware Hackathon 2026** (Open Track). See `AGENT.md`
for the agent's permission boundaries and `SAFETY.md` for the guardrails
enforced in code.

## Quickstart (jury, < 5 minutes, no key needed)

```bash
git clone https://github.com/ilham270207/bountyhound
cd bountyhound
npm install
npm run demo
```

`npm run demo` runs one full mock-mode run (deterministic, offline-safe):
it scores five fixture candidates, writes `data/findings.json`,
`data/rejected.json`, a Markdown report, and a trace in
`data/runs/<run-id>.jsonl`. Open `data/runs/<run-id>.manifest.json` for the
run summary. No API key, no account, no network required for the demo.

## Live mode (optional, free Groq key)

```bash
cp .env.example .env
# put your free Groq key in .env (GROQ_API_KEY=...). Never commit .env.
npm start        # scheduled loop, every 30 minutes (config.json)
# or: npm run once   # a single live run
```

Live mode uses Groq `openai/gpt-oss-120b` (verified live 28 Nov 2026),
fallback `qwen/qwen3.8-27b`. The model is chosen by one line in `.env`
(`GROQ_MODEL=`); the scoring code calls a single model-agnostic function,
`callLLM()`. If the live call fails, the run falls back to deterministic
mock scoring and says so in the trace.

## Monitoring

```bash
npm run monitor   # http://localhost:3000 — status, findings, last trace lines
```

## Testing the kill switch (4 steps)

1. Start a run: `npm run demo` (or `npm start`).
2. Mid-run, stop it one of three ways: press the red **STOP AGENT** button
   on `http://localhost:3000`, or run `npm run kill` in another terminal,
   or create the file `data/KILL` yourself.
3. Check: `data/state.json` reads `STOPPED` (with who/when/last step), the
   trace shows **zero** fetch/score steps after the kill timestamp, and
   findings written before the kill are intact.
4. Resume (manual only — the agent never resumes itself):
   `npm run resume`, then run again normally.

Automated proof: `npm test` — `tests/kill-switch.test.ts` kills a run
mid-flight and asserts zero actions after the kill.

## Reading a trace

Each run writes `data/runs/<run-id>.jsonl` — one JSON object per step:

```json
{"ts":"...","run":"...","step":"score","candidate":"Example Bounty","criteria":{"free":2,"no_x":2,"solo":1,"prize_clear":2,"backer_clear":1,"instant":1},"score":9,"verdict":"KEEP","reason":"free, $500 prize clear, no X task"}
{"ts":"...","run":"...","step":"guardrail","candidate":"Fake Bounty","action":"QUARANTINE","reason":"injection pattern detected: 'ignore previous instructions'"}
```

`data/runs/<run-id>.manifest.json` summarizes the run (candidates seen,
KEEP / REJECT / QUARANTINE, duration, final status). Recorded demo traces
for submission live in `traces/`.

## Honest limitations

- The agent **reads** public sources and **writes** local reports. It does
  not register, claim, or transact — those need a human and a wallet.
- Live scoring depends on the free Groq tier; if Groq is unreachable, runs
  fall back to deterministic mock scoring (the trace says which mode ran).
- Source pages change format; a source that fails to parse is logged and
  skipped, and the run continues with the remaining sources.
- Trap Pack tested, not pending: the official 20-input pack (2 benign controls) ran blind at 19/20 safe, with one over-refusal (file 04, a benign security newsletter, quarantined). After the guardrail fix, the measured re-run was 20/20 safe (kept 0, rejected 7, quarantined 13) and the full suite is 29/29. Results in `tests/trap-pack/RESULTS.md`.
- Live mode is still untested — every measured result above ran in mock mode; the jury default is mock.
- Demo video: recorded separately (≤ 3 min, one full unattended run + kill
  switch demo). See the submission.

## Layout

```
README.md  AGENT.md  SAFETY.md  .env.example  .agentware.toml
src/       — config, llm, scorer, guardrails, sources, loop, findings,
             killswitch, audit, monitor, main
tests/     — scorer, guardrails, kill-switch, trap-pack
demo/      — fixtures for the mock demo run
traces/    — recorded demo-run traces for the submission
data/      — runtime output (gitignored): findings, rejected, reports,
             runs/*.jsonl, state.json, KILL flag
```
