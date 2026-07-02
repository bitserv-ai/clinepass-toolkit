import type { Plugin } from "@opencode-ai/plugin";

// clinepass-adapter (see the separate "clinepass-adapter" package) handles
// ClinePass quirks (cline-pass/ prefix, max_completion_tokens, reasoning_effort,
// reasoning fields...). This plugin only declares a provider in opencode's
// config pointing at that adapter — it does not transform request/response
// inside the plugin, to avoid duplicated logic and ease maintenance.
//
// Defaults to the locally running adapter. If you deploy the adapter elsewhere
// (VPS, container...), set CLINEPASS_ADAPTER_URL before running opencode.
const ADAPTER_BASE_URL =
  process.env.CLINEPASS_ADAPTER_URL ?? "http://localhost:8787/v1";

// Models shown in opencode's /models picker. Must match the short IDs declared
// in clinepass-adapter/src/models.ts (NOT the full cline-pass/ prefixed IDs —
// the adapter adds that prefix).
const MODELS: Record<string, { name: string }> = {
  "glm-5.2": { name: "GLM 5.2 (ClinePass)" },
  "kimi-k2.7-code": { name: "Kimi K2.7 Code (ClinePass)" },
  "kimi-k2.6": { name: "Kimi K2.6 (ClinePass)" },
  "deepseek-v4-pro": { name: "DeepSeek V4 Pro (ClinePass)" },
  "deepseek-v4-flash": { name: "DeepSeek V4 Flash (ClinePass)" },
  "mimo-v2.5": { name: "MiMo V2.5 (ClinePass)" },
  "mimo-v2.5-pro": { name: "MiMo V2.5 Pro (ClinePass)" },
  "minimax-m3": { name: "MiniMax M3 (ClinePass)" },
  "qwen3.7-max": { name: "Qwen3.7 Max (ClinePass)" },
  "qwen3.7-plus": { name: "Qwen3.7 Plus (ClinePass)" },
};

export const ClinePassPlugin: Plugin = async () => {
  return {
    config: async (config) => {
      config.provider = config.provider ?? {};
      config.provider.clinepass = {
        npm: "@ai-sdk/openai-compatible",
        name: "ClinePass (via adapter)",
        options: {
          baseURL: ADAPTER_BASE_URL,
        },
        models: MODELS,
      };
    },
  };
};

export default ClinePassPlugin;
