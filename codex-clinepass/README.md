# codex-clinepass

Connect Codex CLI to ClinePass through `clinepass-adapter` (bundled package).
Codex does not support plugins like opencode — the standard Codex approach is to
declare `[model_providers.<id>]` in `~/.codex/config.toml`.

## Requirements

`clinepass-adapter` must be running (default `localhost:8787`):
```bash
cd clinepass-adapter
npm run dev
```

## Install (automatic)

```bash
chmod +x setup.sh
./setup.sh
```

The script will:
- Back up your current `~/.codex/config.toml` (if present)
- Append a `[model_providers.clinepass]` block to the end of the file
- Be idempotent — running multiple times does not duplicate the block

## Install (manual)

Copy the contents of `config.toml.snippet` to the end of `~/.codex/config.toml`.
By default the snippet only adds the provider block (it does not override global
default model). To set global defaults, uncomment the `model` / `model_provider`
lines in the snippet.

## Usage

```bash
export CLINE_API_KEY="your_clinepass_api_key"
codex -c model_provider='"clinepass"' -c model='"glm-5.2"'
```

Or set `model` / `model_provider` as defaults in `~/.codex/config.toml` (hint
lines are commented in `config.toml.snippet`) so you do not need `-c` every time.

## Why `wire_api = "chat"`

Codex supports two API styles: `responses` (endpoint `/responses`, default) and
`chat` (endpoint `/chat/completions`, older OpenAI style). `clinepass-adapter`
only implements `/chat/completions`, so you must set `wire_api = "chat"` —
leaving the default `responses` will return 404.

## Change model

The model ID Codex uses is the `model` field sent straight to the adapter — use
the short IDs from `clinepass-adapter/src/models.ts` (e.g. `glm-5.2`,
`kimi-k2.7-code`, `kimi-k2.6`); the adapter adds the `cline-pass/` prefix when
forwarding to real ClinePass.
