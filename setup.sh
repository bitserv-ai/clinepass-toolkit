#!/usr/bin/env bash
# Setup toàn bộ clinepass-toolkit: cài dependency, tạo .env, cấp quyền script.
# Chạy 1 lần sau khi giải nén/clone project.

set -euo pipefail
cd "$(dirname "$0")"

echo "==> Cài dependencies (npm workspaces: clinepass-adapter + opencode-clinepass)"
npm install

if [ ! -f "clinepass-adapter/.env" ]; then
  cp clinepass-adapter/.env.example clinepass-adapter/.env
  echo "==> Đã tạo clinepass-adapter/.env — MỞ FILE NÀY VÀ ĐIỀN CLINE_API_KEY"
else
  echo "==> clinepass-adapter/.env đã tồn tại, không ghi đè"
fi

chmod +x codex-clinepass/setup.sh

echo ""
echo "==> Xong. Các bước tiếp theo:"
echo "1. Điền CLINE_API_KEY vào clinepass-adapter/.env (lấy tại app.cline.bot > Settings > API Keys)"
echo "2. Chạy adapter:      npm run dev"
echo "3. opencode:          xem opencode-clinepass/README.md"
echo "4. Codex CLI:         cd codex-clinepass && ./setup.sh"
echo "5. Kiểm tra:          npm test"
