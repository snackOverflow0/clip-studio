# Clip Studio

**Create. Edit. Share. Go Live.** A short-video app where people record, publish, watch and engage
with clips of up to 30 seconds.

Live: **https://clip-studio-nu.vercel.app**

> The app currently runs on sample data. The Supabase database schema is ready in
> `database/migrations/` and will be connected in a later phase.

## Features

| Area | What's there |
|---|---|
| **Feed** | Swipeable For You / Following / Live feeds, autoplay, tap to pause, double-tap to like, comments, save, share, report. On computers each clip plays on a stage that glows with the clip's own colours, with a player bar (seek, speed, volume, full screen) and comments docked beside it |
| **Explore** | Category chips (Trending, Dance, Food, Travel, Gaming, Tech), a wide grid with hover previews, search for clips, people and hashtags, hashtag pages |
| **Profiles** | Photo, stats and bio; Videos, Favorites and Liked tabs; Latest / Popular / Oldest sort; copy profile link; add, change or remove your photo |
| **Create** | Camera recording up to 30 s with a progress ring, 3 s timer, camera flip, upload (MP4/WebM/MOV up to 50 MB) |
| **AR effects** | Live face tracking (MediaPipe FaceDetector, in the browser) for face filters, plus color grades and overlays; falls back to a fixed position on devices that can't run it |
| **Edit Video** | Trim (filmstrip with handles, 30 s max), text, stickers, effects, filters, music, undo/redo. Edits are saved into the video in the browser before it uploads |
| **Publish** | Cover picker, caption and hashtag ideas from an AI that looks at the clip in the browser, optional location tag, comments on/off |
| **Laser Tag duels** | Real-life laser tag with the camera: body tracking (MediaPipe pose) outlines people, a shot hits when the crosshair is on someone. Make a room, share the 6-letter code, play a 30 s – 2 min round live over Supabase Realtime; the result is saved. `/duel?demo` plays between two tabs without an account |
| **Live** | Go live with a title, viewer count, streaming chat, floating hearts, gifts and an end summary |
| **Inbox** | Likes, comments, replies, follows and moderation updates, with filters |
| **Messages** | Private one-to-one messages with live updates, "Seen", blocking and spam limits |
| **Creator Studio** | Analytics with five charts: views over time, watch-through by clip, engagement breakdown, views by hour, top clips |
| **Moderation** *(moderators and admins)* | Report queue, remove/dismiss with notes, creator appeals, and a full per-clip history of reports, decisions and appeals |
| **Admin** *(admins)* | Accounts, roles and suspensions. The AR effect catalog is still a sample, shown only without Supabase |
| **Themes** | Light and dark, following the device or your choice |

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage,
Realtime) · MediaPipe Tasks Vision · Docker · Vercel

## Run it

```bash
cd clip-studio-web
npm install
npm run dev          # http://localhost:3000
```

Or with Docker, from the repo root: `docker compose up --build`.

New machine? `tools/setup.sh` (macOS/Linux) or `tools/setup.ps1` (Windows) checks the dev tools
and creates `clip-studio-web/.env.local`.

**Supabase.** The project's URL and publishable key are in `clip-studio-web/.env.production`
(both are public by design; the data is protected by row-level security). Put the same two lines in
`.env.local` for `npm run dev`. Never commit a `service_role` key.

**Staff tools.** `/moderation` opens for moderators and admins, and `/admin` for admins. Links to
them show on your own profile. The database checks the role again on every read and decision.
To make the first admin, run `update public.profiles set role = 'admin' where username = 'your-username';`
in the Supabase SQL Editor.

### Keyboard shortcuts (feed)

| Key | Action |
|---|---|
| Up / Down | Previous / next clip |
| Space or K | Play / pause |
| L | Like |
| C | Open / close comments |
| M | Sound on / off |
| J / ; | Back / forward 5 seconds |

## Project layout

```
checks/               end-to-end database test (runs every migration + a full scenario)
database/migrations/  Supabase schema: tables, security rules, storage, analytics functions
docs/
  img/                swimlane, software architecture, network architecture diagrams
  team/               team members and roles
  01-workflow.md      how a clip moves through the app; team workflow
  02-requirements.md  roles, functional and non-functional requirements
  03-analysis.md      software and network architecture, key decisions
  04-database.md      entity relationships and every table
implementation/       build plan and progress (PLAN.md)
clip-studio-mobile/   Expo app (planned)
clip-studio-web/      Next.js web app
  app/(app)/          screens: feed, discover, create, live, inbox, messages, profile, studio, moderation, admin
  components/         shared UI
  lib/                sample data, effects + face tracking, drafts, filters, moderation logic
  public/samples/     bundled sample clips
tools/                helper scripts (db-check.sh)
docker-compose.yml    runs clip-studio-web in Docker
```

## Design

Coral Red `#FF5B64`, Soft Coral `#FF8B91`, Charcoal Black `#17191F`, Dark Gray `#292D35`,
Light Gray `#C7CBD1`, White `#FFFFFF`.

Brand coral is 3:1 on white, so it's for icons and shapes. Coral **text** uses `--coral-ink`
(`#D6283A` on light, `#FF7A81` on dark) and white-on-coral buttons use `--coral-fill` (`#D6283A`),
both at least 4.5:1 (WCAG AA).
