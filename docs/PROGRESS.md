# Progress

Decisions and next steps for Clip Studio.

## Caption ideas from what the clip shows (Dec 27, 2026)

Before this, "AI suggestions" matched typed words against five fixed lists and never looked at the video.

**Decisions**
- A small image model (TinyCLIP, MIT licence) looks at six moments of the clip in the browser. It is free, needs no key,
  and the video isn't sent anywhere. A paid AI service would write freer captions, but it adds cost and a secret key.
- The model picks from 64 subjects in `lib/subjects.json`, each with hand-written captions and hashtags.
  So the AI recognises the clip; it doesn't write new sentences.
- When it isn't sure, or can't load, the page says so and shows general ideas.
- To add subjects, edit `lib/subjects.json` and run `tools/caption-ai/build.py`.

**Known limits**
- The first use downloads about 13 MB (9 MB model, about 4 MB runtime from jsDelivr).
- It misses unusual shots and subjects that aren't on the list, and can be wrong.
- Not yet tried on a real iPhone or Android phone.

## Real moderation and appeals (Dec 27, 2026, merged in PR 5)

Before this, reports were saved but the moderation, appeal and admin pages only used sample data.

**Decisions**
- Staff pages open by role (moderator, admin) instead of an environment setting. The database checks the role too.
- One appeal per removal and the answer is final, as in `docs/01-workflow.md`. If a restored clip is removed again,
  that new removal can be appealed.
- Creators see the reason for a removal and the decision, never who reported the clip.
- Admins can't change their own role or suspend themselves, so the only admin can't get locked out.
- Migration `0014` makes the database enforce these rules. **Not on the live database yet.** The app works before and after it.
- Migration `0015` updates three functions that were older on the live database than in this repo. One of them made it
  impossible to choose a first admin. Run it together with `0014`.

**Known limits**
- A removed clip is hidden everywhere in the app, but someone who saved the direct video file link can still open it.
- With one admin, that admin also answers appeals against their own removals.
- The AR effect catalog in Admin is still a sample, so it is hidden on the live site.

## Locked counters and suspensions (Dec 26, 2026, merged in PR 4)

Before this, creators could set their own like and view totals, and suspended accounts could still comment and go live.

**Decisions**
- Only the counting triggers can change totals. New clips and comments always start at zero, dated now.
- Suspended accounts can still look around, save, report, appeal and delete their own things. They can't post,
  comment, like, follow, upload, go live, play duels or edit clips and their profile.
- Migration `0013` is on the live database (run Dec 27, 2026, Manila time).

**Known limits**
- Anyone can still send many views, because signed-out views count. That needs a rate limit.
- A suspended host drops off the LIVE page within about 30 seconds, but people already watching stay connected.

## Editor changes are saved into the posted clip (Dec 26, 2026, merged in PR 2)

Before this, Post uploaded the original file, so trims, text, stickers, filters, effects and music were lost.

**Decisions**
- The finished video is made in the browser (`lib/exportClip.ts`), so there is no video server and no extra cost.
  It takes about as long as the clip, so it starts on Export and runs while the caption is written.
- The cover picker and the video share one drawing function (`lib/compose.ts`), so they always match.
- The editor preview is now always 9:16, the shape of the finished video (720 x 1280).
- Clips with no edits are uploaded as they are.
- Music is five original loops made from notes in code (`lib/music.ts`). The old list had song names but no sound.
- Safari can't use canvas filters, so filters are applied to the pixels there (`lib/colorFilter.ts`).
- No database change was needed.

**Known limits**
- The Post page must stay open while the edits are being saved. Switching tabs pauses it.
- Clips posted before this change keep their original video.
- Not yet tried on a real iPhone or Android phone.

## Real watch time (Dec 26, 2026, merged in PR 3)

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

1. Run migrations `0014` and `0015` on the live database and choose the first admin.
2. Try the editor, posting and caption ideas on a real iPhone and Android phone.
3. Limit how often signed-out visitors can add views.
4. Finish or hide the buttons that do nothing yet: Reply, Message, Change photo and Add sound on the camera page.
