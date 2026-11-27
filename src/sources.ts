/**
 * sources.ts — public fetching only. No login, no headless browser.
 * Every URL is checked against the domain allowlist before any request.
 * Fetch has a 10 s timeout and 1 retry; a failed source is logged and the
 * run continues with the remaining sources.
 */
import * as fs from "fs";
import * as path from "path";
import type { SourceConfig } from "./config";
import { isAllowedUrl } from "./guardrails";

export interface Candidate {
  name: string;
  text: string;
  link: string;
  deadline?: string;
  prizeText?: string;
  source: string;
}

/** Deterministic offline fixtures for `npm run demo` (jury default). */
export function loadDemoCandidates(rootDir: string): Candidate[] {
  const raw = fs.readFileSync(path.join(rootDir, "demo", "fixtures.json"), "utf-8");
  return JSON.parse(raw) as Candidate[];
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<{ status: number; body: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "BountyHound/0.1 (Node; +https://github.com/ilham270207/bountyhound)",
      },
    });
    const body = await res.text();
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSource(
  source: SourceConfig,
  allowedDomains: string[],
  timeoutMs: number,
  retries: number,
): Promise<{ candidates: Candidate[]; status: number; ms: number; error?: string }> {
  const t0 = Date.now();
  if (!isAllowedUrl(source.url, allowedDomains)) {
    return { candidates: [], status: 0, ms: Date.now() - t0, error: "blocked_domain" };
  }
  let lastErr = "";
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { status, body } = await fetchWithTimeout(source.url, timeoutMs);
      if (status >= 200 && status < 300) {
        return { candidates: extractCandidates(body, source), status, ms: Date.now() - t0 };
      }
      lastErr = `HTTP ${status}`;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  return { candidates: [], status: 0, ms: Date.now() - t0, error: lastErr };
}

/** Minimal defensive extraction: anchor tags with meaningful text. */
export function extractCandidates(html: string, source: SourceConfig): Candidate[] {
  const out: Candidate[] = [];
  const re = /<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = re.exec(html)) !== null && out.length < 10) {
    const href = m[1];
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (text.length < 12 || text.length > 160) continue;
    let link: string;
    try {
      link = new URL(href, source.url).toString();
    } catch {
      continue;
    }
    if (seen.has(link)) continue;
    seen.add(link);
    out.push({ name: text.slice(0, 80), text, link, source: source.id });
  }
  return out;
}
