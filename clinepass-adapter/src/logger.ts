import type { Config } from "./config.js";

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 } as const;
type Level = keyof typeof LEVELS;

// Redact bất kỳ chuỗi nào trông giống Bearer token trước khi log, để lỡ log
// nguyên request/response cũng không rò rỉ API key ra console/log file.
function redact(input: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof input === "string") {
    return input
      .replace(/Bearer\s+[\w.-]+/gi, "Bearer [redacted]")
      .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "sk-[redacted]");
  }
  if (Array.isArray(input)) return input.map((item) => redact(item, seen));
  if (typeof input === "object" && input !== null) {
    if (seen.has(input)) return "[circular]";
    seen.add(input);
    return Object.fromEntries(
      Object.entries(input).map(([k, v]) => [k, redact(v, seen)]),
    );
  }
  return input;
}

export function createLogger(config: Pick<Config, "logLevel">) {
  const threshold = LEVELS[config.logLevel];

  function log(level: Level, msg: string, meta?: Record<string, unknown>) {
    if (LEVELS[level] < threshold) return;
    const ts = new Date().toISOString();
    const safeMeta = meta ? (redact(meta) as Record<string, unknown>) : undefined;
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
