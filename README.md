# clinepass-toolkit

Dùng model của **ClinePass** (subscription của Cline: GLM, Kimi, DeepSeek,
MiMo, MiniMax, Qwen...) trong các coding agent khác ngoài Cline — opencode,
Codex CLI, 9Router — thông qua một adapter OpenAI-compatible tự viết.

Đây KHÔNG phải công cụ bypass xác thực hay billing. Bạn vẫn cần một
subscription ClinePass hợp lệ; mọi usage vẫn tính vào quota của bạn như
bình thường. Project này chỉ dịch format request/response vì endpoint thật
của ClinePass lệch chuẩn OpenAI ở vài điểm (xem chi tiết trong
`clinepass-adapter/README.md`).

## Cấu trúc

```
clinepass-toolkit/
├── clinepass-adapter/      # Core: proxy OpenAI-compatible <-> ClinePass thật
│   ├── src/
│   │   ├── config.ts       # đọc + validate env
│   │   ├── logger.ts       # log có cấp độ, tự redact API key
│   │   ├── models.ts       # catalog 10 model ClinePass chính thức
│   │   ├── transform.ts    # convert request/response
│   │   ├── upstream.ts     # fetch có timeout + retry
│   │   ├── validate.ts     # validate request body
│   │   ├── app.ts          # Hono app + routes
│   │   └── index.ts        # entry point
│   └── test/                # 25 test, node:test, không cần network thật
│
├── opencode-clinepass/      # Plugin opencode: tự khai báo provider trỏ vào adapter
│
├── codex-clinepass/         # Config snippet + script setup cho Codex CLI
│
├── setup.sh                 # Setup 1 lệnh cho toàn bộ toolkit
└── package.json              # npm workspaces gộp adapter + opencode plugin
```

**Nguyên lý chung**: mọi tool (opencode, Codex, 9Router...) đều nói chuyện
với `clinepass-adapter` qua `http://localhost:8787/v1` — một endpoint OpenAI
chat-completions chuẩn. Adapter lo phần dịch sang format thật ClinePass cần
(`https://api.cline.bot/api/v1`) và dịch response ngược lại.

```
opencode / Codex / 9Router / curl
        │  (chuẩn OpenAI chat-completions)
        ▼
clinepass-adapter (localhost:8787)
        │  (format thật của ClinePass: prefix model, max_completion_tokens...)
        ▼
api.cline.bot (ClinePass thật)
```

## Quick start

```bash
./setup.sh
# mở clinepass-adapter/.env, điền CLINE_API_KEY
npm run dev      # chạy adapter ở localhost:8787
npm test         # chạy test (không cần key)
```

## Gắn vào từng tool

| Tool | Xem hướng dẫn |
|---|---|
| **opencode** | [`opencode-clinepass/README.md`](./opencode-clinepass/README.md) — cài plugin, `opencode auth login` |
| **Codex CLI** | [`codex-clinepass/README.md`](./codex-clinepass/README.md) — `cd codex-clinepass && ./setup.sh` |
| **9Router** | Thêm adapter làm "Custom OpenAI-compatible provider" trong dashboard 9Router (base URL `http://localhost:8787/v1`), rồi trỏ tool của bạn vào endpoint chung của 9Router |
| **curl / test thủ công** | `curl http://localhost:8787/v1/chat/completions -H "authorization: Bearer $CLINE_API_KEY" -H "content-type: application/json" -d '{"model":"glm-5.2","messages":[{"role":"user","content":"hi"}]}'` |
| **Claude Code** | Xem lưu ý bên dưới — không có adapter riêng, và có vùng xám về ToS cần bạn tự cân nhắc |

### Về Claude Code

Claude Code nói chuyện bằng Anthropic Messages API, khác hẳn OpenAI
chat-completions mà adapter này implement, nên không gắn trực tiếp được.
9Router có hỗ trợ dịch Claude Messages ↔ OpenAI-compatible sẵn, nên nếu
muốn dùng theo hướng này thì đi qua 9Router (thêm ClinePass vào 9Router như
trên, rồi set `ANTHROPIC_BASE_URL` của Claude Code trỏ vào endpoint
9Router). Lưu ý: dùng `ANTHROPIC_BASE_URL` để route Claude Code sang model
không phải của Anthropic đang là vùng xám về ToS chưa có câu trả lời chính
thức từ Anthropic — tự cân nhắc rủi ro trước khi làm.

## Cập nhật danh sách model

`clinepass-adapter/src/models.ts` lấy từ docs chính thức
[docs.cline.bot/getting-started/clinepass](https://docs.cline.bot/getting-started/clinepass).
Đồng bộ tay với `opencode-clinepass/src/index.ts` nếu bạn cập nhật danh sách
này.

Project có script kiểm tra sync:
```bash
npm run check:model-sync
```

## Test & typecheck

```bash
npm test          # chạy test suite của clinepass-adapter
npm run typecheck # type-check
npm run check:model-sync
```

## License

Dùng cho mục đích cá nhân, đi kèm subscription ClinePass hợp lệ của bạn.
