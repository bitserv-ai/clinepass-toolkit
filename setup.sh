#!/usr/bin/env bash
# Set up the full clinepass-toolkit: install dependencies, create .env, chmod scripts.
# Run once after extracting/cloning the project.

set -euo pipefail
cd "$(dirname "$0")"

echo "==> Installing dependencies (npm workspaces: clinepass-adapter + opencode-clinepass)"
npm install

if [ ! -f "clinepass-adapter/.env" ]; then
  cp clinepass-adapter/.env.example clinepass-adapter/.env
  echo "==> Created clinepass-adapter/.env — OPEN THIS FILE AND SET CLINE_API_KEY"
else
  echo "==> clinepass-adapter/.env already exists, not overwriting"
fi

chmod +x codex-clinepass/setup.sh

echo ""
echo "==> Done. Next steps:"
echo "1. Set CLINE_API_KEY in clinepass-adapter/.env (get it at app.cline.bot > Settings > API Keys)"
echo "2. Run adapter:      npm run dev"
echo "3. opencode:          see opencode-clinepass/README.md"
echo "4. Codex CLI:         cd codex-clinepass && ./setup.sh"
echo "5. Verify:            npm test"
