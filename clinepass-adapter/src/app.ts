import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { CLINEPASS_MODELS } from "./models.js";
import {
  toUpstreamRequestBody,
  fromUpstreamResponseBody,
  transformStreamChunk,
} from "./transform.js";
import { fetchUpstream } from "./upstream.js";
import { validateChatCompletionBody } from "./validate.js";

export const config = loadConfig();
export const logger = createLogger(config);

export const app = new Hono();

app.use("*", cors());

function resolveApiKey(c: any): string | undefined {
  const auth = c.req.header("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return config.defaultApiKey;
}

// --- /health ---------------------------------------------------------
app.get("/health", (c) =>
  c.json({
    ok: true,
    upstream: config.upstreamBase,
    hasDefaultApiKey: Boolean(config.defaultApiKey),
  }),
);

// --- /v1/models --------------------------------------------------------
// ClinePass không có endpoint này (404 upstream). Trả về catalog local.
app.get("/v1/models", (c) => {
  return c.json({
    object: "list",
    data: CLINEPASS_MODELS.map((m) => ({
      id: m.id,
      object: "model",
      owned_by: m.ownedBy,
    })),
  });
});

// --- /v1/chat/completions ------------------------------------------------
app.post("/v1/chat/completions", async (c) => {
  const requestId = crypto.randomUUID().slice(0, 8);
  const apiKey = resolveApiKey(c);

  if (!apiKey) {
    logger.warn("Thiếu API key", { requestId });
    return c.json(
      { error: { message: "Missing ClinePass API key (Authorization header or CLINE_API_KEY env)" } },
      401,
    );
  }

  let clientBody: unknown;
  try {
    clientBody = await c.req.json();
  } catch {
    return c.json({ error: { message: "Request body không phải JSON hợp lệ" } }, 400);
  }

  const validationError = validateChatCompletionBody(clientBody);
  if (validationError) {
    logger.warn("Request body không hợp lệ", { requestId, reason: validationError.message });
    return c.json({ error: { message: validationError.message } }, 400);
  }

  const upstreamBody = toUpstreamRequestBody(clientBody as Record<string, unknown>);
  const isStream = Boolean(upstreamBody.stream);

  logger.info("Forward request lên ClinePass", {
    requestId,
    model: upstreamBody.model,
    stream: isStream,
  });

  let upstreamRes: Response;
  try {
    upstreamRes = await fetchUpstream({
      url: `${config.upstreamBase}/chat/completions`,
      body: upstreamBody,
      apiKey,
      timeoutMs: config.upstreamTimeoutMs,
      maxRetries: config.upstreamMaxRetries,
      logger,
    });
  } catch (err) {
    logger.error("Không kết nối được ClinePass sau khi retry", {
      requestId,
      error: (err as Error)?.message,
    });
    return c.json(
      { error: { message: "Không thể kết nối tới ClinePass (timeout hoặc lỗi mạng). Thử lại sau." } },
      502,
    );
  }

  if (!upstreamRes.ok) {
    const errText = await upstreamRes.text();
    logger.warn("ClinePass trả lỗi", { requestId, status: upstreamRes.status });
    // Forward nguyên văn lỗi + status code thật từ ClinePass, không che giấu,
    // để client (opencode/9router/curl) thấy đúng lý do (401 sai key, 429
    // hết quota, 500 lỗi model...).
    c.header("content-type", upstreamRes.headers.get("content-type") ?? "application/json");
    return c.body(errText, upstreamRes.status as any);
  }

  if (!isStream) {
    const json = await upstreamRes.json();
    logger.info("Request hoàn tất (non-stream)", { requestId });
    return c.json(fromUpstreamResponseBody(json));
  }

  // Streaming: đọc SSE từ upstream, transform từng chunk, forward tiếp
  return new Response(
    new ReadableStream({
      async start(controller) {
        const reader = upstreamRes.body!.getReader();
        const decoder = new TextDecoder();
        const encoder = new TextEncoder();
        let buffer = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              if (line.trim() === "") {
                controller.enqueue(encoder.encode("\n"));
                continue;
              }
              const transformed = transformStreamChunk(line);
              controller.enqueue(encoder.encode(transformed + "\n"));
            }
          }
          logger.info("Request hoàn tất (stream)", { requestId });
        } catch (err) {
          logger.error("Lỗi giữa chừng khi đọc stream từ upstream", {
            requestId,
            error: (err as Error)?.message,
          });
        } finally {
          controller.close();
        }
      },
    }),
    {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      },
    },
  );
});

// --- 404 fallback ---------------------------------------------------------
app.notFound((c) =>
  c.json({ error: { message: `Không có route ${c.req.method} ${c.req.path}` } }, 404),
);

app.onError((err, c) => {
  logger.error("Lỗi không mong đợi", { error: err.message, stack: err.stack });
  return c.json({ error: { message: "Internal adapter error" } }, 500);
});
