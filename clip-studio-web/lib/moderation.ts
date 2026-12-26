// Reports, moderator decisions and appeals (database/migrations/0004 and 0014).
// With Supabase connected everything is read from and saved to the database, which also decides
// who may see and do what. Without it, sample data is kept in memory for the session.

import { creatorFromProfile, fetchClipsById, refusal, type ProfileRow } from "./data";
import { clipById, creatorById, type Clip } from "./mock";
import { supabase } from "./supabase";

export type Reason = "spam" | "harassment" | "hate" | "violence" | "nudity" | "misinformation" | "copyright" | "other";
export const REASON_LABEL: Record<Reason, string> = {
  spam: "Spam or misleading", harassment: "Harassment", hate: "Hate speech", violence: "Violence",
  nudity: "Nudity", misinformation: "False information", copyright: "Intellectual property", other: "Other",
};

export type Decision = "remove" | "restore" | "dismiss";
export interface Report { id: string; clipId: string; by: string; reason: Reason; details: string; status: "open" | "actioned" | "dismissed"; at: string }
export interface Action { id: string; clipId: string; by: string; action: Decision; note: string; appealId?: string; at: string }
export interface Appeal { id: string; clipId: string; creatorId: string; actionId: string; message: string; status: "pending" | "approved" | "denied"; decisionNote?: string; at: string }

/** Everything a moderation screen shows. Lists are oldest first. */
export interface Moderation { reports: Report[]; actions: Action[]; appeals: Appeal[]; clips: Map<string, Clip> }

const LOG_LIMIT = 300;
const oldest = (a: { at: string }, b: { at: string }) => a.at.localeCompare(b.at);
const by = (p: ProfileRow | null) => (p ? creatorFromProfile(p).username : "deleted account");

/**
 * Loads reports, decisions and appeals: for one clip, or everything the signed-in person may see.
 * Creators get the decisions and appeals about their own clips, never who reported them.
 */
export async function loadModeration(clipId?: string): Promise<Moderation> {
  if (!supabase) return loadSample(clipId);
  const WHO = "id, username, display_name, bio, avatar_url";
  let reports = supabase.from("reports").select(`id, clip_id, reason, details, status, created_at, who:profiles!reports_reporter_id_fkey(${WHO})`);
  let actions = supabase.from("moderation_actions").select(`id, clip_id, action, note, appeal_id, created_at, who:profiles!moderation_actions_moderator_id_fkey(${WHO})`);
  let appeals = supabase.from("appeals").select("id, clip_id, creator_id, action_id, message, status, decision_note, created_at");
  if (clipId) {
    reports = reports.eq("clip_id", clipId);
    actions = actions.eq("clip_id", clipId);
    appeals = appeals.eq("clip_id", clipId);
  }
  // Undecided first ("open" and "pending" sort last by name), then newest, so the limit only
  // ever cuts old, finished items.
  const newest = { ascending: false };
  const [r, a, p] = await Promise.all([
    reports.order("status", newest).order("created_at", newest).limit(LOG_LIMIT),
    actions.order("created_at", newest).limit(LOG_LIMIT),
    appeals.order("status", newest).order("created_at", newest).limit(LOG_LIMIT),
  ]);
  const error = r.error ?? a.error ?? p.error;
  if (error) throw new Error(error.message);

  type R = { id: string; clip_id: string; reason: Reason; details: string; status: Report["status"]; created_at: string; who: ProfileRow | null };
  type A = { id: string; clip_id: string; action: Decision; note: string; appeal_id: string | null; created_at: string; who: ProfileRow | null };
  type P = { id: string; clip_id: string; creator_id: string; action_id: string; message: string; status: Appeal["status"]; decision_note: string; created_at: string };
  const data = {
    reports: (r.data as unknown as R[]).map((x) => ({ id: x.id, clipId: x.clip_id, by: by(x.who), reason: x.reason, details: x.details, status: x.status, at: x.created_at })).sort(oldest),
    actions: (a.data as unknown as A[]).map((x) => ({ id: x.id, clipId: x.clip_id, by: by(x.who), action: x.action, note: x.note, appealId: x.appeal_id ?? undefined, at: x.created_at })).sort(oldest),
    appeals: (p.data as unknown as P[]).map((x) => ({ id: x.id, clipId: x.clip_id, creatorId: x.creator_id, actionId: x.action_id, message: x.message, status: x.status, decisionNote: x.decision_note, at: x.created_at })).sort(oldest),
  };
  const ids = new Set([...data.reports, ...data.actions, ...data.appeals].map((x) => x.clipId));
  if (clipId) ids.add(clipId);
  return { ...data, clips: await fetchClipsById([...ids]) };
}

/** Saves a decision. The database updates the clip, its reports, the appeal and the log together. */
export async function decide(clipId: string, action: Decision, note: string, appealId?: string) {
  if (!supabase) return decideSample(clipId, action, note, appealId);
  const { error } = await supabase.rpc("moderate_clip", { p_clip_id: clipId, p_action: action, p_note: note, p_appeal_id: appealId ?? null });
  if (error) throw new Error(error.message);
}

/** The removal a creator can still appeal: the clip's latest decision, if it wasn't itself an appeal answer. */
export function appealable({ actions, appeals, clips }: Moderation, clipId: string): Action | undefined {
  const last = actions.filter((a) => a.clipId === clipId && a.action !== "dismiss").at(-1);
  if (!last || last.action !== "remove" || last.appealId || !clips.get(clipId)?.removed) return undefined;
  return appeals.some((a) => a.actionId === last.id) ? undefined : last;
}

export async function sendAppeal(clipId: string, creatorId: string, actionId: string, message: string) {
  if (!supabase) {
    state.appeals.push({ id: newId("p"), clipId, creatorId, actionId, message, status: "pending", at: now() });
    return;
  }
  const { error } = await supabase.from("appeals").insert({ clip_id: clipId, creator_id: creatorId, action_id: actionId, message });
  if (error?.message.includes("duplicate")) return; // already sent, for example from another tab
  if (error) throw await refusal(error, creatorId, "This decision can't be appealed any more.");
}

/** Everything that happened to a clip, oldest first: reports, decisions and appeals. */
export function history({ reports, actions, appeals }: Moderation, clipId: string) {
  return [
    ...reports.filter((r) => r.clipId === clipId).map((r) => ({ kind: "report" as const, at: r.at, item: r })),
    ...actions.filter((a) => a.clipId === clipId).map((a) => ({ kind: "action" as const, at: a.at, item: a })),
    ...appeals.filter((a) => a.clipId === clipId).map((a) => ({ kind: "appeal" as const, at: a.at, item: a })),
  ].sort(oldest);
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// ------------------------------------------------------------------ sample data (no Supabase)

const state = {
  removed: new Set(["c5", "c6"]),
  reports: [
    { id: "r1", clipId: "c4", by: creatorById("u2").username, reason: "spam", details: "Keeps posting the same promo link.", status: "open", at: "2026-11-29T10:02:00Z" },
    { id: "r2", clipId: "c4", by: creatorById("u3").username, reason: "spam", details: "", status: "open", at: "2026-11-29T11:40:00Z" },
    { id: "r3", clipId: "c3", by: creatorById("u5").username, reason: "copyright", details: "Uses my song without credit.", status: "open", at: "2026-11-29T13:15:00Z" },
    { id: "r4", clipId: "c5", by: creatorById("u4").username, reason: "violence", details: "Graphic game footage.", status: "actioned", at: "2026-11-28T08:00:00Z" },
  ] as Report[],
  actions: [
    { id: "a1", clipId: "c5", by: creatorById("u1").username, action: "remove", note: "Graphic content without a warning.", at: "2026-11-28T09:30:00Z" },
    { id: "a0", clipId: "c6", by: creatorById("u1").username, action: "remove", note: "Flagged as spam: repeated links in the caption.", at: "2026-11-29T15:10:00Z" },
  ] as Action[],
  appeals: [
    { id: "p1", clipId: "c5", creatorId: "u2", actionId: "a1", message: "It's cartoon game footage, not real violence. Please take another look.", status: "pending", at: "2026-11-28T12:00:00Z" },
  ] as Appeal[],
};

const now = () => new Date().toISOString();
const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function loadSample(clipId?: string): Moderation {
  const mine = <T extends { clipId: string }>(list: T[]) => list.filter((x) => !clipId || x.clipId === clipId).map((x) => ({ ...x }));
  const data = { reports: mine(state.reports), actions: mine(state.actions), appeals: mine(state.appeals) };
  const clips = new Map<string, Clip>();
  for (const id of [clipId, ...[...data.reports, ...data.actions, ...data.appeals].map((x) => x.clipId)]) {
    const clip = id ? clipById(id) : undefined;
    if (clip) clips.set(clip.id, { ...clip, creator: creatorById(clip.creatorId), removed: state.removed.has(clip.id) });
  }
  return { ...data, clips };
}

function decideSample(clipId: string, action: Decision, note: string, appealId?: string) {
  state.actions.push({ id: newId("a"), clipId, by: creatorById("u1").username, action, note, appealId, at: now() });
  if (action === "remove") state.removed.add(clipId);
  if (action === "restore") state.removed.delete(clipId);
  if (action !== "restore") {
    state.reports.forEach((r) => { if (r.clipId === clipId && r.status === "open") r.status = action === "remove" ? "actioned" : "dismissed"; });
  }
  state.appeals.forEach((a) => {
    if (a.id === appealId || (action === "restore" && a.clipId === clipId && a.status === "pending")) {
      a.status = action === "restore" ? "approved" : "denied";
      a.decisionNote = note;
    }
  });
}

export function fileSampleReport(clipId: string, reason: Reason, details: string) {
  state.reports.push({ id: newId("r"), clipId, by: creatorById("u1").username, reason, details, status: "open", at: now() });
}
