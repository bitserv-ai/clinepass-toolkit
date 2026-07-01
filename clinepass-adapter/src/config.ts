// Đọc toàn bộ config từ env ở một chỗ, fail sớm và rõ ràng nếu thiếu thứ
// bắt buộc, thay vì để lỗi mơ hồ xuất hiện giữa chừng lúc request.

export interface Config {
  port: number;
  upstreamBase: string;
  defaultApiKey?: string;
  upstreamTimeoutMs: number;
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

export function loadConfig(): Config {
  const logLevel = (process.env.LOG_LEVEL ?? "info") as Config["logLevel"];
  if (!["debug", "info", "warn", "error"].includes(logLevel)) {
    throw new Error(`LOG_LEVEL không hợp lệ: "${logLevel}" (debug|info|warn|error)`);
  }

  return {
    port: parseIntEnv("PORT", 8787),
    upstreamBase: process.env.CLINEPASS_UPSTREAM_BASE ?? "https://api.cline.bot/api/v1",
    defaultApiKey: process.env.CLINE_API_KEY,
    upstreamTimeoutMs: parseIntEnv("UPSTREAM_TIMEOUT_MS", 120_000),
    upstreamMaxRetries: parseIntEnv("UPSTREAM_MAX_RETRIES", 2, 0),
    logLevel,
  };
}
