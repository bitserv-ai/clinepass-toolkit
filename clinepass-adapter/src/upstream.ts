import type { Logger } from "./logger.js";

export interface FetchUpstreamOptions {
  url: string;
  body: unknown;
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  logger: Logger;
}

// Lỗi mạng (timeout, DNS fail, connection reset...) đáng để retry.
// Lỗi HTTP hợp lệ (401, 400, 429, 500 từ chính ClinePass) KHÔNG retry ở đây —
// để nguyên cho caller xử lý và trả đúng status code về client, tránh
// che giấu lỗi thật hoặc nhân đôi side-effect không cần thiết.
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
      logger.warn("Upstream fetch thất bại, sẽ thử lại nếu còn lượt", {
        attempt: attempt + 1,
        maxRetries,
        reason: isAbort ? "timeout" : (err as Error)?.message,
      });
      if (attempt < maxRetries) {
        // Backoff tuyến tính đơn giản: 300ms, 600ms, 900ms...
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Upstream fetch thất bại không rõ lý do");
}
