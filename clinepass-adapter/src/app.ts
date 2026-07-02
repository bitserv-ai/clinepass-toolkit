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

const corsOrigin = config.corsAllowedOrigins.includes("*")
  ? "*"
  : config.corsAllowedOrigins;

app.use(
  "*",
  cors({
    origin: corsOrigin,
    allowHeaders: ["authorization", "content-type"],
  }),
);

function resolveApiKey(c: any): string | undefined {
  const auth = c.req.header("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  if (config.requireAuthHeader) return undefined;
  return config.defaultApiKey;
}

function errorResponse(
  c: any,
  status: number,
  message: string,
  type: string,
  code: string,
  param?: string,
) {
  return c.json(
    {
      error: {
        message,
        type,
        code,
        ...(param ? { param } : {}),
      },
    },
    status as any,
  );
}

function toSingleLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

async function readWithTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs: number,
): Promise<ReadableStreamReadResult<Uint8Array>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Upstream stream idle timeout after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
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
// ClinePass has no such endpoint (404 upstream). Return local catalog.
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
    logger.warn("Missing API key", { requestId });
    return errorResponse(
      c,
      401,
      "Missing ClinePass API key (Authorization header or CLINE_API_KEY env)",
      "authentication_error",
      "missing_api_key",
    );
  }

  let clientBody: unknown;
  try {
    clientBody = await c.req.json();
  } catch {
    return errorResponse(
      c,
      400,
      "Request body is not valid JSON",
      "invalid_request_error",
      "invalid_json",
    );
  }

  const validationError = validateChatCompletionBody(clientBody);
  if (validationError) {
    logger.warn("Invalid request body", { requestId, reason: validationError.message });
    return errorResponse(
      c,
      400,
      validationError.message,
      "invalid_request_error",
      "invalid_request",
    );
  }

  const upstreamBody = toUpstreamRequestBody(clientBody as Record<string, unknown>);
  const isStream = Boolean(upstreamBody.stream);

  logger.info("Forwarding request to ClinePass", {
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
    logger.error("Could not connect to ClinePass after retries", {
      requestId,
      error: (err as Error)?.message,
    });
    return errorResponse(
      c,
      502,
      "Could not connect to ClinePass (timeout or network error). Try again later.",
      "api_connection_error",
      "upstream_network_error",
    );
  }

  if (!upstreamRes.ok) {
    const errText = await upstreamRes.text();
    logger.warn("ClinePass returned an error", { requestId, status: upstreamRes.status });
    const contentType = upstreamRes.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        const upstreamJson = JSON.parse(errText);
        if (upstreamJson?.error && typeof upstreamJson.error === "object") {
          const normalized = {
            ...upstreamJson,
            error: {
              ...upstreamJson.error,
              type: upstreamJson.error.type ?? "upstream_error",
              code: upstreamJson.error.code ?? "upstream_http_error",
            },
          };
          return c.json(normalized, upstreamRes.status as any);
        }
      } catch {
        // fallback to standard error format below
      }
    }
    const fallbackMessage = toSingleLine(errText) || `ClinePass upstream error (${upstreamRes.status})`;
    return errorResponse(
      c,
      upstreamRes.status,
      fallbackMessage,
      "upstream_error",
      "upstream_http_error",
    );
  }

  if (!isStream) {
    let json: unknown;
    try {
      json = await upstreamRes.json();
    } catch {
      return errorResponse(
        c,
        502,
        "ClinePass returned a non-JSON response",
        "upstream_error",
        "invalid_upstream_json",
      );
    }
    logger.info("Request completed (non-stream)", { requestId });
    return c.json(fromUpstreamResponseBody(json));
  }

  if (!upstreamRes.body) {
    return errorResponse(
      c,
      502,
      "ClinePass returned an empty stream (missing response body)",
      "upstream_error",
      "missing_upstream_body",
    );
  }
  const upstreamStreamBody = upstreamRes.body;

  // Streaming: read SSE from upstream, transform each chunk, forward to client
  return new Response(
    new ReadableStream({
      async start(controller) {
        const reader = upstreamStreamBody.getReader();
        const decoder = new TextDecoder();
        const encoder = new TextEncoder();
        let buffer = "";
        let sawDone = false;

        const enqueueSafely = (text: string) => {
          try {
            controller.enqueue(encoder.encode(text));
          } catch {
            // Client closed the connection or the stream already ended.
          }
        };

        const processLine = (line: string) => {
          if (line.trim() === "") {
            enqueueSafely("\n");
            return;
          }
          const transformed = transformStreamChunk(line);
          if (transformed.trim() === "data: [DONE]") sawDone = true;
          enqueueSafely(`${transformed}\n`);
        };

        try {
          while (true) {
            const { done, value } = await readWithTimeout(reader, config.streamIdleTimeoutMs);
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            while (true) {
              const newlineIdx = buffer.indexOf("\n");
              if (newlineIdx === -1) break;
              const rawLine = buffer.slice(0, newlineIdx);
              buffer = buffer.slice(newlineIdx + 1);
              processLine(rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine);
            }
          }
          buffer += decoder.decode();
          if (buffer.trim() !== "") {
            processLine(buffer.endsWith("\r") ? buffer.slice(0, -1) : buffer);
          }
          if (!sawDone) enqueueSafely("data: [DONE]\n\n");
          logger.info("Request completed (stream)", { requestId });
        } catch (err) {
          const message = (err as Error)?.message ?? "unknown stream error";
          logger.error("Error while reading upstream stream", {
            requestId,
            error: message,
          });
          const streamErrorPayload = JSON.stringify({
            error: {
              message: "Upstream stream interrupted",
              type: "api_connection_error",
              code: "upstream_stream_error",
              detail: message,
            },
          });
          enqueueSafely(`data: ${streamErrorPayload}\n\n`);
          if (!sawDone) enqueueSafely("data: [DONE]\n\n");
        } finally {
          reader.releaseLock();
          try {
            controller.close();
          } catch {
            // no-op
          }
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
app.notFound((c) => errorResponse(
  c,
  404,
  `No route for ${c.req.method} ${c.req.path}`,
  "invalid_request_error",
  "route_not_found",
));

app.onError((err, c) => {
  logger.error("Unexpected error", {
    error: err.message,
    ...(config.logLevel === "debug" ? { stack: err.stack } : {}),
  });
  return errorResponse(c, 500, "Internal adapter error", "internal_error", "internal_server_error");
});
