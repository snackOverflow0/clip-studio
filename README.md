# Clip Studio

**Create. Edit. Share. Go Live.** A short-video app where people record, publish, watch and engage
with clips of up to 30 seconds.

Live: **https://clip-studio-nu.vercel.app**

> The app currently runs on sample data. The Supabase database schema is ready in
> `supabase/migrations/` and will be connected in a later phase.

## Features

| Area | What's there |
|---|---|
| **Feed** | Swipeable For You / Following / Live feeds, autoplay, tap to pause, double-tap to like, comments, save, share, report |
| **Discover** | Search clips, people and hashtags; trending hashtags; hashtag pages |
| **Create** | Camera recording up to 30 s with a progress ring, 3 s timer, camera flip, upload (MP4/WebM/MOV up to 50 MB) |
| **AR effects** | Live face tracking (MediaPipe FaceDetector, in the browser) for face filters, plus color grades and overlays; falls back to a fixed position on devices that can't run it |
| **Edit Video** | Trim (filmstrip with handles, 30 s max), text, stickers, effects, filters, music, undo/redo |
| **Publish** | Cover picker, caption with AI caption and hashtag suggestions, optional location tag, comments on/off |
| **Live** | Go live with a title, viewer count, streaming chat, floating hearts, gifts and an end summary |
| **Inbox** | Likes, comments, mentions, follows and moderation updates, with filters |
| **Creator Studio** | Analytics with five charts: views over time, watch-through by clip, engagement breakdown, views by hour, top clips |
| **Moderation** | Report queue, remove/dismiss with notes, creator appeals, and a full per-clip history of reports, decisions and appeals |
| **Admin** | Accounts and roles, suspensions, and the AR effect catalog (web/mobile support, fallbacks) |
| **Themes** | Light and dark, following the device or your choice |

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage,
Realtime) · MediaPipe Tasks Vision · Docker · Vercel

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

Or with Docker: `docker compose up --build`.

## Project layout

```
app/(app)/            screens: feed, discover, create (record → edit → publish), live, inbox,
                      profile, studio (analytics), moderation, admin, clip/tag/user pages
components/           shared UI: ClipCard, sheets, charts, editor timeline, icons
lib/                  sample data, effects + face tracking, draft state, filters, moderation logic
public/samples/       bundled 10-second sample clips
supabase/migrations/  database schema (tables, security rules, storage, analytics functions)
supabase/tests/       end-to-end database test you can run on plain Postgres
docs/PLAN.md          build plan and progress
```

## Design

Coral Red `#FF5B64`, Soft Coral `#FF8B91`, Charcoal Black `#17191F`, Dark Gray `#292D35`,
Light Gray `#C7CBD1`, White `#FFFFFF`.
