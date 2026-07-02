export interface ValidationError {
  message: string;
}

const VALID_MESSAGE_ROLES = new Set(["system", "user", "assistant", "tool", "developer", "function"]);
const VALID_REASONING_EFFORTS = new Set(["minimal", "low", "medium", "high", "xhigh", "max"]);

function isPositiveInteger(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) > 0;
}

// Minimal validation — enough to block clearly invalid requests before spending
// an upstream call (and your ClinePass quota). Does not validate the full OpenAI
// schema because ClinePass/upstream will report more detailed errors for that.
export function validateChatCompletionBody(body: unknown): ValidationError | null {
  if (typeof body !== "object" || body === null) {
    return { message: "Request body must be a JSON object" };
  }
  const b = body as Record<string, unknown>;

  if (typeof b.model !== "string" || b.model.trim() === "") {
    return { message: "Missing field 'model' (string)" };
  }

  if (!Array.isArray(b.messages) || b.messages.length === 0) {
    return { message: "Missing field 'messages' (non-empty array)" };
  }

  for (const [i, m] of b.messages.entries()) {
    if (typeof m !== "object" || m === null) {
      return { message: `messages[${i}] must be an object` };
    }
    const msg = m as Record<string, unknown>;
    if (typeof msg.role !== "string" || msg.role.trim() === "") {
      return { message: `messages[${i}].role must be a string` };
    }
    if (!VALID_MESSAGE_ROLES.has(msg.role)) {
      return { message: `messages[${i}].role is invalid: "${msg.role}"` };
    }
    if (
      msg.content !== undefined
      && typeof msg.content !== "string"
      && !Array.isArray(msg.content)
      && msg.content !== null
    ) {
      return { message: `messages[${i}].content must be string | array | null` };
    }
  }

  if (b.stream !== undefined && typeof b.stream !== "boolean") {
    return { message: "field 'stream' must be a boolean" };
  }

  if (b.max_tokens !== undefined && !isPositiveInteger(b.max_tokens)) {
    return { message: "field 'max_tokens' must be a positive integer" };
  }

  if (b.max_completion_tokens !== undefined && !isPositiveInteger(b.max_completion_tokens)) {
    return { message: "field 'max_completion_tokens' must be a positive integer" };
  }

  if (b.reasoning_effort !== undefined) {
    if (typeof b.reasoning_effort !== "string") {
      return { message: "field 'reasoning_effort' must be a string" };
    }
    const normalized = b.reasoning_effort.trim().toLowerCase();
    if (!VALID_REASONING_EFFORTS.has(normalized)) {
      return {
        message:
          "field 'reasoning_effort' is invalid (accepted: minimal|low|medium|high|xhigh|max)",
      };
    }
  }

  return null;
}
