import { resolveUpstreamModelId } from "./models.js";

const VALID_REASONING_EFFORTS = new Set([
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
]);

// ClinePass returns HTTP 500 if reasoning_effort = "max" (a common value in many
// clients, including opencode). Map "max" -> "xhigh" (the highest level actually
// supported). Unknown values are dropped to avoid unintended usage spikes.
function normalizeReasoningEffort(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase();
  if (VALID_REASONING_EFFORTS.has(normalized)) return normalized;
  if (normalized === "max") return "xhigh";
  return undefined;
}

/**
 * Convert a standard OpenAI-compatible request (as sent by opencode / 9router)
 * into the body ClinePass actually expects.
 */
export function toUpstreamRequestBody(clientBody: Record<string, any>) {
  const body: Record<string, any> = { ...clientBody };

  // 1. Model ID needs cline-pass/ prefix
  if (typeof body.model === "string") {
    body.model = resolveUpstreamModelId(body.model);
  }

  // 2. max_tokens -> max_completion_tokens
  //    (Fireworks routing layer counts reasoning tokens toward max_tokens, so
  //    max_completion_tokens is required to leave budget for content)
  if (
    Number.isInteger(body.max_tokens)
    && Number(body.max_tokens) > 0
    && body.max_completion_tokens === undefined
  ) {
    body.max_completion_tokens = body.max_tokens;
  }
  delete body.max_tokens;

  // 3. reasoning_effort: normalize to avoid HTTP 500 from "max"
  if (body.reasoning_effort !== undefined) {
    const normalized = normalizeReasoningEffort(body.reasoning_effort);
    if (normalized) body.reasoning_effort = normalized;
    else delete body.reasoning_effort;
  }

  return body;
}

/**
 * Convert a non-streaming ClinePass response to standard OpenAI format so
 * clients (opencode/9router) read the reasoning field correctly.
 */
export function fromUpstreamResponseBody(upstreamBody: any) {
  if (!upstreamBody?.choices) return upstreamBody;

  for (const choice of upstreamBody.choices) {
    const msg = choice.message;
    if (msg && msg.reasoning !== undefined && msg.reasoning_content === undefined) {
      msg.reasoning_content = msg.reasoning;
    }
  }
  return upstreamBody;
}

/**
 * Convert one SSE chunk ("data: {...}") from ClinePass to OpenAI standard.
 * ClinePass uses delta.reasoning instead of delta.reasoning_content, and adds
 * non-standard reasoning_details — we keep original fields to avoid data loss
 * and add the standard field so generic clients can read it.
 */
export function transformStreamChunk(rawLine: string): string {
  if (!rawLine.startsWith("data:")) return rawLine;

  const payload = rawLine.slice(5).trim();
  if (payload === "[DONE]") return rawLine;

  try {
    const json = JSON.parse(payload);
    if (json?.choices) {
      for (const choice of json.choices) {
        const delta = choice.delta;
        if (delta && delta.reasoning !== undefined && delta.reasoning_content === undefined) {
          delta.reasoning_content = delta.reasoning;
        }
      }
    }
    return `data: ${JSON.stringify(json)}`;
  } catch {
    // If parsing fails, forward as-is — do not break the stream
    return rawLine;
  }
}
