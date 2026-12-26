# Progress

Decisions and next steps for Clip Studio.

## Editor changes are saved into the posted clip (Dec 26, 2026, in review)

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

## Next steps

1. Record real watch time and completed views, and count views from shared links (small).
2. Lock the counters on clips and enforce suspensions in the database (small, needs a live database change).
3. Connect moderation and appeals to real data (large).
4. Use real AI for caption suggestions (medium, may need a paid service).
