import * as fs from "fs";
import * as path from "path";

export interface SourceConfig {
  id: string;
  name: string;
  type: "html" | "telegram" | "rss";
  url: string;
}

export interface AppConfig {
  sources: SourceConfig[];
  allowedDomains: string[];
  intervalMinutes: number;
  scoreThreshold: number;
  fetchTimeoutMs: number;
  fetchRetries: number;
  maxCandidatesPerSource: number;
  monitorPort: number;
}

export interface Env {
  groqApiKey: string;
  groqModel: string;
  groqFallbackModel: string;
  port: number;
}

/** Hand-rolled .env parser (no dependency). process.env wins over the file. */
export function loadEnv(rootDir: string): Env {
  const fileVars: Record<string, string> = {};
  const envFile = path.join(rootDir, ".env");
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf-8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) fileVars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
    }
  }
  const get = (k: string): string => process.env[k] ?? fileVars[k] ?? "";
  return {
    groqApiKey: get("GROQ_API_KEY"),
    groqModel: get("GROQ_MODEL") || "openai/gpt-oss-120b",
    groqFallbackModel: get("GROQ_FALLBACK_MODEL") || "qwen/qwen3.8-27b",
    port: parseInt(get("PORT") || "3000", 10) || 3000,
  };
}

export function loadConfig(rootDir: string): AppConfig {
  const raw = fs.readFileSync(path.join(rootDir, "config.json"), "utf-8");
  return JSON.parse(raw) as AppConfig;
}

export function dataDir(rootDir: string): string {
  return path.join(rootDir, "data");
}
