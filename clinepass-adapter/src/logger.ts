import type { Config } from "./config.js";

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 } as const;
type Level = keyof typeof LEVELS;

// Redact bất kỳ chuỗi nào trông giống Bearer token trước khi log, để lỡ log
// nguyên request/response cũng không rò rỉ API key ra console/log file.
function redact(input: unknown): unknown {
  if (typeof input === "string") {
    return input.replace(/Bearer\s+[\w-]+/gi, "Bearer [redacted]");
  }
  return input;
}

export function createLogger(config: Pick<Config, "logLevel">) {
  const threshold = LEVELS[config.logLevel];

  function log(level: Level, msg: string, meta?: Record<string, unknown>) {
    if (LEVELS[level] < threshold) return;
    const ts = new Date().toISOString();
    const safeMeta = meta ? Object.fromEntries(
      Object.entries(meta).map(([k, v]) => [k, redact(v)]),
    ) : undefined;
    const line = `[${ts}] [${level.toUpperCase()}] ${msg}`;
    const out = level === "error" || level === "warn" ? console.error : console.log;
    out(safeMeta ? `${line} ${JSON.stringify(safeMeta)}` : line);
  }

  return {
    debug: (msg: string, meta?: Record<string, unknown>) => log("debug", msg, meta),
    info: (msg: string, meta?: Record<string, unknown>) => log("info", msg, meta),
    warn: (msg: string, meta?: Record<string, unknown>) => log("warn", msg, meta),
    error: (msg: string, meta?: Record<string, unknown>) => log("error", msg, meta),
  };
}

export type Logger = ReturnType<typeof createLogger>;
