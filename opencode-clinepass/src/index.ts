import type { Plugin } from "@opencode-ai/plugin";

// Adapter clinepass-adapter (xem package riêng "clinepass-adapter") xử lý các
// quirk của ClinePass (prefix cline-pass/, max_completion_tokens,
// reasoning_effort, field reasoning...). Plugin này chỉ khai báo provider
// trong config của opencode để trỏ vào adapter đó — không tự làm transform
// request/response bên trong plugin, để tránh trùng logic và dễ bảo trì.
//
// Mặc định trỏ vào adapter chạy local. Nếu bạn deploy adapter ở nơi khác
// (VPS, container...), set biến môi trường CLINEPASS_ADAPTER_URL trước khi
// chạy opencode.
const ADAPTER_BASE_URL =
  process.env.CLINEPASS_ADAPTER_URL ?? "http://localhost:8787/v1";

// Danh sách model hiển thị trong /models picker của opencode. Phải khớp với
// các id ngắn khai báo trong clinepass-adapter/src/models.ts (KHÔNG phải id
// đầy đủ có prefix cline-pass/ — adapter tự thêm prefix đó).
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
