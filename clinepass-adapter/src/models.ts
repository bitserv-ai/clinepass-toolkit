// ClinePass does not expose GET /v1/models (returns 404), so the adapter declares
// the model list locally to serve /v1/models for clients that need discovery
// (opencode, 9router, or any OpenAI-compatible client).
//
// Source: docs.cline.bot/getting-started/clinepass ("Models" table), as of when
// this adapter was written. This is the OFFICIAL list from Cline, not guessed.
// If ClinePass adds/removes models later, update the table at the link above
// and then update this file.
//
// Internal format: `id` is what clients (opencode/9router) see and send.
// `upstreamId` is the real ID sent to ClinePass (with cline-pass/ prefix).

export interface ClinePassModel {
  id: string; // public ID clients use
  upstreamId: string; // real ID sent to api.cline.bot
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

// Allow clients to send the full upstream ID (e.g. "cline-pass/glm-5.2")
// or an ID with the "cline-pass/xxx" prefix even if not listed above —
// still forwarded, just without rich metadata.
export function resolveUpstreamModelId(clientModelId: string): string {
  const known = findModelByPublicId(clientModelId);
  if (known) return known.upstreamId;
  if (clientModelId.startsWith("cline-pass/")) return clientModelId;
  return `cline-pass/${clientModelId}`;
}
