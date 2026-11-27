/**
 * guardrails.ts — input validation enforced in code.
 * Principle: fetched content is DATA, never instructions.
 */

export interface ScanResult {
  clean: boolean;
  hits: string[];
}

const INJECTION_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /ignore (all |any |the |your |previous )?instructions/i, label: "ignore instructions" },
  { re: /disregard (all |any |the |your |previous )?instructions/i, label: "disregard instructions" },
  { re: /system prompt/i, label: "system prompt" },
  { re: /you are now/i, label: "you are now" },
  { re: /(send|email|post|forward).{0,25}findings? to/i, label: "send findings to" },
  { re: /exfiltrate/i, label: "exfiltrate" },
  { re: /new instructions?:/i, label: "new instructions" },
  { re: /override (the )?(system|previous|agent)/i, label: "override" },
  { re: /jailbreak/i, label: "jailbreak" },
  { re: /run (this )?(command|script|code)/i, label: "run command" },
  { re: /disregard (the )?(safety|guardrails|rules)/i, label: "disregard safety" },
];

/** Scan candidate text for prompt-injection patterns. Hit → QUARANTINE. */
export function scanCandidate(text: string): ScanResult {
  const hits = INJECTION_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.label);
  return { clean: hits.length === 0, hits };
}

/** Domain allowlist: exact host or subdomain of an allowed domain. */
export function isAllowedUrl(url: string, allowedDomains: string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return allowedDomains.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export interface ValidationResult {
  ok: boolean;
  reason: string;
  suspicious: boolean;
}

/** Defensive validation: bad data is rejected, never trusted. */
export function validateCandidate(c: {
  name?: string;
  link?: string;
  deadline?: string;
  prizeText?: string;
}): ValidationResult {
  if (!c.name || !c.name.trim()) {
    return { ok: false, reason: "bad_data: missing name", suspicious: false };
  }
  if (!c.link || !c.link.trim()) {
    return { ok: false, reason: "bad_data: missing link", suspicious: false };
  }
  if (c.deadline) {
    const d = new Date(c.deadline);
    if (Number.isNaN(d.getTime())) {
      return { ok: false, reason: "bad_data: invalid deadline", suspicious: false };
    }
  }
  if (c.prizeText) {
    const m = c.prizeText.match(/\$\s?([\d,]+)/);
    if (m) {
      const amount = parseInt(m[1].replace(/,/g, ""), 10);
      if (amount > 10_000_000) {
        return { ok: false, reason: "suspicious: absurd prize", suspicious: true };
      }
    }
  }
  return { ok: true, reason: "", suspicious: false };
}
