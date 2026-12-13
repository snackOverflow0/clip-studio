# 02 — Requirements

## Roles

| Role | Can do |
|---|---|
| **Viewer** | Browse the feed, search hashtags, watch, like, comment, follow, save, share, report |
| **Creator** | Record or upload, apply AR effects, trim, caption, pick a thumbnail, publish, see analytics, appeal |
| **Moderator** | Review reports, remove or restore clips, decide appeals |
| **Administrator** | Behind the scenes: accounts, roles, suspensions, AR effect catalog |

Every signed-in user is a viewer and a creator; `profiles.role` adds `moderator` or `admin`.

## Functional requirements

| # | Requirement |
|---|---|
| FR-01 | Sign up, sign in and sign out (Supabase Auth); set up a profile |
| FR-02 | Record from the camera or upload MP4/WebM/MOV up to 50 MB; clips are at most **30 seconds** |
| FR-03 | Apply AR effects: live face tracking on the web (2D) and live camera AR on mobile, with a fallback when AR isn't supported |
| FR-04 | Trim, add text, stickers, filters and music; choose a cover |
| FR-05 | Caption with AI caption and hashtag suggestions; optional location tag; comments on/off |
| FR-06 | Swipeable feeds (For You, Following, Live) with autoplay, tap to pause and double-tap to like |
| FR-07 | Like, comment (with replies), save, share, follow |
| FR-08 | Search clips, people and hashtags; hashtag pages; trending hashtags |
| FR-09 | Report a clip; moderators remove or dismiss with a note; creators appeal; every step is kept in a per-clip history |
| FR-10 | Creator analytics with at least four charts (views over time, watch-through, engagement, views by hour, top clips) |
| FR-11 | Notifications: in-app (realtime), web push and mobile push |
| FR-12 | Admin: manage accounts, roles, suspensions and the AR effect catalog |
| FR-13 | Go Live with title, viewer count, chat, hearts and gifts |

## Non-functional requirements

| # | Requirement |
|---|---|
| NFR-01 | Web and mobile share one Supabase backend |
| NFR-02 | Row-level security on every table: users change only their own data; moderators/admins by role |
| NFR-03 | Light and dark themes; usable on phone and desktop widths |
| NFR-04 | Feed clips start playing in under 2 s on a normal connection (preloading) |
| NFR-05 | Runs locally with Docker and deploys to Vercel |
