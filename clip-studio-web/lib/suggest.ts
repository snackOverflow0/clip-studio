// Caption and hashtag suggestions. An image model in the browser recognises what the clip shows
// (lib/recognise.ts); words already typed and the location add to that.

import { recognise, type Subject } from "./recognise";
import subjects from "./subjects.json";

export interface Suggestions {
  captions: string[];
  hashtags: string[];
  note: string;   // what the ideas are based on, shown above them
  round: number;  // goes up with each Refresh
}

const GENERAL = {
  captions: ["Little moments, big vibes ✨", "Had to share this one", "Wait for it...", "POV: you were there", "Saving this one for later", "No context needed"],
  tags: ["fyp", "ClipStudio"],
};

/** Subjects named in the caption or place, such as "surf" or "#coffee". */
function mentioned(text: string): Subject[] {
  const words = new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  return subjects.filter((s) => s.name && (words.has(s.name) || s.tags.some((t) => words.has(t))));
}

export async function suggestCaption({ caption, location, frames, round }: {
  caption: string; location: string | null; frames: Float32Array[]; round: number;
}): Promise<Suggestions> {
  let seen: Subject[] = [];
  let note = "The AI isn't sure what this clip shows, so these are general ideas.";
  try {
    seen = await recognise(frames);
    if (seen.length) note = `Looks like: ${seen.map((s) => s.name).join(", ")}`;
  } catch {
    note = "The AI couldn't load, so these are general ideas. Check your connection and try again.";
  }
  const typed = mentioned(`${caption} ${location ?? ""}`).slice(0, 2);
  if (!seen.length && typed.length) note = `Based on what you wrote: ${typed.map((s) => s.name).join(", ")}`;
  const about = [...new Set([...seen, ...typed])];

  // Three at a time, moving on with each Refresh. Few specific ideas are topped up with general ones.
  const pool = about.flatMap((s) => s.captions);
  if (pool.length < 6) pool.push(...GENERAL.captions.slice(0, 6 - pool.length));
  const captions = [0, 1, 2].map((i) => pool[(round * 3 + i) % pool.length]);

  const used = new Set((caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((t) => t.slice(1).toLowerCase()));
  // A place name makes a tag, map coordinates don't.
  const place = location?.split(",")[0].replace(/[^\p{L}\p{N}]+/gu, "") ?? "";
  const tags = [...about.flatMap((s) => s.tags), ...(/\p{L}/u.test(place) ? [place] : []), ...GENERAL.tags];
  const hashtags = tags
    .filter((t, i) => tags.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i && !used.has(t.toLowerCase()))
    .slice(0, 8);
  return { captions, hashtags, note, round };
}
