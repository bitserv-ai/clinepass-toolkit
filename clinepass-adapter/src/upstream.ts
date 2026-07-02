import type { Logger } from "./logger.js";

export interface FetchUpstreamOptions {
  url: string;
  body: unknown;
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  logger: Logger;
}

// Network errors (timeout, DNS failure, connection reset...) are worth retrying.
// Valid HTTP errors (401, 400, 429, 500 from ClinePass itself) are NOT retried
// here — left to the caller to handle and return the correct status code,
// avoiding hidden errors or duplicated side effects.
export async function fetchUpstream(opts: FetchUpstreamOptions): Promise<Response> {
  const { url, body, apiKey, timeoutMs, maxRetries, logger } = opts;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      const isAbort = err instanceof Error && err.name === "AbortError";
      logger.warn("Upstream fetch failed, will retry if attempts remain", {
        attempt: attempt + 1,
        maxRetries,
        reason: isAbort ? "timeout" : (err as Error)?.message,
      });
      if (attempt < maxRetries) {
        // Simple linear backoff: 300ms, 600ms, 900ms...
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Upstream fetch failed for unknown reason");
}
