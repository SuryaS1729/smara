# Smara

An English vocabulary retention app built as a **Turborepo** monorepo (`pnpm` workspaces):
- **`apps/web`** — React + Vite + TanStack Query + React Router + Better Auth web app (full feature parity with mobile)
- **`apps/extension`** — Manifest V3 Chrome/Edge/Brave extension with right-click **"Save to Smara"** context menu, sentence context capture, Shadow DOM toast feedback, and quick-save popup
- **`apps/mobile`** — Expo SDK 58 (React Native + TanStack Query + Better Auth Expo client)
- **`apps/api`** — Cloudflare Workers + Hono + Cloudflare D1 (Drizzle ORM) + Better Auth (Google OAuth) + Pluggable LLM provider + hourly Cron pre-generator
- **`packages/core`** — Shared TypeScript Dual-Signal FSRS-7 memory engine, 2-stage coherence word selector, mastery metrics, micro-genres, and Zod schemas

---

## Quick Start

### 1. Configure API Secrets
```bash
cp apps/api/.dev.vars.example apps/api/.dev.vars
```
Fill in:
- `BETTER_AUTH_SECRET` — any 32+ char random string (`openssl rand -hex 32`)
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — from Google Cloud Console with redirect URI `http://localhost:8787/api/auth/callback/google`
- `LLM_PROVIDER`, `LLM_MODEL`, and `LLM_API_KEY` (leave `LLM_API_KEY` empty or set `LLM_PROVIDER="mock"` to test locally with zero API spend)

### 2. Apply Local D1 Migrations
```bash
pnpm db:migrate:local
```

### 3. Run API, Web App, Extension & Mobile App
```bash
# Terminal 1 — Cloudflare Workers API (http://localhost:8787)
pnpm dev:api

# Terminal 2 — React + Vite Web App (http://localhost:5173)
cp apps/web/.env.example apps/web/.env
pnpm dev:web

# Terminal 3 (optional) — Build Browser Extension (outputs to apps/extension/dist)
pnpm build:extension

# Terminal 4 (optional) — Expo mobile app
cp apps/mobile/.env.example apps/mobile/.env
pnpm dev:mobile
```
> **Loading the Browser Extension:** Run `pnpm build:extension`, open `chrome://extensions` (or `edge://extensions` / `brave://extensions`), enable **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`. Sign in on the Smara web app (`http://localhost:5173`), then highlight any word or phrase on any website, right-click, and choose **Save to Smara** (or press `Alt+Shift+S`).
> **Testing on a physical phone:** Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` and `BETTER_AUTH_URL` in `apps/api/.dev.vars` to your machine's LAN IP (or tunnel URL) and add that callback URI to Google Cloud Console.

---

## Switching LLMs Anytime
Edit `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, and optionally `LLM_BASE_URL` in `apps/api/.dev.vars` (or Cloudflare Worker secrets in production) — zero code changes required:

| Taste / Model | `LLM_PROVIDER` | `LLM_MODEL` | `LLM_BASE_URL` (optional) |
| :--- | :--- | :--- | :--- |
| **Gemini 3.8 Flash (Default)** | `gemini` | `models/gemini-3.8-flash` | *(default)* |
| **Claude Haiku 5.5** | `anthropic` | `claude-haiku-5-5` | *(or Cloudflare AI Gateway URL)* |
| **Claude Sonnet 5.5** | `anthropic` | `claude-sonnet-5-5` | *(or Cloudflare AI Gateway URL)* |
| **GPT-6 Luna** | `openai-compatible` | `gpt-6-luna` | `https://api.openai.com/v1` |
| **GLM-5.3 Flash / OpenRouter** | `openai-compatible` | `<model-id>` | `https://openrouter.ai/api/v1` |
| **Offline Local Mock** | `mock` | `mock-local` | *(not needed)* |

---

## Useful Workspace Commands
```bash
pnpm test              # Run Vitest unit tests (FSRS, selector, mastery)
pnpm typecheck         # Typecheck core, api, and mobile via Turborepo
pnpm db:generate       # Generate Drizzle SQL migrations after editing apps/api/src/db/schema.ts
pnpm db:migrate:local  # Apply migrations to local Miniflare D1
pnpm db:migrate:remote # Apply migrations to production Cloudflare D1
```
