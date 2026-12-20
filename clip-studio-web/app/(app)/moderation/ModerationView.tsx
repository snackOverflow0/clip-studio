"use client";

import Link from "next/link";
import { useReducer, useState } from "react";
import PageHeader from "@/components/PageHeader";
import Avatar from "@/components/Avatar";
import { FlagIcon, ShieldIcon } from "@/components/icons";
import { clipById, creatorById, me } from "@/lib/mock";
import { REASON_LABEL, history, moderate, state, when, type Report } from "@/lib/moderation";

type Tab = "queue" | "appeals" | "log";

// Moderator dashboard: report queue, appeals and a traceable decision log.
export default function ModerationView() {
  const [tab, setTab] = useState<Tab>("queue");
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);

  // Group open reports by clip.
  const queue = Object.values(
    state.reports.filter((r) => r.status === "open").reduce<Record<string, Report[]>>((acc, r) => {
      (acc[r.clipId] ??= []).push(r);
      return acc;
    }, {})
  ).sort((a, b) => b.length - a.length);
  const pending = state.appeals.filter((a) => a.status === "pending");

  const act = (clipId: string, action: "remove" | "restore" | "dismiss", appealId?: string) => {
    const key = appealId ?? clipId;
    moderate(clipId, action, notes[key]?.trim() || defaultNote(action), me.id, appealId);
    setNotes((n) => ({ ...n, [key]: "" }));
    refresh();
  };

  return (
    <>
      <PageHeader title="Moderation" back />
      <div className="flex shrink-0 gap-2 px-4 py-3">
        {([["queue", `Queue (${queue.length})`], ["appeals", `Appeals (${pending.length})`], ["log", "Decision log"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${tab === id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>{label}</button>
        ))}
      </div>

      <main className="no-scrollbar flex-1 space-y-3 overflow-y-auto lg:mx-auto lg:w-full lg:max-w-3xl px-4 pb-6">
        {tab === "queue" && (queue.length === 0 ? (
          <Empty text="The queue is clear. New reports show up here." />
        ) : queue.map((reports) => {
          const clip = clipById(reports[0].clipId)!;
          const creator = creatorById(clip.creatorId);
          const reasons = Array.from(new Set(reports.map((r) => r.reason)));
          return (
            <article key={clip.id} className="rounded-2xl bg-surface p-4">
              <div className="flex gap-3">
                <Link href={`/clip/${clip.id}`} className="h-24 w-16 shrink-0 rounded-lg" style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 45%), hsl(${(clip.hue + 50) % 360} 55% 18%))` }} aria-label="Open clip" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">@{creator.username}</p>
                  <p className="line-clamp-2 text-xs text-muted">{clip.caption}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-coral/15 px-2 py-0.5 text-[11px] font-semibold text-coral-ink"><FlagIcon width={11} height={11} /> {reports.length} report{reports.length > 1 ? "s" : ""}</span>
                    {reasons.map((r) => <span key={r} className="rounded-full bg-bg px-2 py-0.5 text-[11px]">{REASON_LABEL[r]}</span>)}
                  </div>
                </div>
              </div>
              {reports.some((r) => r.details) && (
                <ul className="mt-3 space-y-1 rounded-xl bg-bg p-3 text-xs">
                  {reports.filter((r) => r.details).map((r) => <li key={r.id}><span className="font-semibold">{creatorById(r.reporterId).username}:</span> {r.details}</li>)}
                </ul>
              )}
              <input value={notes[clip.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [clip.id]: e.target.value }))}
                placeholder="Note for the log (sent to the creator if removed)" className="input mt-3 bg-bg" />
              <div className="mt-2 flex gap-2">
                <button onClick={() => act(clip.id, "remove")} className="coral-gradient flex-1 rounded-full py-2 text-sm font-semibold text-white">Remove</button>
                <button onClick={() => act(clip.id, "dismiss")} className="flex-1 rounded-full bg-bg py-2 text-sm font-semibold">Dismiss</button>
              </div>
            </article>
          );
        }))}

        {tab === "appeals" && (pending.length === 0 ? (
          <Empty text="No appeals waiting for a decision." />
        ) : pending.map((a) => {
          const clip = clipById(a.clipId)!;
          const creator = creatorById(a.creatorId);
          const removal = state.actions.find((x) => x.id === a.actionId);
          return (
            <article key={a.id} className="rounded-2xl bg-surface p-4">
              <div className="flex items-center gap-2"><Avatar user={creator} size={32} /><p className="text-sm font-semibold">@{creator.username} appealed</p><span className="ml-auto text-[11px] text-muted">{when(a.at)}</span></div>
              <p className="mt-2 text-xs text-muted">Removed for: {removal?.note}</p>
              <blockquote className="mt-2 rounded-xl bg-bg p-3 text-sm">&ldquo;{a.message}&rdquo;</blockquote>
              <p className="mt-2 line-clamp-1 text-xs text-muted">Clip: {clip.caption}</p>
              <input value={notes[a.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))} placeholder="Decision note (sent to the creator)" className="input mt-3 bg-bg" />
              <div className="mt-2 flex gap-2">
                <button onClick={() => act(a.clipId, "restore", a.id)} className="coral-gradient flex-1 rounded-full py-2 text-sm font-semibold text-white">Approve and restore</button>
                <button onClick={() => act(a.clipId, "remove", a.id)} className="flex-1 rounded-full bg-bg py-2 text-sm font-semibold">Deny</button>
              </div>
            </article>
          );
        }))}

        {tab === "log" && (
          <>
            {Array.from(new Set([...state.actions].reverse().map((a) => a.clipId))).map((clipId) => {
              const clip = clipById(clipId)!;
              const status = state.clipStatus[clipId] ?? "published";
              return (
                <article key={clipId} className="rounded-2xl bg-surface p-4">
                  <button onClick={() => setOpen(open === clipId ? null : clipId)} className="flex w-full items-center gap-2 text-left">
                    <ShieldIcon width={18} height={18} className="text-coral-ink" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{clip.caption}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status === "removed" ? "bg-coral/15 text-coral-ink" : "bg-emerald-500/15 text-emerald-500"}`}>{status}</span>
                  </button>
                  {open === clipId && (
                    <ol className="mt-3 space-y-2 border-l-2 border-line pl-4">
                      {history(clipId).map((h) => (
                        <li key={`${h.kind}-${h.item.id}`} className="relative text-xs">
                          <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-coral" />
                          <p className="font-semibold">
                            {h.kind === "report" && `Reported by ${creatorById(h.item.reporterId).username}: ${REASON_LABEL[h.item.reason]}`}
                            {h.kind === "action" && `${creatorById(h.item.moderatorId).username} ${h.item.action === "dismiss" ? "dismissed the reports" : h.item.action === "remove" ? "removed the clip" : "restored the clip"}${h.item.appealId ? " (appeal decision)" : ""}`}
                            {h.kind === "appeal" && `${creatorById(h.item.creatorId).username} appealed (${h.item.status})`}
                          </p>
                          <p className="text-muted">{h.kind === "action" ? h.item.note : h.kind === "appeal" ? h.item.message : h.item.details || "No details"}</p>
                          <p className="text-muted">{when(h.at)}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </article>
              );
            })}
            <p className="text-center text-[11px] text-muted">Every report, decision and appeal is kept. Tap a clip to see its full history.</p>
          </>
        )}
      </main>
    </>
  );
}

function defaultNote(action: string) {
  return action === "remove" ? "Removed for breaking the community guidelines." : action === "restore" ? "Restored after review." : "No violation found.";
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl bg-surface px-6 py-14 text-center text-sm text-muted">{text}</p>;
}
