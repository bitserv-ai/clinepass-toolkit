# opencode-clinepass

Plugin opencode để dùng ClinePass thông qua `clinepass-adapter` (package đi
kèm — xem thư mục `clinepass-adapter/`). Plugin này KHÔNG tự nói chuyện với
`api.cline.bot`, nó chỉ khai báo provider trong config của opencode, trỏ vào
adapter local xử lý sẵn các quirk của ClinePass.

## Yêu cầu

1. `clinepass-adapter` phải đang chạy (mặc định ở `localhost:8787`):
   ```bash
   cd clinepass-adapter
   npm run dev
   ```

## Cài plugin

### Cách 1 — local plugin (khuyên dùng để tự sửa/tuỳ biến)

Copy thư mục này vào:
```
~/.config/opencode/plugins/opencode-clinepass/
```
hoặc trong project:
```
.opencode/plugins/opencode-clinepass/
```

### Cách 2 — publish lên npm rồi khai báo trong config

Nếu bạn publish package này lên npm, thêm vào `opencode.json`:
```json
{
  "plugin": ["opencode-clinepass"]
}
```

## Lấy API key vào opencode

Plugin chỉ khai báo baseURL, KHÔNG khai báo API key cứng. Chạy:
```bash
opencode auth login
```
Chọn **Other**, nhập provider ID là `clinepass`, dán ClinePass API key thật
của bạn (lấy ở app.cline.bot > Settings > API Keys). opencode sẽ tự gửi key
này dưới dạng `Authorization: Bearer ...` tới adapter, và adapter forward
tiếp lên ClinePass — không cần set `CLINE_API_KEY` trong `.env` của adapter
nếu làm theo cách này.

## Dùng

Trong opencode, chạy `/models`, chọn provider **ClinePass (via adapter)**,
chọn model (`glm-5.2`, `kimi-k2.7-code`, `kimi-k2.6`, ...).

## Đổi endpoint adapter

Nếu bạn không chạy adapter ở `localhost:8787` (ví dụ deploy lên VPS riêng),
set env trước khi mở opencode:
```bash
export CLINEPASS_ADAPTER_URL="https://your-adapter-host/v1"
```

## Thêm model

Sửa `MODELS` trong `src/index.ts`, id phải khớp với id khai báo trong
`clinepass-adapter/src/models.ts`.
