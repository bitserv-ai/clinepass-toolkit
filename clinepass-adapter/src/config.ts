// Read all config from env in one place; fail early and clearly when required
// values are missing, instead of vague errors mid-request.

export interface Config {
  port: number;
  host: string;
  upstreamBase: string;
  defaultApiKey?: string;
  requireAuthHeader: boolean;
  corsAllowedOrigins: string[];
  upstreamTimeoutMs: number;
  streamIdleTimeoutMs: number;
  upstreamMaxRetries: number;
  logLevel: "debug" | "info" | "warn" | "error";
}

function parseIntEnv(name: string, fallback: number, min = 1): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min) {
    throw new Error(`Env ${name} must be a number >= ${min}, got: "${raw}"`);
  }
  return n;
}

function parseBooleanEnv(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`Env ${name} must be a boolean (true/false), got: "${raw}"`);
}

function parseCorsAllowedOriginsEnv(): string[] {
  const raw = process.env.CORS_ALLOWED_ORIGINS;
  if (!raw || raw.trim() === "") {
    // Default: only local web origins. CLI requests without Origin still work.
    return ["http://localhost", "http://127.0.0.1"];
  }
  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export function loadConfig(): Config {
  const logLevel = (process.env.LOG_LEVEL ?? "info") as Config["logLevel"];
  if (!["debug", "info", "warn", "error"].includes(logLevel)) {
    throw new Error(`Invalid LOG_LEVEL: "${logLevel}" (debug|info|warn|error)`);
  }

  return {
    port: parseIntEnv("PORT", 8787),
    host: process.env.HOST?.trim() || "127.0.0.1",
    upstreamBase: process.env.CLINEPASS_UPSTREAM_BASE ?? "https://api.cline.bot/api/v1",
    defaultApiKey: process.env.CLINE_API_KEY,
    requireAuthHeader: parseBooleanEnv("REQUIRE_AUTH_HEADER", false),
    corsAllowedOrigins: parseCorsAllowedOriginsEnv(),
    upstreamTimeoutMs: parseIntEnv("UPSTREAM_TIMEOUT_MS", 120_000),
    streamIdleTimeoutMs: parseIntEnv("STREAM_IDLE_TIMEOUT_MS", 120_000),
    upstreamMaxRetries: parseIntEnv("UPSTREAM_MAX_RETRIES", 2, 0),
    logLevel,
  };
}
