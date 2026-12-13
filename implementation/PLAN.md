# Clip Studio — Build Plan

Clip Studio is a short-video app where people record, publish, watch and engage with clips of up to
**30 seconds**. It runs as a **web app** (Next.js, `clip-studio-web/`) and a **mobile app** (Expo, `clip-studio-mobile/`),
both on the same **Supabase** backend (Postgres, Auth, Storage, Realtime).

## Roles

| Role | What they do |
|---|---|
| **Viewer** | Browse the feed, search hashtags, watch, like, comment, follow, save, share, report |
| **Creator** | Record or upload, apply AR effects, trim, caption, pick a thumbnail, publish, see analytics |
| **Moderator** | Review reports, remove or restore clips, decide appeals |
| **Administrator** | Behind the scenes: accounts, roles, AR effect catalog (not a user-facing role) |

Every signed-in user is a viewer and a creator. `profiles.role` adds `moderator` or `admin`.

## What makes it stand out

1. **AR effects** on the live mobile camera, with a fallback for devices that can't run AR, and a 2D
   version on the web (face tracking in the browser).
2. **Built-in moderation** with a traceable record of every report, decision and appeal.
3. **Creator analytics** with at least four charts built from the app's own data.
4. **Smart extras:** optional location tags, AI caption and hashtag suggestions, and in-app, push and
   web notifications.

## Status

The web app's screens are built and deployed (https://clip-studio-nu.vercel.app) using **sample data**.
Items marked done work in the UI today; anything that saves data (auth, uploads, likes, reports,
moderation, analytics) switches to Supabase when the database is connected. Also built beyond the plan:
the **Go Live** screen and the **Edit Video** tools from the design (text, stickers, effects, filters,
music, undo/redo).

Still to do: connect Supabase (auth, storage, queries), view tracking, comments with replies and the
Following feed on real data, notifications (realtime, web push), and the Expo mobile app.

## Phases (each step is its own commit)

### Phase 0 — Foundation
- [x] Build plan (this file)
- [x] Database schema: tables, row-level security, storage buckets, triggers, seed AR effects
- [x] Design system and app shell (from the design inspiration)
- [ ] Auth: sign up, sign in, sign out, profile setup

### Phase 1 — Watching
- [x] Vertical, swipeable feed with autoplay and preloading
- [x] Clip player: tap to pause, mute, progress, double-tap like
- [ ] View tracking (watched seconds, completion) for analytics
- [x] Hashtag pages and search (clips, hashtags, people)
- [x] Profile pages: clips grid, followers, following

### Phase 2 — Engaging
- [x] Likes, saves and a saved-clips page
- [ ] Comments with replies
- [ ] Follow and a Following feed
- [x] Share (native share sheet, copy link) with share counts
- [x] Report a clip

### Phase 3 — Creating
- [x] Record from the camera in the browser (up to 30 s) or upload a file
- [x] 2D AR effects on the web camera (face filters and overlays) with a no-AR fallback
- [x] Trim, caption and choose a thumbnail
- [x] Optional location tag
- [x] AI caption and hashtag suggestions
- [ ] Publish to Storage and the feed

### Phase 4 — Creator analytics
- [x] Dashboard with at least four charts: views over time, watch-through rate, engagement
      breakdown, top clips, and when the audience watches

### Phase 5 — Moderation
- [x] Moderator queue with report details
- [x] Remove, restore and dismiss, each saved to an audit log
- [x] Creator appeals and appeal decisions
- [x] Full history per clip (reports → decisions → appeals)

### Phase 6 — Administration
- [x] Accounts and roles
- [x] AR effect catalog (add, edit, enable, disable)

### Phase 7 — Notifications
- [ ] In-app notifications in real time
- [ ] Web push notifications
- [ ] Mobile push notifications

### Phase 8 — Mobile app (Expo)
- [ ] Expo app sharing the Supabase backend
- [ ] Feed, player, engagement, profile
- [ ] Live camera AR effects, with a fallback for devices without AR support
- [ ] Push notifications

### Phase 9 — Polish
- [ ] Loading and empty states, accessibility pass, performance, tests, deploy notes

## Setting up the database

1. Open the Supabase project → **SQL Editor**.
2. Run the files in `database/migrations/` in order.
3. That creates every table, the security rules, the `clips` and `thumbnails` storage buckets and the
   starter AR effects.
4. To make yourself an admin, run:
   `update public.profiles set role = 'admin' where username = 'your-username';`
