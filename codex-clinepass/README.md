# codex-clinepass

Kết nối Codex CLI với ClinePass thông qua `clinepass-adapter` (package đi
kèm). Codex không hỗ trợ "plugin" như opencode — cách chuẩn của Codex là
khai báo `[model_providers.<id>]` trong `~/.codex/config.toml`.

## Yêu cầu

`clinepass-adapter` phải đang chạy (mặc định `localhost:8787`):
```bash
cd clinepass-adapter
npm run dev
```

## Cài đặt (tự động)

```bash
chmod +x setup.sh
./setup.sh
```

Script sẽ:
- Backup `~/.codex/config.toml` hiện tại (nếu có)
- Nối thêm block `[model_providers.clinepass]` vào cuối file
- Idempotent — chạy nhiều lần không bị lặp block

## Cài đặt (thủ công)

Copy nội dung `config.toml.snippet` vào cuối `~/.codex/config.toml`.
Snippet mặc định chỉ thêm provider block (không tự override model mặc định toàn
cục). Nếu muốn đặt mặc định global, bỏ comment 2 dòng `model` /
`model_provider` trong snippet.

## Dùng

```bash
export CLINE_API_KEY="your_clinepass_api_key"
codex -c model_provider='"clinepass"' -c model='"glm-5.2"'
```

Hoặc set `model` / `model_provider` làm mặc định ngay trong
`~/.codex/config.toml` (dòng gợi ý đang để comment trong
`config.toml.snippet`) để khỏi phải gõ `-c` mỗi lần.

## Vì sao `wire_api = "chat"`

Codex hỗ trợ 2 kiểu API: `responses` (endpoint `/responses`, mặc định) và
`chat` (endpoint `/chat/completions`, chuẩn OpenAI cũ hơn). `clinepass-adapter`
chỉ implement `/chat/completions`, nên phải set `wire_api = "chat"` — để mặc
định `responses` sẽ ra lỗi 404.

## Đổi model

Model ID Codex dùng chính là field `model` gửi thẳng cho adapter — dùng đúng
id ngắn khai báo trong `clinepass-adapter/src/models.ts` (vd `glm-5.2`,
`kimi-k2.7-code`, `kimi-k2.6`), adapter tự thêm prefix `cline-pass/` khi
forward lên ClinePass thật.
