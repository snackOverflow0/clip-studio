# 01 — Workflow

How a clip moves through Clip Studio, from recording to moderation.

![Swimlane](img/01-swimlane.png)

## Merged workflow v3

Primary tech: **AR**. Roles: creator, viewer, moderator. Tags mark the nine requirements (K1–K9), the
five-item floor (F1–F5) and the added AR features (AR+).

| Lane | Steps |
|---|---|
| **Creator** | Sign in → start or open project → capture or upload (30 s cap) → compress → attach to timeline → trim, caption, thumbnail → preview → quality OK? (no: back to edit) → publish → creator analytics → reacts to a moderation decision (appeal or accept) |
| **AR object** | Create AR object (camera effect, with fallback) → AR filter on clip → gesture music → location AR unlock → ASL fingerspelling → draft → AR asset library (reuse) → screened → live → renders for viewer → interactive AR → donation filter → flagged → resolved |
| **Viewer** | Sign in → open feed → browse and watch → like, comment, tap → send donation filter → report content |
| **Backend and AI** | Authenticate session (RLS) → AI suggests AR → store media (draft) → ASL to captions → validate and process → AI safety screening (fail: back to edit) → publish and store → analytics events → realtime events → donation (test mode) → push and web alerts → moderation queue → notify creator |
| **Moderator web** | Moderator sign in → dashboard (role check) → review report → violation? → dismiss (clip stays live) or remove → re-review appeal |
| **Quality and operations** | Code push → CI runs tests (10+) → Lighthouse report → deploy → uptime check → error tracking → logs and alerts |

## Requirement coverage

| Tag | Covers |
|---|---|
| K1 | Auth and access: sign in, authenticated session, RLS, protected moderator route |
| K2 | Camera and media: capture, compress, store, play |
| K3 | Location: location AR unlock; denial falls back to the default effect |
| K4 | Realtime: likes, comments and taps appear on a second device |
| K5 | Notifications: push and web alerts; creator told of decisions |
| K6 | AI: ASL to captions, AI AR suggestions, AI safety screening, with fallbacks |
| K7 | Quality evidence: CI with 10+ tests and a Lighthouse report |
| K8 | Operations: uptime check, error tracking, logs and alerts |
| K9 | Analytics dashboard: 4+ charts (views, watch-through, engagement, AR taps) |
| F1–F5 | Capture/upload with cap and compression · trim, caption, thumbnail · feed with follows, likes, comments · report and moderation queue with appeal · creator analytics |
| MIN | One camera AR effect with a fallback; mobile capture, web 2D fallback |
| AR+ | Filters on clips, gesture music, donation filters, interactive AR, ASL to speak, location unlock |

State machine: **draft → processing → published → reported → removed or restored**.

## Rules and exceptions

- RLS on every table; each role reaches only its own protected routes.
- Capture is mobile only; web has a 2D fallback; unsupported devices get the fallback.
- Clips are capped at 30 seconds and compressed before upload.
- Gesture music needs hand tracking; unsupported devices get a tap pad.
- If location is denied, the default effect is used and nothing breaks.
- ASL output needs a confidence check; low confidence falls back to typed captions.
- A failed quality check or AI screening returns the clip to draft with a reason.
- Likes, comments and taps appear live on a second device.
- Donations are test mode only; each is logged and can be reported.
- A report links the clip and its AR object and sets the state to reported.
- A moderation decision needs a recorded reason. One appeal only; if upheld, the clip is restored.

## Team workflow

1. Plan the work in [`implementation/PLAN.md`](../implementation/PLAN.md).
2. Build in small commits on `main` and push often.
3. Database changes go in a new file in `database/migrations/` (never edit an applied one).
4. Run the database check in [`checks/`](../checks/README.md) before pushing schema changes.
5. Post progress in the team Discord (Build I channel).
