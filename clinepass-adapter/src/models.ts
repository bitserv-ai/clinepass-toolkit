// ClinePass không expose GET /v1/models (trả 404), nên adapter tự khai báo
// danh sách model để phục vụ /v1/models cho các client cần discovery
// (opencode, 9router, hoặc bất kỳ client OpenAI-compatible nào).
//
// Nguồn: docs.cline.bot/getting-started/clinepass (bảng "Models"), lấy ngày
// viết adapter này. Đây là danh sách CHÍNH THỨC từ Cline, không phải suy
// đoán. Nếu ClinePass thêm/bớt model sau này, cập nhật lại bảng ở link trên
// rồi sửa file này.
//
// Format nội bộ: `id` là cái client (opencode/9router) sẽ thấy và gửi lên.
// `upstreamId` là ID thật cần gửi cho ClinePass (có prefix cline-pass/).

export interface ClinePassModel {
  id: string; // ID public, client dùng cái này
  upstreamId: string; // ID thật cần gửi lên api.cline.bot
  ownedBy: string;
  reasoning?: boolean;
}

export const CLINEPASS_MODELS: ClinePassModel[] = [
  { id: "glm-5.2", upstreamId: "cline-pass/glm-5.2", ownedBy: "z-ai", reasoning: true },
  { id: "kimi-k2.7-code", upstreamId: "cline-pass/kimi-k2.7-code", ownedBy: "moonshotai", reasoning: true },
  { id: "kimi-k2.6", upstreamId: "cline-pass/kimi-k2.6", ownedBy: "moonshotai", reasoning: true },
  { id: "deepseek-v4-pro", upstreamId: "cline-pass/deepseek-v4-pro", ownedBy: "deepseek", reasoning: true },
  { id: "deepseek-v4-flash", upstreamId: "cline-pass/deepseek-v4-flash", ownedBy: "deepseek", reasoning: true },
  { id: "mimo-v2.5", upstreamId: "cline-pass/mimo-v2.5", ownedBy: "xiaomi" },
  { id: "mimo-v2.5-pro", upstreamId: "cline-pass/mimo-v2.5-pro", ownedBy: "xiaomi", reasoning: true },
  { id: "minimax-m3", upstreamId: "cline-pass/minimax-m3", ownedBy: "minimax", reasoning: true },
  { id: "qwen3.7-max", upstreamId: "cline-pass/qwen3.7-max", ownedBy: "alibaba", reasoning: true },
  { id: "qwen3.7-plus", upstreamId: "cline-pass/qwen3.7-plus", ownedBy: "alibaba", reasoning: true },
];

export function findModelByPublicId(id: string): ClinePassModel | undefined {
  return CLINEPASS_MODELS.find((m) => m.id === id);
}

// Cho phép client gửi thẳng ID upstream đầy đủ (vd "cline-pass/glm-5.2")
// hoặc đã có prefix "cline-pass/xxx" mà không khai báo trong catalog ở trên —
// vẫn forward được, chỉ là sẽ không có metadata phong phú.
export function resolveUpstreamModelId(clientModelId: string): string {
  const known = findModelByPublicId(clientModelId);
  if (known) return known.upstreamId;
  if (clientModelId.startsWith("cline-pass/")) return clientModelId;
  return `cline-pass/${clientModelId}`;
}
