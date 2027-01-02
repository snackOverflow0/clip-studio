# Progress

Decisions and next steps for Clip Studio.

## Daily improvements (Jan 2, 2027)

**Decisions**
- Search looks through all hashtags that have clips (`searchTags`), not only the 20 trending ones.
- A link to a clip with `?comments` opens its comments. Inbox uses it for comments and replies.
- Text and stickers can be resized in the editor, in steps of a fifth.
- Clip grids show covers and load a video only for its hover preview. The feed loads the clip on screen and the next one.
- "About" and "Terms and privacy" are gone from the sidebar until those pages exist.
- No database change was needed.

**Known limits**
- Clips posted without a cover still load a little of their video in grids.
- The number of clips beside a hashtag in search can include clips that moderators removed.

## Daily improvements (Jan 1, 2027)

**Decisions**
- Coming back to the browser tab no longer reloads every screen or resets the Edit profile form.
- Logging out clears the likes, favorites and follows on screen. Edit profile asks signed-out visitors to log in.
- A LIVE counts as ended when its host hasn't checked in for 30 seconds and no video arrives (`isOver` in `lib/live.ts`).
- Sound and volume are shared by all clips (`lib/useSound.ts`) until a reload, because browsers block sound on a fresh page.
- Every page has its own tab title. Pages that run in the browser set it in a `layout.tsx` beside them.
- No database change was needed.

**Known limits**
- A viewer whose device clock is wrong by more than 30 seconds may see "ended" for a moment while a LIVE connects slowly.

## Daily improvements (Dec 31, 2026)

**Decisions**
- Leaving the LIVE page ends the LIVE. Leaving Laser Tag closes a room nobody joined.
- Inbox has a badge with unread notifications plus unread messages (`lib/useUnread.ts`). Notifications count as read after Read all.
- The browser asks before closing the page while a clip is posting. If posting fails, the uploaded files are deleted.
- Comments, search, hashtags, Inbox and Creator Studio say when they couldn't load, like clips and profiles already did.
- The editor's + button is gone, because the editor works with one clip and the button started over.
- Facebook opens its own share window. Messenger only shows on phones, in the phone's share menu.
- No database change was needed.

**Known limits**
- Until `0018` is run on the live database, the Inbox badge counts notifications only.
- Hashtags stop at letters like ñ ("#Parañaque" becomes "#Para"), in the app and in the database. Fixing it needs a migration.

## Daily improvements (Dec 30, 2026)

**Decisions**
- "Use current" on the Post page gives a rough area of about 11 km. It used to publish a spot to about 100 meters.
- Leaving the camera page discards a recording in progress.
- Shared clip and profile links have their own title, text and picture (`generateMetadata` in their `page.tsx`).
- Windows over the page keep keyboard focus inside with `lib/useDialogFocus.ts`. Use it for new ones too.
- No database change was needed.

**Known limits**
- Clips already posted keep the location they were posted with.
- A clip without a cover image has no picture in its link preview.
- Chat apps keep a link's preview for a while, so links shared before may still look the old way.

## Daily improvements (Dec 29, 2026)

**Decisions**
- The password reset email opens a "Choose a new password" window. Before, it only logged people in.
- You can delete your own clips from Share. A clip removed by moderators can't be deleted, so its reports and appeal stay.
- Comments can be deleted by their author, the clip's creator and moderators. Replies go with the comment.
- When clips or profiles can't load, the page says so and offers Try again instead of looking empty.
- No database change was needed. `checks/deletes.sql` tests who can delete.

**Known limits**
- Supabase retries a failed request by itself first, so Try again can take several seconds to appear.

## Direct messages (Dec 27, 2026)

"Message" on profiles did nothing. It now opens a conversation. Inbox has a Messages row with the unread count.

**Decisions**
- Only the two people can read a conversation. Moderators can't.
- Anyone can write to anyone, so migration `0018_direct_messages.sql` sets limits in the database: 3 messages until the person
  replies or follows you, 20 a minute, and 20 new people a day. Suspended accounts can't send.
- You can block someone. Neither of you can then write, and they aren't told.
- Tap your own message to delete it for both people. Messages can't be edited.
- New messages arrive live. The page also checks every 20 seconds in case the connection drops.

**Known limits**
- Until `0018` is run on the live database, the page says messages aren't available yet.
- Text only: no photos, clips or group chats. A message can't be reported to moderators yet.

## Add sound on the camera page (Dec 27, 2026)

"Add sound" did nothing. It now opens the same five tracks as the editor.

**Decisions**
- Tapping a sound plays it. While recording, it plays from the start so you can move to it.
- The microphone is off when a sound is picked. Otherwise the music from the speakers would be recorded too and heard twice.
  To talk over music, record without a sound and add music in the editor.
- The sound carries over to the editor, where it can be changed or removed.
- No database change was needed.

## Profile photos (Dec 27, 2026)

"Change photo" did nothing. You can now add, change and remove your photo in Edit profile.

**Decisions**
- The photo is cropped to the middle square and shrunk to 512 px in the browser (`lib/photo.ts`), so big phone photos fit
  the 2 MB limit. This also removes hidden details such as where the photo was taken.
- Nothing is uploaded until Save. The old photo is deleted after the new one is saved.
- No database change was needed.

**Known limits**
- You can't choose which part of the photo is used.

## Replies to comments (Dec 27, 2026)

The Reply button did nothing. It now opens a reply, and replies show under the comment they answer.

**Decisions**
- Replies stay one level deep on screen. An answer to a reply shows who it answers with their @name.
- One reply shows at first, with a button for the rest.
- The person answered gets a "replied" notification. The inbox had no text for it before.
- Migration `0017_comment_replies.sql`: a reply must be on the same clip as the comment, and answering
  the clip's creator sends one notification instead of two. Replies already work without it.

**Known limits**
- The newest 100 comments and the oldest 500 replies of a clip are loaded.

## Fake views and shares are limited (Dec 27, 2026)

Anyone could record a view without an account, so a small script could give a clip thousands of them.
Migration `0016_limit_fake_views.sql` limits this in the database. The app didn't change.

**Decisions**
- Signed in: playing the same clip again within 30 minutes improves the first view instead of adding one.
- Signed out: 10 views per clip and 300 in total count per hour from one network. Shares work the same way.
  Homes, classes and phone networks share one address, so one per person isn't possible.
- Extra views are ignored without an error.
- Network addresses aren't stored, only a salted fingerprint that is deleted after about an hour.

**Known limits**
- Someone with many networks can still add views slowly.
- More than 10 signed-out people watching one clip on the same network in an hour are undercounted.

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
- Migration `0014` makes the database enforce these rules. It is on the live database (run Dec 27, 2026, Manila time).
- Migration `0015` updates three functions that were older on the live database than in this repo. One of them made it
  impossible to choose a first admin. Also live now, and the first admin is set.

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

1. Try the editor, posting and caption ideas on a real iPhone and Android phone.
2. Run migrations 0016 to 0018 on the live database, in order.
3. Let people report a message.
