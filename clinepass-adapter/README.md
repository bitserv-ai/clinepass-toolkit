# clinepass-adapter

A small OpenAI-compatible proxy between clients (opencode, 9router, Codex CLI, or
any OpenAI-compatible client) and real ClinePass (`api.cline.bot`), handling
ClinePass quirks:

- No `GET /v1/models` → adapter serves a local catalog (`src/models.ts`, all 10 official models)
- Model IDs need the `cline-pass/` prefix → added automatically; clients send `glm-5.2`
- Requires `max_completion_tokens` instead of `max_tokens` → converted automatically
- `reasoning_effort: "max"` causes HTTP 500 → mapped to `"xhigh"`
- Response reasoning fields are `reasoning` / `delta.reasoning` (non-standard)
  → adapter also adds standard OpenAI `reasoning_content`

Plus production-oriented infrastructure:
- Timeout + retry (backoff) for network errors calling upstream — does not retry
  valid HTTP errors (401/429/500 from ClinePass itself); forwards real status/message
  so clients see the actual reason
- Minimal request validation before spending an upstream call (missing
  `model`/`messages` → 400 immediately, no quota spent)
- Structured logs (JSON metadata), auto-redact `Bearer <token>` in logs
- CORS enabled
- Graceful shutdown (SIGINT/SIGTERM closes server cleanly)
- Test suite (`npm test`) using `node:test`, no real network (mocked `fetch`)

## Architecture

```
src/
  config.ts     # read + validate env, fail early on misconfiguration
  logger.ts     # leveled logs, auto-redact API keys
  models.ts     # catalog of 10 ClinePass models + prefix resolver
  transform.ts  # convert request/response between standard <-> ClinePass
  upstream.ts   # fetch with timeout + retry
  validate.ts   # minimal request body validation
  app.ts        # Hono app + routes (importable for tests, does not start server)
  index.ts      # entry point: start server + graceful shutdown
test/
  transform.test.ts  # unit tests for conversion helpers, no network
  app.test.ts        # route integration tests, mock global.fetch
  no-key.test.ts     # separate case: no API key at all
```

## Run

```bash
cp .env.example .env
# set CLINE_API_KEY = key from app.cline.bot > Settings > API Keys
npm install
npm run dev
```

Server runs at `http://localhost:8787`.

## Test

```bash
npm run typecheck   # type-check
npm test            # 32 tests, no API key or real network needed
```

## Config (env)

| Variable | Default | Notes |
|---|---|---|
| `HOST` | `127.0.0.1` | Adapter bind host (`0.0.0.0` if you want to expose externally) |
| `PORT` | `8787` | Adapter listen port |
| `CLINE_API_KEY` | (none) | Fallback key if the client does not send an `Authorization` header |
| `REQUIRE_AUTH_HEADER` | `false` | `true` to require every request to send `Authorization: Bearer ...` (no env key fallback) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost,http://127.0.0.1` | Allowed browser origins (CSV); use `*` to allow all |
| `CLINEPASS_UPSTREAM_BASE` | `https://api.cline.bot/api/v1` | Change if Cline changes the endpoint |
| `UPSTREAM_TIMEOUT_MS` | `120000` | Timeout per upstream call |
| `STREAM_IDLE_TIMEOUT_MS` | `120000` | Idle timeout while reading SSE stream from upstream |
| `UPSTREAM_MAX_RETRIES` | `2` | Retries on network errors (not HTTP errors) |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` |

## Connect to opencode

See the separate `opencode-clinepass/` package — the plugin declares a provider
pointing at this adapter.

## Connect to Codex CLI

See the separate `codex-clinepass/` package — config snippet + setup script for
`~/.codex/config.toml`.

## Connect to 9router (or other OpenAI-compatible clients)

Point `baseUrl` to `http://localhost:8787/v1` and use the short model IDs from
`src/models.ts` (`glm-5.2`, `kimi-k2.7-code`, etc.) — no need to add the
`cline-pass/` prefix yourself; the adapter handles that.

## Production notes

- By default the adapter binds `127.0.0.1` to avoid exposing the port on the
  network. Only set `HOST=0.0.0.0` if you intentionally want to expose it.
- If deploying publicly, enable `REQUIRE_AUTH_HEADER=true`, restrict
  `CORS_ALLOWED_ORIGINS`, and add auth/rate-limiting outside the adapter because
  anyone who can reach the adapter can spend your ClinePass quota.
- Logs never print real API keys (auto-redact `Bearer <token>`), but still avoid
  logging to public places if logs may contain user message content.
- The adapter only translates request/response formats; it does NOT bypass
  ClinePass auth or billing — all usage still counts against your ClinePass
  subscription as usual.
