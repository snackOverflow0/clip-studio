# Clip Studio — Build Plan

Clip Studio is a short-video app where people record, publish, watch and engage with clips of up to
**30 seconds**. It runs as a **web app** (Next.js, this repo) and a **mobile app** (Expo, `mobile/`),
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

## Phases (each step is its own commit)

### Phase 0 — Foundation
- [x] Build plan (this file)
- [x] Database schema: tables, row-level security, storage buckets, triggers, seed AR effects
- [ ] Design system and app shell (from the design inspiration)
- [ ] Auth: sign up, sign in, sign out, profile setup

### Phase 1 — Watching
- [ ] Vertical, swipeable feed with autoplay and preloading
- [ ] Clip player: tap to pause, mute, progress, double-tap like
- [ ] View tracking (watched seconds, completion) for analytics
- [ ] Hashtag pages and search (clips, hashtags, people)
- [ ] Profile pages: clips grid, followers, following

### Phase 2 — Engaging
- [ ] Likes, saves and a saved-clips page
- [ ] Comments with replies
- [ ] Follow and a Following feed
- [ ] Share (native share sheet, copy link) with share counts
- [ ] Report a clip

### Phase 3 — Creating
- [ ] Record from the camera in the browser (up to 30 s) or upload a file
- [ ] 2D AR effects on the web camera (face filters and overlays) with a no-AR fallback
- [ ] Trim, caption and choose a thumbnail
- [ ] Optional location tag
- [ ] AI caption and hashtag suggestions
- [ ] Publish to Storage and the feed

### Phase 4 — Creator analytics
- [ ] Dashboard with at least four charts: views over time, watch-through rate, engagement
      breakdown, top clips, and when the audience watches

### Phase 5 — Moderation
- [ ] Moderator queue with report details
- [ ] Remove, restore and dismiss, each saved to an audit log
- [ ] Creator appeals and appeal decisions
- [ ] Full history per clip (reports → decisions → appeals)

### Phase 6 — Administration
- [ ] Accounts and roles
- [ ] AR effect catalog (add, edit, enable, disable)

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
2. Run the files in `supabase/migrations/` in order.
3. That creates every table, the security rules, the `clips` and `thumbnails` storage buckets and the
   starter AR effects.
4. To make yourself an admin, run:
   `update public.profiles set role = 'admin' where username = 'your-username';`
