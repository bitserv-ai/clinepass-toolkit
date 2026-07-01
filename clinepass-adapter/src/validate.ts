export interface ValidationError {
  message: string;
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
    if (typeof msg.role !== "string") {
      return { message: `messages[${i}].role phải là string` };
    }
  }

  return null;
}
