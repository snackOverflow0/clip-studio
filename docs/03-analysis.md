# 03 — Analysis

## Software architecture

![Software architecture](img/02-software-architecture.png)

| Layer | Contents |
|---|---|
| **Client/device** | Mobile app and web (creator, viewer, moderator), camera and microphone (live AR capture), touchscreen (tap AR objects), gestures (hand tracking, ASL), location services (AR unlock, denial path) |
| **Cloud services** | Supabase: Auth + RLS, Postgres, Realtime, Functions, Storage; AI model API; push services |
| **Output** | Video processing, live engagement, notifications, analytics, ASL recognition, moderation |
| **Security and infrastructure** | Data encryption, row-level security, continuous monitoring, CI/CD pipelines, high availability |

- **clip-studio-web** — Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Screens live in
  `app/(app)/`, shared UI in `components/`, logic (effects, face tracking, drafts, filters, moderation,
  suggestions, Supabase client) in `lib/`.
- **clip-studio-mobile** — Expo app (planned) for live-camera AR and mobile push, on the same backend.
- **Supabase** — Auth, Postgres (with row-level security), Storage (`clips`, `thumbnails`), Realtime,
  and SQL functions for analytics and counters.
- **In the browser** — MediaPipe Tasks Vision for face tracking; MediaRecorder and canvas for recording,
  effects and trimming.

## Network architecture

![Network architecture](img/03-network-architecture.png)

- Users reach the web app over HTTPS through Vercel's edge/CDN (`clip-studio-nu.vercel.app`).
- Browsers and the mobile app talk to Supabase directly over HTTPS (REST, Auth) and WSS (Realtime);
  videos stream from Supabase Storage's CDN.
- Web Push and Expo Push deliver notifications.
- For local development, `docker compose up --build` serves the web app on `localhost:3000`.

## Key decisions

| Topic | Decision | Why |
|---|---|---|
| Backend | Supabase | Auth, Postgres, Storage and Realtime in one service shared by web and mobile |
| Security | Row-level security in Postgres | Rules hold no matter which client calls |
| AR on web | MediaPipe in the browser | No server cost; fixed-position fallback when unsupported |
| Clip limit | 30 s enforced in UI **and** a database check | Can't be bypassed by a direct API call |
| Moderation history | Append-only `moderation_actions` + `appeals` | Every decision is traceable |
