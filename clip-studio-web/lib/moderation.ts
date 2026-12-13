// Moderation sample state. Mirrors reports, moderation_actions and appeals
// (supabase/migrations/0004). Kept in memory for the session so actions show up everywhere.

export type Reason = "spam" | "harassment" | "hate" | "violence" | "nudity" | "misinformation" | "copyright" | "other";
export const REASON_LABEL: Record<Reason, string> = {
  spam: "Spam or misleading", harassment: "Harassment", hate: "Hate speech", violence: "Violence",
  nudity: "Nudity", misinformation: "False information", copyright: "Intellectual property", other: "Other",
};

export interface Report { id: string; clipId: string; reporterId: string; reason: Reason; details: string; status: "open" | "actioned" | "dismissed"; at: string }
export interface Action { id: string; clipId: string; moderatorId: string; action: "remove" | "restore" | "dismiss"; note: string; appealId?: string; at: string }
export interface Appeal { id: string; clipId: string; creatorId: string; actionId: string; message: string; status: "pending" | "approved" | "denied"; decisionNote?: string; at: string }

export const state = {
  clipStatus: { c5: "removed", c6: "removed" } as Record<string, "published" | "removed">,
  reports: [
    { id: "r1", clipId: "c4", reporterId: "u2", reason: "spam", details: "Keeps posting the same promo link.", status: "open", at: "2026-11-29T10:02:00Z" },
    { id: "r2", clipId: "c4", reporterId: "u3", reason: "spam", details: "", status: "open", at: "2026-11-29T11:40:00Z" },
    { id: "r3", clipId: "c3", reporterId: "u5", reason: "copyright", details: "Uses my song without credit.", status: "open", at: "2026-11-29T13:15:00Z" },
    { id: "r4", clipId: "c5", reporterId: "u4", reason: "violence", details: "Graphic game footage.", status: "actioned", at: "2026-11-28T08:00:00Z" },
  ] as Report[],
  actions: [
    { id: "a1", clipId: "c5", moderatorId: "u1", action: "remove", note: "Graphic content without a warning.", at: "2026-11-28T09:30:00Z" },
    { id: "a0", clipId: "c6", moderatorId: "u1", action: "remove", note: "Flagged as spam: repeated links in the caption.", at: "2026-11-29T15:10:00Z" },
  ] as Action[],
  appeals: [
    { id: "p1", clipId: "c5", creatorId: "u2", actionId: "a1", message: "It's cartoon game footage, not real violence. Please take another look.", status: "pending", at: "2026-11-28T12:00:00Z" },
  ] as Appeal[],
};

const now = () => new Date().toISOString();
const id = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Same rules as moderate_clip() in the database: one call updates clip, reports, appeal and the log. */
export function moderate(clipId: string, action: Action["action"], note: string, moderatorId: string, appealId?: string) {
  const entry: Action = { id: id("a"), clipId, moderatorId, action, note, appealId, at: now() };
  state.actions.push(entry);
  if (action === "remove") {
    state.clipStatus[clipId] = "removed";
    state.reports.forEach((r) => { if (r.clipId === clipId && r.status === "open") r.status = "actioned"; });
  } else if (action === "restore") {
    state.clipStatus[clipId] = "published";
  } else {
    state.reports.forEach((r) => { if (r.clipId === clipId && r.status === "open") r.status = "dismissed"; });
  }
  if (appealId) {
    const a = state.appeals.find((x) => x.id === appealId);
    if (a) { a.status = action === "restore" ? "approved" : "denied"; a.decisionNote = note; }
  }
  return entry;
}

export function fileAppeal(clipId: string, creatorId: string, message: string) {
  const last = [...state.actions].reverse().find((a) => a.clipId === clipId && a.action === "remove");
  if (!last) return null;
  const appeal: Appeal = { id: id("p"), clipId, creatorId, actionId: last.id, message, status: "pending", at: now() };
  state.appeals.push(appeal);
  return appeal;
}

export function fileReport(clipId: string, reporterId: string, reason: Reason, details: string) {
  const r: Report = { id: id("r"), clipId, reporterId, reason, details, status: "open", at: now() };
  state.reports.push(r);
  return r;
}

/** Everything that happened to a clip, oldest first: reports, decisions and appeals. */
export function history(clipId: string) {
  return [
    ...state.reports.filter((r) => r.clipId === clipId).map((r) => ({ kind: "report" as const, at: r.at, item: r })),
    ...state.actions.filter((a) => a.clipId === clipId).map((a) => ({ kind: "action" as const, at: a.at, item: a })),
    ...state.appeals.filter((a) => a.clipId === clipId).map((a) => ({ kind: "appeal" as const, at: a.at, item: a })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
