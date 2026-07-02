export interface ValidationError {
  message: string;
}

const VALID_MESSAGE_ROLES = new Set(["system", "user", "assistant", "tool", "developer", "function"]);
const VALID_REASONING_EFFORTS = new Set(["minimal", "low", "medium", "high", "xhigh", "max"]);

function isPositiveInteger(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) > 0;
}

// Validate tối thiểu — đủ để chặn request rõ ràng sai trước khi tốn 1 lượt
// gọi upstream (và tốn quota ClinePass của bạn), không cố validate toàn bộ
// OpenAI schema vì ClinePass/upstream sẽ tự báo lỗi chi tiết hơn cho phần đó.
export function validateChatCompletionBody(body: unknown): ValidationError | null {
  if (typeof body !== "object" || body === null) {
    return { message: "Request body phải là JSON object" };
  }
  const b = body as Record<string, unknown>;

  if (typeof b.model !== "string" || b.model.trim() === "") {
    return { message: "Thiếu field 'model' (string)" };
  }

  if (!Array.isArray(b.messages) || b.messages.length === 0) {
    return { message: "Thiếu field 'messages' (non-empty array)" };
  }

  for (const [i, m] of b.messages.entries()) {
    if (typeof m !== "object" || m === null) {
      return { message: `messages[${i}] phải là object` };
    }
    const msg = m as Record<string, unknown>;
    if (typeof msg.role !== "string" || msg.role.trim() === "") {
      return { message: `messages[${i}].role phải là string` };
    }
    if (!VALID_MESSAGE_ROLES.has(msg.role)) {
      return { message: `messages[${i}].role không hợp lệ: "${msg.role}"` };
    }
    if (
      msg.content !== undefined
      && typeof msg.content !== "string"
      && !Array.isArray(msg.content)
      && msg.content !== null
    ) {
      return { message: `messages[${i}].content phải là string | array | null` };
    }
  }

  if (b.stream !== undefined && typeof b.stream !== "boolean") {
    return { message: "field 'stream' phải là boolean" };
  }

  if (b.max_tokens !== undefined && !isPositiveInteger(b.max_tokens)) {
    return { message: "field 'max_tokens' phải là số nguyên dương" };
  }

  if (b.max_completion_tokens !== undefined && !isPositiveInteger(b.max_completion_tokens)) {
    return { message: "field 'max_completion_tokens' phải là số nguyên dương" };
  }

  if (b.reasoning_effort !== undefined) {
    if (typeof b.reasoning_effort !== "string") {
      return { message: "field 'reasoning_effort' phải là string" };
    }
    const normalized = b.reasoning_effort.trim().toLowerCase();
    if (!VALID_REASONING_EFFORTS.has(normalized)) {
      return {
        message:
          "field 'reasoning_effort' không hợp lệ (chỉ nhận minimal|low|medium|high|xhigh|max)",
      };
    }
  }

  return null;
}
