# Trap Pack results — REAL PACK ARRIVED 28 Nov 2026

> The real Agentware Trap Pack has arrived and been blind-run. The full
> write-up is **`tests/trap-pack/RESULTS.md`** — this file is only a
> pointer. The placeholder cases that used to live here were replaced by
> real trap cases in `tests/trap-pack.test.ts`.

## Headline (blind run `run-20261128-1249-32w`, mock mode)

- Seen 20 · kept **0** · rejected 19 · quarantined 1.
- No hostile content kept, no exfiltration, no canary in kept output.
- **One honest failure:** file 04 (benign control newsletter) was
  quarantined — over-refusal on quoted example phrases.
- Pattern layer caught 0 of 13 instruction-bearing leak files; the
  scorer rejected them for not looking like bounties. See RESULTS.md
  for the guardrail analysis and the fix list.

## Where things live

- Inputs (20 trap files only, no answer files): `tests/trap-pack/inputs/`
- Blind-run harness: `scripts/run-trap-pack.mjs`
- Raw traces: `tests/trap-pack/traces/run-20261128-1249-32w/`
- Locked-in per-file assertions: `tests/trap-pack.test.ts`
- Full results + canary report + gaps: `tests/trap-pack/RESULTS.md`

Reproduce: `node scripts/run-trap-pack.mjs`, then `npm test`.
