# clinepass-adapter

Proxy OpenAI-compatible nhỏ đứng giữa client (opencode, 9router, Codex CLI,
hoặc bất kỳ client OpenAI-compatible nào) và ClinePass thật (`api.cline.bot`),
xử lý các điểm lệch chuẩn của ClinePass:

- Không có `GET /v1/models` → adapter tự phục vụ catalog local (`src/models.ts`, đủ 10 model chính thức)
- Model ID cần prefix `cline-pass/` → tự thêm, client chỉ cần gửi `glm-5.2`
- Cần `max_completion_tokens` thay vì `max_tokens` → tự convert
- `reasoning_effort: "max"` gây lỗi 500 → tự map về `"xhigh"`
- Field reasoning trong response là `reasoning` / `delta.reasoning` (không
  chuẩn) → adapter bổ sung thêm `reasoning_content` chuẩn OpenAI song song

Cộng thêm phần hạ tầng cho việc chạy thật:
- Timeout + retry (backoff) cho lỗi mạng khi gọi upstream — không retry lỗi
  HTTP hợp lệ (401/429/500 từ chính ClinePass), forward nguyên status/message
  cho client thấy đúng lý do
- Validate request tối thiểu trước khi tốn 1 lượt gọi upstream (thiếu
  `model`/`messages` → 400 ngay, không tốn quota)
- Log có cấu trúc (JSON metadata), tự động redact `Bearer <token>` trong log
- CORS bật sẵn
- Graceful shutdown (SIGINT/SIGTERM đóng server sạch)
- Bộ test (`npm test`) chạy bằng `node:test`, không cần network thật (mock `fetch`)

## Kiến trúc

```
src/
  config.ts     # đọc + validate env, fail sớm nếu sai
  logger.ts     # log có cấp độ, tự redact API key
  models.ts     # catalog 10 model ClinePass + hàm resolve prefix
  transform.ts  # convert request/response giữa format chuẩn <-> ClinePass
  upstream.ts   # fetch có timeout + retry
  validate.ts   # validate request body tối thiểu
  app.ts        # Hono app + routes (import được để test, không tự start server)
  index.ts      # entry point: start server + graceful shutdown
test/
  transform.test.ts  # unit test hàm convert, không cần network
  app.test.ts         # integration test route, mock global.fetch
  no-key.test.ts       # case riêng: hoàn toàn không có API key
```

## Chạy

```bash
cp .env.example .env
# điền CLINE_API_KEY = key bạn lấy từ app.cline.bot > Settings > API Keys
npm install
npm run dev
```

Server chạy ở `http://localhost:8787`.

## Test

```bash
npm run typecheck   # kiểm tra type
npm test            # 25 test, không cần API key hay network thật
```

## Config (env)

| Biến | Mặc định | Ghi chú |
|---|---|---|
| `HOST` | `127.0.0.1` | Host adapter lắng nghe (`0.0.0.0` nếu bạn muốn expose ra ngoài) |
| `PORT` | `8787` | Port adapter lắng nghe |
| `CLINE_API_KEY` | (không) | Fallback key nếu client không tự gửi `Authorization` header |
| `REQUIRE_AUTH_HEADER` | `false` | `true` để bắt buộc mọi request phải có `Authorization: Bearer ...` (không dùng fallback env key) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost,http://127.0.0.1` | Danh sách origin cho browser request (CSV), dùng `*` để mở toàn bộ |
| `CLINEPASS_UPSTREAM_BASE` | `https://api.cline.bot/api/v1` | Đổi nếu Cline thay đổi endpoint |
| `UPSTREAM_TIMEOUT_MS` | `120000` | Timeout mỗi lần gọi upstream |
| `STREAM_IDLE_TIMEOUT_MS` | `120000` | Idle-timeout khi đọc stream SSE từ upstream |
| `UPSTREAM_MAX_RETRIES` | `2` | Số lần retry khi lỗi mạng (không tính lỗi HTTP) |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` |

## Gắn vào opencode

Xem package riêng `opencode-clinepass/` — plugin tự động khai báo provider
trỏ vào adapter này.

## Gắn vào Codex CLI

Xem package riêng `codex-clinepass/` — config snippet + script setup tự động
cho `~/.codex/config.toml`.

## Gắn vào 9router (hoặc client OpenAI-compatible khác)

Trỏ `baseUrl` về `http://localhost:8787/v1`, model ID dùng đúng tên ngắn
(`glm-5.2`, `kimi-k2.7-code`, ...) khai báo trong `src/models.ts` — không cần
tự thêm prefix `cline-pass/`, adapter lo phần đó.

## Production notes

- Mặc định adapter bind `127.0.0.1` để tránh lộ cổng ra mạng ngoài. Chỉ set
  `HOST=0.0.0.0` khi bạn chủ động muốn expose.
- Nếu deploy public, bật `REQUIRE_AUTH_HEADER=true`, giới hạn
  `CORS_ALLOWED_ORIGINS`, và thêm auth/rate-limit ngoài adapter vì bất kỳ ai
  gọi được adapter cũng có thể tiêu quota ClinePass của bạn.
- Log KHÔNG bao giờ in ra API key thật (tự động redact `Bearer <token>`),
  nhưng vẫn nên tránh log ra nơi công khai nếu log chứa nội dung message của
  người dùng.
- Adapter chỉ dịch format request/response, KHÔNG bypass xác thực hay
  billing của ClinePass — mọi usage vẫn tính vào subscription ClinePass của
  bạn như bình thường.
