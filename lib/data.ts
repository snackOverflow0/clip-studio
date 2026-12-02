// Reads and writes Clip Studio data in Supabase, shaped like the sample data in lib/mock.ts
// so the screens work the same either way. Every function returns null (or does nothing)
// when Supabase isn't configured, and the screens fall back to the samples.

import { supabase } from "./supabase";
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
  effect: { name: string } | null;
  creator: ProfileRow | null;
}

interface CommentRow {
  id: string;
  clip_id: string;
  user_id: string;
  body: string;
  created_at: string;
  user: ProfileRow | null;
}

const CLIP_SELECT =
  "id, creator_id, video_path, thumbnail_path, caption, sound_name, duration_seconds, location_name, allow_comments, " +
  "view_count, like_count, comment_count, share_count, save_count, created_at, " +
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
  };
}

// ------------------------------------------------------------------ feeds and clips

/** For You: newest published clips. Following: clips from people `userId` follows. */
export async function fetchFeed(kind: "foryou" | "following", userId?: string | null): Promise<Clip[] | null> {
  if (!supabase) return null;
  let q = supabase.from("clips").select(CLIP_SELECT).eq("status", "published").order("created_at", { ascending: false }).limit(30);
  if (kind === "following") {
    if (!userId) return [];
    const { data: f } = await supabase.from("follows").select("following_id").eq("follower_id", userId);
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
  const { data } = await supabase.from("clips").select(CLIP_SELECT).eq("id", id).maybeSingle();
  return data ? clipFromRow(data as unknown as ClipRow) : null;
}

export async function fetchClipsByCreator(creatorId: string): Promise<Clip[]> {
  if (!supabase) return [];
  const { data } = await supabase.from("clips").select(CLIP_SELECT).eq("creator_id", creatorId).order("created_at", { ascending: false });
  return ((data ?? []) as unknown as ClipRow[]).map(clipFromRow);
}

/** Clips the user saved or liked, newest first. */
export async function fetchCollection(userId: string, table: "saves" | "likes"): Promise<Clip[]> {
  if (!supabase) return [];
  const { data: rows } = await supabase.from(table).select("clip_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(60);
  const ids = (rows ?? []).map((r) => r.clip_id as string);
  if (ids.length === 0) return [];
  const { data } = await supabase.from("clips").select(CLIP_SELECT).in("id", ids).eq("status", "published");
  const byId = new Map(((data ?? []) as unknown as ClipRow[]).map((r) => [r.id, clipFromRow(r)]));
  return ids.map((id) => byId.get(id)).filter((c): c is Clip => !!c);
}

// ------------------------------------------------------------------ profiles

export async function fetchProfile(by: { username?: string; id?: string }): Promise<Creator | null> {
  if (!supabase) return null;
  let q = supabase.from("profiles").select("id, username, display_name, bio, avatar_url");
  q = by.id ? q.eq("id", by.id) : q.eq("username", (by.username ?? "").toLowerCase());
  const { data } = await q.maybeSingle();
  if (!data) return null;
  const p = data as ProfileRow;
  const { data: s } = await supabase.from("profile_stats").select("followers, following, likes").eq("id", p.id).maybeSingle();
  return creatorFromProfile(p, (s as { followers: number; following: number; likes: number } | null) ?? undefined);
}

export async function updateProfile(userId: string, patch: { username?: string; display_name?: string; bio?: string }) {
  if (!supabase) return;
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) {
    if (error.message.includes("duplicate")) throw new Error("That username is taken.");
    if (error.message.includes("username")) throw new Error("Usernames are 3–24 letters, numbers, _ or .");
    throw new Error(error.message);
  }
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

export async function recordView(clipId: string, viewerId: string | null, watchedSeconds: number, completed: boolean) {
  if (!supabase) return;
  await supabase.from("views").insert({
    clip_id: clipId, viewer_id: viewerId, watched_seconds: Math.min(60, Math.round(watchedSeconds * 100) / 100), completed, platform: "web",
  });
}

export async function recordShare(clipId: string, userId: string | null, channel: "link" | "native" | "other") {
  if (!supabase) return;
  await supabase.from("shares").insert({ clip_id: clipId, user_id: userId, channel });
}

// ------------------------------------------------------------------ comments

export async function fetchComments(clipId: string): Promise<Comment[] | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from("comments")
    .select("id, clip_id, user_id, body, created_at, user:profiles!comments_user_id_fkey(id, username, display_name, bio, avatar_url)")
    .eq("clip_id", clipId)
    .is("parent_id", null)
    .order("created_at", { ascending: false })
    .limit(100);
  return ((data ?? []) as unknown as CommentRow[]).map((r) => ({
    id: r.id, clipId: r.clip_id, userId: r.user_id, body: r.body, likes: 0, ago: ago(r.created_at),
    user: r.user ? creatorFromProfile(r.user) : undefined,
  }));
}

export async function addComment(clipId: string, userId: string, body: string) {
  if (!supabase) return;
  const { error } = await supabase.from("comments").insert({ clip_id: clipId, user_id: userId, body });
  if (error) throw new Error(error.message.includes("row-level") ? "Comments are turned off for this clip." : error.message);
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
  if (up.error) throw new Error(`Video upload failed: ${up.error.message}`);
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
  if (error) throw new Error(error.message);
  input.onProgress?.(100);
  return id;
}
