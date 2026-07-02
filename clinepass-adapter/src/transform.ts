import { resolveUpstreamModelId } from "./models.js";

const VALID_REASONING_EFFORTS = new Set([
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
]);

// ClinePass trả HTTP 500 nếu reasoning_effort = "max" (giá trị chuẩn ở nhiều
// client khác, kể cả opencode). Map "max" -> "xhigh" (mức cao nhất thực sự
// được hỗ trợ). Giá trị lạ thì bỏ qua để tránh tăng usage ngoài ý muốn.
function normalizeReasoningEffort(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase();
  if (VALID_REASONING_EFFORTS.has(normalized)) return normalized;
  if (normalized === "max") return "xhigh";
  return undefined;
}

/**
 * Convert request OpenAI-compatible chuẩn (như opencode / 9router gửi lên)
 * thành body thật ClinePass cần.
 */
export function toUpstreamRequestBody(clientBody: Record<string, any>) {
  const body: Record<string, any> = { ...clientBody };

  // 1. Model ID cần prefix cline-pass/
  if (typeof body.model === "string") {
    body.model = resolveUpstreamModelId(body.model);
  }

  // 2. max_tokens -> max_completion_tokens
  //    (Fireworks routing layer tính reasoning tokens vào max_tokens, nên
  //    phải dùng max_completion_tokens để còn budget cho phần content)
  if (
    Number.isInteger(body.max_tokens)
    && Number(body.max_tokens) > 0
    && body.max_completion_tokens === undefined
  ) {
    body.max_completion_tokens = body.max_tokens;
  }
  delete body.max_tokens;

  // 3. reasoning_effort: chuẩn hoá, tránh lỗi 500 vì "max"
  if (body.reasoning_effort !== undefined) {
    const normalized = normalizeReasoningEffort(body.reasoning_effort);
    if (normalized) body.reasoning_effort = normalized;
    else delete body.reasoning_effort;
  }

  return body;
}

/**
 * Convert response non-streaming từ ClinePass về chuẩn OpenAI để client
 * (opencode/9router) hiểu đúng field reasoning.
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
 * Convert 1 chunk SSE (dạng "data: {...}") từ ClinePass sang chuẩn OpenAI.
 * ClinePass dùng delta.reasoning thay vì delta.reasoning_content, và có thêm
 * field phụ không chuẩn reasoning_details — ta giữ nguyên field gốc để
 * không mất data, chỉ bổ sung field chuẩn để client generic đọc được.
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
    // Không parse được thì forward nguyên văn, đừng làm hỏng stream
    return rawLine;
  }
}
