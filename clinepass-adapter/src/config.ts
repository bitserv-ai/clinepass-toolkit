// Đọc toàn bộ config từ env ở một chỗ, fail sớm và rõ ràng nếu thiếu thứ
// bắt buộc, thay vì để lỗi mơ hồ xuất hiện giữa chừng lúc request.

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
    throw new Error(`Env ${name} phải là số >= ${min}, nhận được: "${raw}"`);
  }
  return n;
}

function parseBooleanEnv(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`Env ${name} phải là boolean (true/false), nhận được: "${raw}"`);
}

function parseCorsAllowedOriginsEnv(): string[] {
  const raw = process.env.CORS_ALLOWED_ORIGINS;
  if (!raw || raw.trim() === "") {
    // Mặc định chỉ cho phép web-origin local. CLI request không có Origin vẫn hoạt động.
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
    throw new Error(`LOG_LEVEL không hợp lệ: "${logLevel}" (debug|info|warn|error)`);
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
