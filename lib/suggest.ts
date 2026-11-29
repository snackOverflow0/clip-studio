// Caption and hashtag suggestions.
// Runs locally for now (keyword + context based). When the backend is connected this is where the
// call to the AI suggestion endpoint goes; the UI already treats it as async.

import { trendingTags } from "./mock";

interface Context { caption: string; sound: string | null; location: string | null; effect: string; filter: string }

const THEMES: { words: RegExp; captions: string[]; tags: string[] }[] = [
  { words: /sunset|beach|surf|sea|wave|la union|ocean/i, captions: ["Chasing sunsets 🌅", "Salt water, warm hearts 🌊", "Golden hour hits different"], tags: ["sunset", "beachvibes", "LaUnion", "travelph"] },
  { words: /food|eat|street|ramen|coffee|cafe|binondo/i, captions: ["Taste test: 10/10 🍜", "Found the best spot in town", "Come eat with me!"], tags: ["foodtrip", "foodie", "streetfood", "eatlocal"] },
  { words: /dance|move|challenge|music|song/i, captions: ["Try this challenge 💃", "Couldn't stop dancing to this", "Learn it in 10 seconds"], tags: ["dance", "challenge", "dancechallenge", "fyp"] },
  { words: /code|coding|dev|build|app|next/i, captions: ["Building in public, day 1 👨‍💻", "Ship it! 🚀", "From idea to app"], tags: ["coding", "buildinpublic", "devlife", "webdev"] },
  { words: /game|gaming|clutch|rank/i, captions: ["That clutch though 🔥", "Ranked grind continues", "GG only"], tags: ["gaming", "clutch", "gamer", "fyp"] },
];

const GENERIC = { captions: ["Create. Edit. Share. ✨", "Little moments, big vibes", "POV: you found your new favorite clip"], tags: ["fyp", "ClipStudio", "GoodVibes", "foryou"] };

export async function suggestCaption(ctx: Context): Promise<{ captions: string[]; hashtags: string[] }> {
  await new Promise((r) => setTimeout(r, 650)); // feels like a request; replaced by the real call later
  const haystack = [ctx.caption, ctx.sound, ctx.location, ctx.effect, ctx.filter].filter(Boolean).join(" ");
  const theme = THEMES.find((t) => t.words.test(haystack));
  const pick = theme ?? GENERIC;
  const used = new Set((ctx.caption.match(/#(\w+)/g) ?? []).map((t) => t.slice(1).toLowerCase()));
  const extra = [ctx.effect !== "none" ? ctx.effect.replace(/-/g, "") : null, ctx.location ? ctx.location.split(",")[0].replace(/\s+/g, "") : null];
  const hashtags = [...pick.tags, ...extra, ...trendingTags.slice(0, 3).map((t) => t.tag)]
    .filter((t): t is string => !!t)
    .filter((t, i, a) => a.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i && !used.has(t.toLowerCase()))
    .slice(0, 8);
  return { captions: pick.captions, hashtags };
}
