# opencode-clinepass

opencode plugin to use ClinePass through `clinepass-adapter` (bundled package —
see the `clinepass-adapter/` directory). This plugin does NOT talk to
`api.cline.bot` directly; it only declares a provider in opencode's config
pointing at the local adapter that already handles ClinePass quirks.

## Requirements

1. `clinepass-adapter` must be running (default at `localhost:8787`):
   ```bash
   cd clinepass-adapter
   npm run dev
   ```

## Install the plugin

### Option 1 — local plugin (recommended for customization)

Copy this directory to:
```
~/.config/opencode/plugins/opencode-clinepass/
```
or in a project:
```
.opencode/plugins/opencode-clinepass/
```

### Option 2 — publish to npm and declare in config

If you publish this package to npm, add to `opencode.json`:
```json
{
  "plugin": ["opencode-clinepass"]
}
```

## Add your API key to opencode

The plugin only declares the base URL, NOT a hardcoded API key. Run:
```bash
opencode auth login
```
Choose **Other**, enter provider ID `clinepass`, and paste your real ClinePass
API key (from app.cline.bot > Settings > API Keys). opencode sends it as
`Authorization: Bearer ...` to the adapter, which forwards it to ClinePass —
you do not need `CLINE_API_KEY` in the adapter `.env` if you use this flow.

## Usage

In opencode, run `/models`, choose provider **ClinePass (via adapter)**, then pick
a model (`glm-5.2`, `kimi-k2.7-code`, `kimi-k2.6`, etc.).

## Change adapter endpoint

If you are not running the adapter at `localhost:8787` (e.g. deployed on your
own VPS), set this env before opening opencode:
```bash
export CLINEPASS_ADAPTER_URL="https://your-adapter-host/v1"
```

## Add models

Edit `MODELS` in `src/index.ts`; IDs must match those declared in
`clinepass-adapter/src/models.ts`.
