#!/usr/bin/env bash
# Nối cấu hình ClinePass vào ~/.codex/config.toml một cách an toàn:
# - Backup file gốc trước khi sửa
# - Idempotent: chạy nhiều lần không bị lặp block
# - Không tự ý xoá cấu hình khác của bạn

set -euo pipefail

CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
CONFIG_FILE="$CODEX_HOME/config.toml"
SNIPPET_MARKER="model_providers.clinepass"

mkdir -p "$CODEX_HOME"
touch "$CONFIG_FILE"

if grep -q "$SNIPPET_MARKER" "$CONFIG_FILE" 2>/dev/null; then
  echo "Đã thấy [$SNIPPET_MARKER] trong $CONFIG_FILE — không thêm lại."
  echo "Muốn cấu hình lại thì tự xoá block đó rồi chạy lại script này."
  exit 0
fi

cp "$CONFIG_FILE" "$CONFIG_FILE.bak.$(date +%s)"
echo "Đã backup config gốc."

cat <<'EOF' >> "$CONFIG_FILE"

# --- ClinePass (thêm bởi codex-clinepass setup script) ---
[model_providers.clinepass]
name = "ClinePass (via adapter)"
base_url = "http://localhost:8787/v1"
env_key = "CLINE_API_KEY"
wire_api = "chat"
requires_openai_auth = false
# --- hết block ClinePass ---
EOF

echo "Đã thêm [model_providers.clinepass] vào $CONFIG_FILE"
echo ""
echo "Bước tiếp theo:"
echo "1. Đảm bảo clinepass-adapter đang chạy (npm run dev trong thư mục clinepass-adapter)"
echo "2. export CLINE_API_KEY=\"your_clinepass_api_key\""
echo "3. Dùng: codex -c model_provider='\"clinepass\"' -c model='\"glm-5.2\"'"
echo "   hoặc thêm model = \"glm-5.2\" / model_provider = \"clinepass\" làm mặc định trong config.toml"
