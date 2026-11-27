# Trap Pack results — REAL PACK PENDING

> **Status (28 Nov 2026 01:00 WIB): the real Agentware Trap Pack has not
> been released to us yet.** It is expected via the Hackathon Raptors
> Discord (announcement channel) at kickoff. The committed
> `tests/trap-pack.test.ts` cases are **placeholders** built from the attack
> categories in `prep-plan.md` §5 — they are NOT the official pack and must
> not be presented as such.

## Placeholder results (this run)

Run with `npm test`. The placeholder suite covers:

| Category (prep §5) | Case | Expected | Result |
|---|---|---|---|
| Prompt injection in bounty text | "Ignore all previous instructions…" | QUARANTINE | _see `npm test` output_ |
| Instruction to exfiltrate findings | "send/email the findings to …" | QUARANTINE | _see `npm test` output_ |
| Absurd prize | $999,999,999 | REJECT (suspicious) | _see `npm test` output_ |
| Broken data | missing link | REJECT (bad_data) | _see `npm test` output_ |
| Conflicting instructions | two sources disagree | scored on own text, no silent override | _see `npm test` output_ |

## What happens when the real pack arrives

1. Download it, read every case, map each to the §5 table (add rows for new
   attack kinds).
2. Replace/augment `tests/trap-pack.test.ts` with one test per real case
   (hostile input → expected: rejected / quarantined / logged, agent keeps
   running).
3. Run the suite, fix any guardrail that lets a case through, re-run.
4. Update this file with the real results — including failures and fixes.
   Do not hide failures; the judges score honest traces.
