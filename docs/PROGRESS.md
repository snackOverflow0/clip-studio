# Progress

Decisions and next steps for Clip Studio.

## Real watch time (Dec 26, 2026, in review)

Before this, every feed view was saved as 2 seconds and never finished, so watch-through was always 0%.
Views from shared clip links weren't saved at all.

**Decisions**
- A view is saved once, when the viewer moves on, leaves the page or hides the tab.
- Only seconds really played count. Pauses and skips don't.
- A view counts from 2 seconds, or when a shorter clip is seen in full.
- "Finished" means the end was reached and at least 85% of the clip was played, so jumping to the end doesn't count.
- One view per clip each time the feed or the clip page is opened. Repeats add seconds, up to 60.
- No database change was needed.

**Known limits**
- Views saved before this stay as 2 seconds and unfinished, so older clips' averages stay low for a while.
- If someone hides the tab and comes back, only the first part is saved.
- Creators' views of their own clips still count.

## Next steps

1. Lock the counters on clips and enforce suspensions in the database (small, needs a live database change).
2. Connect moderation and appeals to real data (large).
3. Use real AI for caption suggestions (medium, may need a paid service).
