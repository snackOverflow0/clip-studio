# 01 — Workflow

How a clip moves through Clip Studio, from recording to moderation.

![Swimlane](img/01-swimlane.png)

## Lanes

| Lane | Steps |
|---|---|
| **Creator** | Record or upload (up to 30 s) → add AR effect, trim, text, stickers, music → caption (with AI caption and hashtag suggestions), cover, optional location → publish → check analytics → appeal a removal |
| **System (Supabase)** | Store the video and thumbnail in Storage → mark the clip `published` and link hashtags → record views, likes, comments, shares, saves → notify the creator (in-app, web push, mobile push) |
| **Viewer** | Watch in the For You / Following / Live feeds or Discover → like, comment, save, share, follow → report a clip |
| **Moderator** | Review the report queue → remove or dismiss with a note (saved to the audit log) → decide appeals |

## Team workflow

1. Plan the work in [`implementation/PLAN.md`](../implementation/PLAN.md).
2. Build in small commits on `main` and push often.
3. Database changes go in a new file in `database/migrations/` (never edit an applied one).
4. Run the database check in [`checks/`](../checks/README.md) before pushing schema changes.
5. Post progress in the team Discord (Build I channel).
