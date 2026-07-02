# clinepass-toolkit

Use **ClinePass** models (Cline subscription: GLM, Kimi, DeepSeek, MiMo, MiniMax,
Qwen, etc.) in coding agents other than Cline — opencode, Codex CLI, 9Router — via
a custom OpenAI-compatible adapter.

This is NOT an auth or billing bypass tool. You still need a valid ClinePass
subscription; all usage counts against your quota as usual. This project only
translates request/response formats because the real ClinePass endpoint diverges
from the OpenAI standard in a few places (see `clinepass-adapter/README.md` for
details).

## Structure

```
clinepass-toolkit/
├── clinepass-adapter/      # Core: OpenAI-compatible proxy <-> real ClinePass
│   ├── src/
│   │   ├── config.ts       # read + validate env
│   │   ├── logger.ts       # leveled logs, auto-redact API keys
│   │   ├── models.ts       # catalog of 10 official ClinePass models
│   │   ├── transform.ts    # convert request/response
│   │   ├── upstream.ts     # fetch with timeout + retry
│   │   ├── validate.ts     # validate request body
│   │   ├── app.ts          # Hono app + routes
│   │   └── index.ts        # entry point
│   └── test/               # 32 tests, node:test, no real network needed
│
├── opencode-clinepass/      # opencode plugin: declares provider pointing at adapter
│
├── codex-clinepass/         # Config snippet + setup script for Codex CLI
│
├── setup.sh                 # One-command setup for the whole toolkit
└── package.json             # npm workspaces bundling adapter + opencode plugin
```

**General principle**: every tool (opencode, Codex, 9Router, etc.) talks to
`clinepass-adapter` at `http://localhost:8787/v1` — a standard OpenAI
chat-completions endpoint. The adapter translates to the real ClinePass format
(`https://api.cline.bot/api/v1`) and translates responses back.

```
opencode / Codex / 9Router / curl
        │  (standard OpenAI chat-completions)
        ▼
clinepass-adapter (localhost:8787)
        │  (real ClinePass format: model prefix, max_completion_tokens...)
        ▼
api.cline.bot (real ClinePass)
```

## Quick start

```bash
./setup.sh
# open clinepass-adapter/.env and set CLINE_API_KEY
npm run dev      # run adapter at localhost:8787
npm test         # run tests (no API key needed)
```

## Connect to each tool

| Tool | See guide |
|---|---|
| **opencode** | [`opencode-clinepass/README.md`](./opencode-clinepass/README.md) — install plugin, `opencode auth login` |
| **Codex CLI** | [`codex-clinepass/README.md`](./codex-clinepass/README.md) — `cd codex-clinepass && ./setup.sh` |
| **9Router** | Add the adapter as a "Custom OpenAI-compatible provider" in the 9Router dashboard (base URL `http://localhost:8787/v1`), then point your tool at 9Router's shared endpoint |
| **curl / manual test** | `curl http://localhost:8787/v1/chat/completions -H "authorization: Bearer $CLINE_API_KEY" -H "content-type: application/json" -d '{"model":"glm-5.2","messages":[{"role":"user","content":"hi"}]}'` |
| **Claude Code** | See note below — no dedicated adapter, and there is a ToS gray area you should weigh yourself |

### About Claude Code

Claude Code uses the Anthropic Messages API, which is very different from the
OpenAI chat-completions API this adapter implements, so it cannot be connected
directly. 9Router can translate Claude Messages ↔ OpenAI-compatible out of the
box; if you want to go that route, use 9Router (add ClinePass to 9Router as
above, then set Claude Code's `ANTHROPIC_BASE_URL` to the 9Router endpoint).
Note: using `ANTHROPIC_BASE_URL` to route Claude Code to non-Anthropic models is
a ToS gray area with no official answer from Anthropic yet — weigh the risk
before doing it.

## Updating the model list

`clinepass-adapter/src/models.ts` is sourced from the official docs at
[docs.cline.bot/getting-started/clinepass](https://docs.cline.bot/getting-started/clinepass).
Manually keep it in sync with `opencode-clinepass/src/index.ts` when you update
the list.

The project includes a sync check script:
```bash
npm run check:model-sync
```

## Test & typecheck

```bash
npm test          # run clinepass-adapter test suite
npm run typecheck # type-check
npm run check:model-sync
```

## License

For personal use with your valid ClinePass subscription.
