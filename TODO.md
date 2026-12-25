# Smara — Production Launch Checklist

## 1. Security & Secrets
- [ ] **Rotate Google OAuth credentials** if the old values previously in `apps/api/.dev.vars.example` were live, and generate a fresh `BETTER_AUTH_SECRET` (`openssl rand -hex 32`) for production.
- [ ] Set production secrets via `wrangler secret put`:
  - `BETTER_AUTH_SECRET`
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `LLM_API_KEY`
- [ ] Add production `BETTER_AUTH_URL`, `CORS_ORIGINS`, and Google Cloud Console OAuth redirect URI (`https://<your-api-domain>/api/auth/callback/google`).

## 2. Cloudflare Infrastructure (D1, R2, Workers AI)
- [ ] Replace the placeholder `database_id` (`00000000-0000-0000-0000-000000000000`) in `apps/api/wrangler.jsonc` with your real production D1 ID.
- [ ] Apply D1 migrations (including `0001_paragraph_image_key.sql`) to remote D1:
  ```bash
  pnpm db:migrate:remote
  ```
- [ ] Create the R2 bucket for daily paragraph illustrations:
  ```bash
  npx wrangler r2 bucket create smara-images
  ```
- [ ] Confirm Workers Paid plan ($5/mo) once traffic exceeds free limits (Workers AI free tier includes 10,000 Neurons/day ≈ 170–230 images/day).

## 3. LLM & Cost Control
- [ ] Switch from **Gemini 3.8 Flash** (price doubles Jan 1, 2027 to ~₹68/user/mo) to **Sarvam 105B Conversations** (~₹1.62/user/mo) or **Claude Haiku 5.5** (~₹2.30/user/mo) — especially if pricing at ₹29/mo in India.
  - Note: Test `sarvam-105b-conversations` on 5–10 daily paragraphs & sentence gradings to confirm strict Zod JSON adherence (`matches[].surfaceForm` appearing verbatim in `body`).
- [ ] If staying on Gemini, reduce `thinkingLevel` on enrichment/grading to `"minimal"` to cut output token spend.
- [ ] Keep **Flux Schnell** (`@cf/black-forest-labs/flux-1-schnell`, 4 steps) for daily illustrations (~₹1.60–₹2.12/user/mo).

## 4. Cron Scaling
- [ ] Filter out dormant users in the hourly cron (`apps/api/src/index.ts`) — e.g. skip users whose `lastActiveDate` is older than 5 days (they still get a story on demand via `GET /api/today`).
- [ ] Once you pass ~100–200 active users in the same timezone/hour, move pre-generation off `Promise.allSettled(...)` onto a **Cloudflare Queue** to avoid simultaneous LLM/rate-limit spikes at 6:00 AM IST.

## 5. Mobile & Store Submission
- [ ] **Apple Sign-In (`SignInScreen.tsx`)**: Implement real Sign in with Apple or remove the stubbed button before App Store review.
- [ ] Enroll in the **Apple App Store Small Business Program** and **Google Play 15% tier** (drops store fee from 30% → 15%).
- [ ] Add `EXPO_PUBLIC_API_URL` pointing to the production Worker URL for release builds.
- [ ] Consider wiring `expo-notifications` with the existing `expoPushToken` column for daily morning reading reminders.
- [ ] Keep free tier lightweight (e.g., 7-day trial or free dictionary-only vault + limited weekly AI stories) if charging ₹29/mo or ₹299/yr in India.
