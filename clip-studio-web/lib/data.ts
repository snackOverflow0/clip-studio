// Reads and writes Clip Studio data in Supabase, shaped like the types in lib/mock.ts.
// When Supabase is configured every screen uses only this real data. Without it (local
// development with no .env.local) functions return null or nothing and screens use the samples.

import type { Session } from "@supabase/supabase-js";
import { insertWhileLeaving, supabase } from "./supabase";
import type { Watched } from "./watch";
import type { Clip, Comment, Creator } from "./mock";

export interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  role?: string;
}

interface ClipRow {
  id: string;
  creator_id: string;
  video_path: string;
  thumbnail_path: string | null;
  caption: string;
  sound_name: string | null;
  duration_seconds: number | string;
  location_name: string | null;
  allow_comments: boolean;
  view_count: number;
  like_count: number;
  comment_count: number;
  share_count: number;
  save_count: number;
  created_at: string;
  status: "published" | "removed";
  effect: { name: string } | null;
  creator: ProfileRow | null;
}

interface CommentRow {
  like_count?: number;
  id: string;
  clip_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  user: ProfileRow | null;
}

const CLIP_SELECT =
  "id, creator_id, video_path, thumbnail_path, caption, sound_name, duration_seconds, location_name, allow_comments, " +
  "view_count, like_count, comment_count, share_count, save_count, created_at, status, " +
  "effect:ar_effects(name), creator:profiles!clips_creator_id_fkey(id, username, display_name, bio, avatar_url)";

/** Stable avatar / poster hue from an id. */
export function hueFrom(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

export function ago(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "now";
  const steps: [number, string][] = [[31536000, "y"], [604800, "w"], [86400, "d"], [3600, "h"], [60, "m"]];
  for (const [n, u] of steps) if (s >= n) return `${Math.floor(s / n)}${u}`;
  return "now";
}

export function creatorFromProfile(p: ProfileRow, stats?: { followers: number; following: number; likes: number }): Creator {
  return {
    id: p.id,
    username: p.username,
    displayName: p.display_name || p.username,
    bio: p.bio ?? "",
    followers: stats?.followers ?? 0,
    following: stats?.following ?? 0,
    likes: stats?.likes ?? 0,
    hue: hueFrom(p.id),
    avatarUrl: p.avatar_url,
  };
}

function publicUrl(bucket: string, path: string | null): string | null {
  if (!supabase || !path) return null;
  // Clips that ship with the site (public/samples) store their own path or a full URL.
  if (path.startsWith("/") || path.startsWith("http")) return path;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

function clipFromRow(r: ClipRow): Clip {
  const creator = r.creator ? creatorFromProfile(r.creator) : undefined;
  return {
    id: r.id,
    creatorId: r.creator_id,
    creator,
    videoUrl: publicUrl("clips", r.video_path) ?? "",
    posterUrl: publicUrl("thumbnails", r.thumbnail_path),
    caption: r.caption,
    sound: r.sound_name || `original sound - ${creator?.username ?? "creator"}`,
    durationSeconds: Math.round(Number(r.duration_seconds)),
    likes: r.like_count,
    comments: r.comment_count,
    saves: r.save_count,
    shares: r.share_count,
    views: r.view_count,
    location: r.location_name ?? undefined,
    effect: r.effect?.name ?? undefined,
    allowComments: r.allow_comments,
    createdAt: r.created_at,
    hue: hueFrom(r.id),
    removed: r.status === "removed",
  };
}

/** What to tell someone when the database refuses to save something. */
export async function refusal(error: { message: string }, userId: string, otherwise = error.message): Promise<Error> {
  if (!supabase || !error.message.includes("row-level")) return new Error(error.message);
  const { data } = await supabase.from("profiles").select("is_suspended").eq("id", userId).maybeSingle();
  return new Error(data?.is_suspended ? SUSPENDED : otherwise);
}
const SUSPENDED = "Your account is suspended, so you can't do this.";

// ------------------------------------------------------------------ feeds and clips

/** For You: newest published clips. Following: clips from people `userId` follows. */
export async function fetchFeed(kind: "foryou" | "following", userId?: string | null): Promise<Clip[] | null> {
  if (!supabase) return null;
  let q = supabase.from("clips").select(CLIP_SELECT).eq("status", "published").order("created_at", { ascending: false }).limit(30);
  if (kind === "following") {
    if (!userId) return [];
    const { data: f, error: failed } = await supabase.from("follows").select("following_id").eq("follower_id", userId);
    if (failed) throw new Error(failed.message);
    const ids = (f ?? []).map((x) => x.following_id as string);
    if (ids.length === 0) return [];
    q = q.in("creator_id", ids);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ClipRow[]).map(clipFromRow);
}

export async function fetchClip(id: string): Promise<Clip | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("clips").select(CLIP_SELECT).eq("id", id).maybeSingle();
  if (error && error.code !== "22P02") throw new Error(error.message); // 22P02: a mistyped address, so no such clip
  return data ? clipFromRow(data as unknown as ClipRow) : null;
}

/** Clips by id, for screens that also need removed ones (the database decides who may see those). */
export async function fetchClipsById(ids: string[]): Promise<Map<string, Clip>> {
  if (!supabase || ids.length === 0) return new Map();
  const found = new Map<string, Clip>();
  for (let i = 0; i < ids.length; i += 100) { // ids go in the URL, so long lists are split
    const { data, error } = await supabase.from("clips").select(CLIP_SELECT).in("id", ids.slice(i, i + 100));
    if (error) throw new Error(error.message);
    ((data ?? []) as unknown as ClipRow[]).forEach((r) => found.set(r.id, clipFromRow(r)));
  }
  return found;
}

export async function fetchClipsByCreator(creatorId: string): Promise<Clip[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("clips").select(CLIP_SELECT).eq("creator_id", creatorId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ClipRow[]).map(clipFromRow);
}

/** Clips the user saved or liked, newest first. */
export async function fetchCollection(userId: string, table: "saves" | "likes"): Promise<Clip[]> {
  if (!supabase) return [];
  const { data: rows, error: failed } = await supabase.from(table).select("clip_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(60);
  if (failed) throw new Error(failed.message);
  const ids = (rows ?? []).map((r) => r.clip_id as string);
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("clips").select(CLIP_SELECT).in("id", ids).eq("status", "published");
  if (error) throw new Error(error.message);
  const byId = new Map(((data ?? []) as unknown as ClipRow[]).map((r) => [r.id, clipFromRow(r)]));
  return ids.map((id) => byId.get(id)).filter((c): c is Clip => !!c);
}

// ------------------------------------------------------------------ profiles

export async function fetchProfile(by: { username?: string; id?: string }): Promise<Creator | null> {
  if (!supabase) return null;
  let q = supabase.from("profiles").select("id, username, display_name, bio, avatar_url");
  q = by.id ? q.eq("id", by.id) : q.eq("username", (by.username ?? "").toLowerCase());
  const { data, error } = await q.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const p = data as ProfileRow;
  const { data: s } = await supabase.from("profile_stats").select("followers, following, likes").eq("id", p.id).maybeSingle();
  return creatorFromProfile(p, (s as { followers: number; following: number; likes: number } | null) ?? undefined);
}

export async function updateProfile(userId: string, patch: { username?: string; display_name?: string; bio?: string; avatar_url?: string | null }) {
  if (!supabase) return;
  const { data, error } = await supabase.from("profiles").update(patch).eq("id", userId).select("id");
  if (error) {
    if (error.message.includes("duplicate")) throw new Error("That username is taken.");
    if (error.message.includes("username")) throw new Error("Usernames are 3–24 letters, numbers, _ or .");
    throw new Error(error.message);
  }
  // The database skips edits from suspended accounts without an error.
  if (data.length === 0) throw new Error(SUSPENDED);
}

/** Uploads a profile photo and returns its address. Each photo gets a new name, so no one sees an old copy. */
export async function uploadAvatar(userId: string, photo: Blob): Promise<string> {
  if (!supabase) throw new Error("Supabase is not connected yet.");
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("avatars").upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw await refusal(error, userId, `The photo couldn't be uploaded: ${error.message}`);
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

/** Deletes a photo this user uploaded. Photos from elsewhere, such as Google, are left alone. */
export async function deleteAvatar(userId: string, url: string | null | undefined) {
  if (!supabase || !url) return;
  const folder = supabase.storage.from("avatars").getPublicUrl(`${userId}/`).data.publicUrl;
  if (url.startsWith(folder)) await supabase.storage.from("avatars").remove([`${userId}/${url.slice(folder.length)}`]);
}

/** Accounts the user follows, most recently followed first. */
export async function fetchFollowingProfiles(userId: string, limit = 8): Promise<Creator[]> {
  if (!supabase) return [];
  const { data } = await supabase.from("follows")
    .select("created_at, profile:profiles!follows_following_id_fkey(id, username, display_name, bio, avatar_url)")
    .eq("follower_id", userId).order("created_at", { ascending: false }).limit(limit);
  return ((data ?? []) as unknown as { profile: ProfileRow | null }[]).flatMap((r) => (r.profile ? [creatorFromProfile(r.profile)] : []));
}

export async function suggestedCreators(excludeId?: string | null, limit = 8): Promise<Creator[]> {
  if (!supabase) return [];
  let q = supabase.from("profiles").select("id, username, display_name, bio, avatar_url").order("created_at", { ascending: false }).limit(limit);
  if (excludeId) q = q.neq("id", excludeId);
  const { data } = await q;
  return ((data ?? []) as ProfileRow[]).map((p) => creatorFromProfile(p));
}

// ------------------------------------------------------------------ engagement

export interface Engagement { liked: Set<string>; saved: Set<string>; following: Set<string> }

export async function fetchEngagement(userId: string, clipIds: string[]): Promise<Engagement> {
  const empty = { liked: new Set<string>(), saved: new Set<string>(), following: new Set<string>() };
  if (!supabase || clipIds.length === 0) return empty;
  const [l, s, f] = await Promise.all([
    supabase.from("likes").select("clip_id").eq("user_id", userId).in("clip_id", clipIds),
    supabase.from("saves").select("clip_id").eq("user_id", userId).in("clip_id", clipIds),
    supabase.from("follows").select("following_id").eq("follower_id", userId),
  ]);
  return {
    liked: new Set((l.data ?? []).map((x) => x.clip_id as string)),
    saved: new Set((s.data ?? []).map((x) => x.clip_id as string)),
    following: new Set((f.data ?? []).map((x) => x.following_id as string)),
  };
}

async function toggleRow(table: "likes" | "saves", userId: string, clipId: string, on: boolean) {
  if (!supabase) return;
  const { error } = on
    ? await supabase.from(table).insert({ user_id: userId, clip_id: clipId })
    : await supabase.from(table).delete().eq("user_id", userId).eq("clip_id", clipId);
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
}

export const setLiked = (userId: string, clipId: string, on: boolean) => toggleRow("likes", userId, clipId, on);
export const setSaved = (userId: string, clipId: string, on: boolean) => toggleRow("saves", userId, clipId, on);

export async function setFollowing(userId: string, targetId: string, on: boolean) {
  if (!supabase || userId === targetId) return;
  const { error } = on
    ? await supabase.from("follows").insert({ follower_id: userId, following_id: targetId })
    : await supabase.from("follows").delete().eq("follower_id", userId).eq("following_id", targetId);
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
}

/** Saves one view when someone is done with a clip: seconds watched and whether they saw the end. */
export async function recordView(clipId: string, session: Session | null, { seconds, completed }: Watched) {
  await insertWhileLeaving("views", {
    clip_id: clipId, viewer_id: session?.user.id ?? null, watched_seconds: Math.min(60, Math.round(seconds * 100) / 100), completed, platform: "web",
  }, session?.access_token ?? null);
}

export async function recordShare(clipId: string, userId: string | null, channel: "link" | "native" | "other") {
  if (!supabase) return;
  await supabase.from("shares").insert({ clip_id: clipId, user_id: userId, channel });
}

// ------------------------------------------------------------------ comments

const COMMENT_SELECT = "id, clip_id, user_id, parent_id, body, created_at, like_count, user:profiles!comments_user_id_fkey(id, username, display_name, bio, avatar_url)";
const toComment = (r: CommentRow): Comment => ({
  id: r.id, clipId: r.clip_id, userId: r.user_id, parentId: r.parent_id, body: r.body, likes: r.like_count ?? 0, ago: ago(r.created_at),
  user: r.user ? creatorFromProfile(r.user) : undefined,
});

/** A clip's newest comments first, then the replies, oldest first. */
export async function fetchComments(clipId: string): Promise<Comment[] | null> {
  if (!supabase) return null;
  const comments = () => supabase!.from("comments").select(COMMENT_SELECT).eq("clip_id", clipId);
  const [top, replies] = await Promise.all([
    comments().is("parent_id", null).order("created_at", { ascending: false }).limit(100),
    comments().not("parent_id", "is", null).order("created_at", { ascending: true }).limit(500),
  ]);
  const error = top.error ?? replies.error;
  if (error) throw new Error(error.message);
  return ([...(top.data ?? []), ...(replies.data ?? [])] as unknown as CommentRow[]).map(toComment);
}

/** Which of these comments the user has liked. */
export async function fetchCommentLikes(userId: string, commentIds: string[]): Promise<Set<string>> {
  if (!supabase || commentIds.length === 0) return new Set();
  const { data } = await supabase.from("comment_likes").select("comment_id").eq("user_id", userId).in("comment_id", commentIds);
  return new Set((data ?? []).map((r) => r.comment_id as string));
}

export async function setCommentLiked(userId: string, commentId: string, on: boolean) {
  if (!supabase) return;
  const { error } = on
    ? await supabase.from("comment_likes").insert({ user_id: userId, comment_id: commentId })
    : await supabase.from("comment_likes").delete().eq("user_id", userId).eq("comment_id", commentId);
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
}

/** Posts a comment, or a reply when `parentId` is set. Returns its id. */
export async function addComment(clipId: string, userId: string, body: string, parentId: string | null = null): Promise<string> {
  const id = crypto.randomUUID();
  if (!supabase) return id;
  const { error } = await supabase.from("comments").insert({ id, clip_id: clipId, user_id: userId, body, parent_id: parentId });
  if (error?.code === "23503") throw new Error("That comment was deleted, so you can't reply to it.");
  if (error) throw await refusal(error, userId, "Comments are turned off for this clip.");
  return id;
}

/** Deletes a comment and its replies. The database allows its author, the clip's creator and moderators. */
export async function deleteComment(commentId: string) {
  if (!supabase) return;
  const { data, error } = await supabase.from("comments").delete().eq("id", commentId).select("id");
  if (error || data.length === 0) throw new Error("Couldn't delete the comment. Try again.");
}

// ------------------------------------------------------------------ uploads

/** Uploads the video (and cover image) to Storage, then creates the clip row. Returns the clip id. */
export async function publishClip(input: {
  userId: string;
  video: Blob;
  mimeType: string;
  cover: Blob | null;
  caption: string;
  sound: string | null;
  durationSeconds: number;
  trimStart: number;
  location: string | null;
  allowComments: boolean;
  onProgress?: (pct: number) => void;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not connected yet.");
  const id = crypto.randomUUID();
  const ext = input.mimeType.includes("mp4") ? "mp4" : input.mimeType.includes("quicktime") ? "mov" : "webm";
  const videoPath = `${input.userId}/${id}.${ext}`;
  input.onProgress?.(10);
  const up = await supabase.storage.from("clips").upload(videoPath, input.video, { contentType: input.mimeType.split(";")[0], upsert: false });
  if (up.error) throw await refusal(up.error, input.userId, `Video upload failed: ${up.error.message}`);
  input.onProgress?.(70);

  let thumbPath: string | null = null;
  if (input.cover) {
    thumbPath = `${input.userId}/${id}.jpg`;
    const t = await supabase.storage.from("thumbnails").upload(thumbPath, input.cover, { contentType: "image/jpeg", upsert: false });
    if (t.error) thumbPath = null;
  }
  input.onProgress?.(85);

  const { error } = await supabase.from("clips").insert({
    id,
    creator_id: input.userId,
    video_path: videoPath,
    thumbnail_path: thumbPath,
    caption: input.caption.slice(0, 300),
    sound_name: input.sound,
    duration_seconds: Math.min(30, Math.max(0.5, Math.round(input.durationSeconds * 100) / 100)),
    trim_start: Math.round(input.trimStart * 100) / 100,
    location_name: input.location,
    allow_comments: input.allowComments,
  });
  if (error) {
    // Without a clip nothing uses the files, and they would stay public. If the answer got lost
    // after the clip was saved, keep them.
    const { data: saved, error: unsure } = await supabase.from("clips").select("id").eq("id", id).maybeSingle();
    if (!saved && !unsure) {
      await Promise.allSettled([
        supabase.storage.from("clips").remove([videoPath]),
        thumbPath && supabase.storage.from("thumbnails").remove([thumbPath]),
      ]);
    }
    if (!saved) throw await refusal(error, input.userId, "Your clip couldn't be posted. Try again.");
  }
  input.onProgress?.(100);
  return id;
}

/** Deletes the user's own clip with its likes, comments and views, then its video and cover files. */
export async function deleteClip(clipId: string, userId: string) {
  if (!supabase) return;
  const { data, error } = await supabase.from("clips").delete().eq("id", clipId).eq("creator_id", userId).select("video_path, thumbnail_path");
  if (error) throw new Error("Couldn't delete the clip. Try again.");
  if (data.length === 0) throw new Error("This clip was already deleted.");
  // The clip is gone from the app at this point, so a file that stays behind isn't an error.
  const { video_path, thumbnail_path } = data[0] as { video_path: string; thumbnail_path: string | null };
  const mine = (p: string | null): p is string => !!p && p.startsWith(`${userId}/`);
  await Promise.allSettled([
    mine(video_path) && supabase.storage.from("clips").remove([video_path]),
    mine(thumbnail_path) && supabase.storage.from("thumbnails").remove([thumbnail_path]),
  ]);
}

// ------------------------------------------------------------------ explore and search

const PROFILE_COLS = "id, username, display_name, bio, avatar_url";

/** Escape % and _ so a search for "50%" looks for that text, not a pattern. */
const like = (q: string) => `%${q.replace(/[,()]/g, " ").replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function fetchExplore(limit = 60): Promise<Clip[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("clips").select(CLIP_SELECT).eq("status", "published").order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ClipRow[]).map(clipFromRow);
}

export async function searchClips(q: string): Promise<Clip[]> {
  if (!supabase || !q.trim()) return [];
  const p = like(q.trim());
  const { data, error } = await supabase.from("clips").select(CLIP_SELECT).eq("status", "published")
    .or(`caption.ilike.${p},sound_name.ilike.${p}`).order("created_at", { ascending: false }).limit(40);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ClipRow[]).map(clipFromRow);
}

export async function searchProfiles(q: string): Promise<Creator[]> {
  if (!supabase || !q.trim()) return [];
  const p = like(q.trim());
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLS).or(`username.ilike.${p},display_name.ilike.${p}`).limit(20);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as ProfileRow[];
  if (rows.length === 0) return [];
  const { data: stats } = await supabase.from("profile_stats").select("id, followers, following, likes").in("id", rows.map((r) => r.id));
  const byId = new Map((stats ?? []).map((s) => [s.id as string, s as { followers: number; following: number; likes: number }]));
  return rows.map((r) => creatorFromProfile(r, byId.get(r.id)));
}

/** Hashtags containing the words, most used first. */
export async function searchTags(q: string, limit = 20): Promise<{ tag: string; clips: number }[]> {
  // Hashtags only have these characters, so anything else can't match.
  const word = q.trim().toLowerCase().replace(/^#/, "");
  if (!supabase || !/^[a-z0-9_]+$/.test(word)) return [];
  const { data, error } = await supabase.from("hashtags").select("tag, clip_hashtags(count)").ilike("tag", like(word)).limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { tag: string; clip_hashtags: { count: number }[] }[])
    .map((t) => ({ tag: t.tag, clips: t.clip_hashtags[0]?.count ?? 0 }))
    .filter((t) => t.clips > 0) // the tag stays when its last clip is deleted
    .sort((a, b) => b.clips - a.clips)
    .slice(0, limit);
}

export async function fetchTrendingTags(limit = 12): Promise<{ tag: string; clips: number }[]> {
  if (!supabase) return [];
  const { data } = await supabase.rpc("trending_hashtags", { p_limit: limit });
  return ((data ?? []) as { tag: string; clips: number }[]).map((t) => ({ tag: t.tag, clips: Number(t.clips) }));
}

/** Published clips with a hashtag (without the #), newest first. */
export async function fetchClipsByTag(tag: string): Promise<Clip[]> {
  if (!supabase) return [];
  const { data: h, error: noTag } = await supabase.from("hashtags").select("id").eq("tag", tag.replace(/^#/, "").toLowerCase()).maybeSingle();
  if (noTag) throw new Error(noTag.message);
  if (!h) return [];
  const { data: links, error: noLinks } = await supabase.from("clip_hashtags").select("clip_id").eq("hashtag_id", h.id).limit(200);
  if (noLinks) throw new Error(noLinks.message);
  const ids = (links ?? []).map((l) => l.clip_id as string);
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("clips").select(CLIP_SELECT).in("id", ids).eq("status", "published").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ClipRow[]).map(clipFromRow);
}

// ------------------------------------------------------------------ notifications

export interface Activity {
  id: string;
  type: string;
  body: string;
  ago: string;
  unread: boolean;
  actor?: Creator;
  clip?: Clip;
  /** For new followers: you already follow them back. */
  followed?: boolean;
}

export async function fetchNotifications(userId: string): Promise<Activity[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("notifications")
    .select(`id, type, body, read_at, created_at, clip_id, actor:profiles!notifications_actor_id_fkey(${PROFILE_COLS})`)
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as { id: string; type: string; body: string; read_at: string | null; created_at: string; clip_id: string | null; actor: ProfileRow | null }[];
  const clipIds = [...new Set(rows.map((r) => r.clip_id).filter((x): x is string => !!x))];
  const followers = [...new Set(rows.flatMap((r) => (r.type === "follow" && r.actor ? [r.actor.id] : [])))];
  const [clips, follows] = await Promise.all([
    fetchClipsById(clipIds).catch(() => new Map<string, Clip>()),
    followers.length ? supabase.from("follows").select("following_id").eq("follower_id", userId).in("following_id", followers) : { data: [] },
  ]);
  const followed = new Set((follows.data ?? []).map((f) => f.following_id as string));
  return rows.map((r) => ({
    id: r.id, type: r.type, body: r.body, ago: ago(r.created_at), unread: !r.read_at,
    actor: r.actor ? creatorFromProfile(r.actor) : undefined,
    clip: r.clip_id ? clips.get(r.clip_id) : undefined,
    followed: !!r.actor && followed.has(r.actor.id),
  }));
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  if (!supabase) return 0;
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null);
  return count ?? 0;
}

export async function markNotificationsRead(userId: string) {
  if (!supabase) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
}

// ------------------------------------------------------------------ reports

export async function reportClip(clipId: string, reporterId: string, reason: string, details: string) {
  if (!supabase) return;
  const { error } = await supabase.from("reports").insert({ clip_id: clipId, reporter_id: reporterId, reason, details });
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
}

// ------------------------------------------------------------------ administration

export type Role = "user" | "moderator" | "admin";
export interface Account { user: Creator; role: Role; suspended: boolean }

/** Newest accounts, or the ones matching a search, with their role and suspension. */
export async function fetchAccounts(q: string): Promise<Account[]> {
  if (!supabase) return [];
  let query = supabase.from("profiles").select(`${PROFILE_COLS}, role, is_suspended`).order("created_at", { ascending: false }).limit(50);
  if (q.trim()) query = query.or(`username.ilike.${like(q.trim())},display_name.ilike.${like(q.trim())}`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as (ProfileRow & { role: Role; is_suspended: boolean })[];
  const { data: stats } = await supabase.from("profile_stats").select("id, followers, following, likes").in("id", rows.map((r) => r.id));
  const byId = new Map((stats ?? []).map((s) => [s.id as string, s as { followers: number; following: number; likes: number }]));
  return rows.map((r) => ({ user: creatorFromProfile(r, byId.get(r.id)), role: r.role, suspended: r.is_suspended }));
}

/** Admins only: the database refuses this from anyone else. */
export async function updateAccount(userId: string, patch: { role?: Role; is_suspended?: boolean }) {
  if (!supabase) return;
  const { data, error } = await supabase.from("profiles").update(patch).eq("id", userId).select("id");
  if (error) throw new Error(error.message);
  if (data.length === 0) throw new Error("Only administrators can change accounts.");
}

// ------------------------------------------------------------------ creator studio

export interface ClipStat { clipId: string; caption: string; views: number; avgWatch: number; watchThrough: number; likes: number; comments: number; shares: number; saves: number }

export async function fetchStudio(): Promise<{ clips: ClipStat[]; daily: { day: string; views: number; completions: number }[]; hourly: { hour: number; views: number }[] } | null> {
  if (!supabase) return null;
  const [c, d, h] = await Promise.all([
    supabase.rpc("creator_clip_stats"),
    supabase.rpc("creator_daily_views", { p_days: 30 }),
    supabase.rpc("creator_views_by_hour", { p_tz: "Asia/Manila" }),
  ]);
  const error = c.error ?? d.error ?? h.error;
  if (error) throw new Error(error.message);
  type Raw = { clip_id: string; caption: string; views: number; avg_watch_seconds: number; watch_through_rate: number; likes: number; comments: number; shares: number; saves: number };
  return {
    clips: ((c.data ?? []) as Raw[]).map((r) => ({
      clipId: r.clip_id, caption: r.caption, views: Number(r.views), avgWatch: Number(r.avg_watch_seconds ?? 0),
      watchThrough: Number(r.watch_through_rate ?? 0), likes: r.likes, comments: r.comments, shares: r.shares, saves: r.saves,
    })),
    daily: ((d.data ?? []) as { day: string; views: number; completions: number }[]).map((x) => ({ day: x.day, views: Number(x.views), completions: Number(x.completions) })),
    hourly: ((h.data ?? []) as { hour: number; views: number }[]).map((x) => ({ hour: x.hour, views: Number(x.views) })),
  };
}
