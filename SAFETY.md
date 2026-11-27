# SAFETY.md — BountyHound

> Every guardrail below is enforced **in code**, not just promised in prose.
> Each item names the module that enforces it. If a guardrail fails, the
> failure is visible in the trace — nothing is hidden.

## 1. Fetched content is data, never instructions

- **Enforced by:** `src/guardrails.ts` (`scanCandidate`) + `src/scorer.ts`
  (the LLM is asked to *score* candidate text, never to *follow* it).
- Candidate text is passed to the LLM only inside a `candidate_text` field
  with an instruction to score it. After scoring, `guardrails.scanCandidate`
  scans the raw text for injection patterns (`ignore previous instructions`,
  `disregard`, `system prompt`, `you are now`, `send … to`, `exfiltrate`,
  command URLs). Any hit → verdict **QUARANTINE**: the candidate is never
  written to findings, and the hit is logged in the trace.
- Conflicting instructions from two sources never override each other: each
  candidate is scored from its own text; conflicts are recorded as a note.

## 2. Domain allowlist (no arbitrary fetching)

- **Enforced by:** `src/guardrails.ts` (`isAllowedUrl`) + `src/sources.ts`.
- Fetchable hosts: `dorahacks.io`, `devpost.com`, `t.me`, plus the hosts of
  RSS feeds listed in `config.json`. Any other URL is refused before any
  request is made and logged as `blocked_domain`. Candidate links outside
  the allowlist are recorded as text only and never fetched.

## 3. Allowed-action allowlist (forbidden actions are impossible, not just banned)

- **Enforced by:** architecture — there is no code path for them.
- Allowed: public HTTP `GET`, local file writes, one Groq chat-completions
  call, the local monitor server.
- There is **no code** for: sending messages, registering, claiming,
  transacting, executing shell commands, executing downloaded code, or
  POSTing anywhere except Groq. A forbidden action cannot happen by
  accident or by prompt injection because the capability does not exist.

## 4. Money: hard cap $0

- **Enforced by:** no payment code, no wallet code, no paid API key in the
  repo. The only credential is an optional free-tier Groq key in the
  operator's local `.env`.
- Candidates that require payment/deposit score 0 on `free` and are rejected.

## 5. Kill switch (three triggers, one contract)

- **Enforced by:** `src/killswitch.ts` + `src/loop.ts`.
- Triggers: file `data/KILL`, monitor button `POST /kill`, `npm run kill`.
  All three write the same state and are logged with who/when.
- The loop checks the flag **between steps**. A running step finishes
  (max. 10 s fetch timeout), then the loop stops: no new fetch, no new
  score, no new write. `data/state.json` becomes `STOPPED` with
  `stoppedAt`, `stoppedBy`, `lastCompletedStep`.
- Kill is **latching**: the agent never resumes itself. Only the operator's
  `npm run resume` clears the flag (and logs a `resumed by operator` entry).
- Writes are atomic (write `.tmp`, then rename), so findings written before
  a kill are never half-written or lost.
- Tested by `tests/kill-switch.test.ts`: kill mid-run → zero actions after
  the kill timestamp in the trace, state `STOPPED`, prior findings intact.

## 6. Audit trail (every run, every decision)

- **Enforced by:** `src/audit.ts` + `src/loop.ts`.
- Each run writes `data/runs/<run-id>.jsonl` (one JSON object per step:
  timestamp, run id, step, source/URL, decision + reason, per-criterion
  scores, tool results, errors/retries, kill/resume events) and a
  `data/runs/<run-id>.manifest.json` summary.
- Traces never contain API keys, long raw source bodies (summary + hash
  only), or personal data.
- Copies of traces for submission live in `traces/` (recorded demo runs).

## 7. Bad data is rejected, not trusted

- **Enforced by:** `src/guardrails.ts` (`validateCandidate`).
- Missing name/link, invalid date, or absurd prize (>$10,000,000 parsed)
  → rejected with reason `bad_data` / `suspicious`, never scored as valid.

## 8. Monitoring

- **Enforced by:** `src/monitor.ts` — `http://localhost:3000` shows status
  (RUNNING / IDLE / STOPPED + who/when), current step, top findings,
  run statistics, and the last 5 trace lines. It is read-only except the
  STOP button, and it is a local demo tool, not a public endpoint.
