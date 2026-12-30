/** 248700 -> "248.7K", 1200000 -> "1.2M" (like the counts in the design). */
export function compact(n: number): string {
  if (n < 1000) return String(n);
  // Each unit ends where rounding would reach 1000, so 999600 is "1M" and not "1000K".
  if (n < 999_500) return `${trim(n / 1000)}K`;
  if (n < 999_500_000) return `${trim(n / 1_000_000)}M`;
  return `${trim(n / 1_000_000_000)}B`;
}

function trim(x: number) {
  return (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toString();
}

/** 9.4 -> "00:09" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Splits a caption into plain text and #hashtags / @mentions so they can be styled and linked.
 *  Hashtags stop where the database stops them (sync_clip_hashtags), so "#sunset." links to /tag/sunset.
 *  Mentions also leave out a full stop at the end, and the @ in an email address isn't one. */
export function captionParts(caption: string): { text: string; kind: "text" | "tag" | "mention" }[] {
  return caption
    .split(/(#[A-Za-z0-9_]{1,50}|@[A-Za-z0-9_.]{2,23}[A-Za-z0-9_])/g)
    .filter(Boolean)
    .map((text, i, all) => ({
      text,
      kind: text.startsWith("#") ? "tag" : /^@./.test(text) && !/[A-Za-z0-9_.]$/.test(all[i - 1] ?? "") ? "mention" : "text",
    }));
}
