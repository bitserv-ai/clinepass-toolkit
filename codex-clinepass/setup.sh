#!/usr/bin/env bash
# Safely append ClinePass configuration to ~/.codex/config.toml:
# - Back up the original file before editing
# - Idempotent: running multiple times does not duplicate the block
# - Does not delete your other configuration

set -euo pipefail

CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
CONFIG_FILE="$CODEX_HOME/config.toml"
SNIPPET_MARKER="model_providers.clinepass"

mkdir -p "$CODEX_HOME"
touch "$CONFIG_FILE"

if grep -q "$SNIPPET_MARKER" "$CONFIG_FILE" 2>/dev/null; then
  echo "Found [$SNIPPET_MARKER] in $CONFIG_FILE — not adding again."
  echo "To reconfigure, delete that block yourself and run this script again."
  exit 0
fi

cp "$CONFIG_FILE" "$CONFIG_FILE.bak.$(date +%s)"
echo "Backed up original config."

cat <<'EOF' >> "$CONFIG_FILE"

# --- ClinePass (added by codex-clinepass setup script) ---
[model_providers.clinepass]
name = "ClinePass (via adapter)"
base_url = "http://localhost:8787/v1"
env_key = "CLINE_API_KEY"
wire_api = "chat"
requires_openai_auth = false
# --- end ClinePass block ---
EOF

echo "Added [model_providers.clinepass] to $CONFIG_FILE"
echo ""
echo "Next steps:"
echo "1. Make sure clinepass-adapter is running (npm run dev in clinepass-adapter)"
echo "2. export CLINE_API_KEY=\"your_clinepass_api_key\""
echo "3. Run: codex -c model_provider='\"clinepass\"' -c model='\"glm-5.2\"'"
echo "   or add model = \"glm-5.2\" / model_provider = \"clinepass\" as defaults in config.toml"
