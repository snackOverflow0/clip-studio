"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import Avatar from "@/components/Avatar";
import Loading from "@/components/Loading";
import { FlagIcon, ShieldIcon } from "@/components/icons";
import { creatorById, type Clip } from "@/lib/mock";
import { REASON_LABEL, decide, history, loadModeration, when, type Decision, type Moderation, type Report } from "@/lib/moderation";

type Tab = "queue" | "appeals" | "log";

// Moderator dashboard: report queue, appeals and a traceable decision log.
export default function ModerationView() {
  const [tab, setTab] = useState<Tab>("queue");
  const [data, setData] = useState<Moderation | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);

  const reload = useCallback(() => loadModeration().then(setData, () => setError("Couldn't load the queue. Check your connection and try again.")), []);
  useEffect(() => { reload(); }, [reload]);

  const act = async (clipId: string, action: Decision, appealId?: string) => {
    const key = appealId ?? clipId;
    setBusy(key);
    setError("");
    try {
      await decide(clipId, action, notes[key]?.trim() || defaultNote(action, !!appealId), appealId);
      setNotes((n) => ({ ...n, [key]: "" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the decision.");
    }
    await reload(); // also after an error: someone else may have decided first
    setBusy(null);
  };

  // Group open reports by clip, most reported first.
  const groups = new Map<string, Report[]>();
  data?.reports.filter((r) => r.status === "open").forEach((r) => groups.set(r.clipId, [...(groups.get(r.clipId) ?? []), r]));
  const queue = [...groups].sort(([, a], [, b]) => b.length - a.length);
  const pending = data?.appeals.filter((a) => a.status === "pending") ?? [];
  const decided = [...new Set([...(data?.actions ?? [])].reverse().map((a) => a.clipId))];

  return (
    <>
      <PageHeader title="Moderation" back />
      <div className="flex shrink-0 gap-2 px-4 py-3 lg:mx-auto lg:w-full lg:max-w-3xl">
        {([["queue", `Queue (${queue.length})`], ["appeals", `Appeals (${pending.length})`], ["log", "Decision log"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${tab === id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>{label}</button>
        ))}
      </div>

      {!data && !error && <Loading />}
      <main className="no-scrollbar flex-1 space-y-3 overflow-y-auto lg:mx-auto lg:w-full lg:max-w-3xl px-4 pb-6">
        {error && (
          <p role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-coral/10 px-4 py-3 text-sm text-coral-ink">
            {error}
            {!data && <button onClick={() => { setError(""); reload(); }} className="font-semibold underline">Try again</button>}
          </p>
        )}

        {data && tab === "queue" && (queue.length === 0 ? (
          <Empty text="The queue is clear. New reports show up here." />
        ) : queue.map(([clipId, reports]) => {
          const clip = data.clips.get(clipId);
          const reasons = [...new Set(reports.map((r) => r.reason))];
          return (
            <article key={clipId} className="rounded-2xl bg-surface p-4">
              <div className="flex gap-3">
                <Thumb clip={clip} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">@{creatorOf(clip)?.username}</p>
                  <p className="line-clamp-2 text-xs text-muted">{clip?.caption || "No caption"}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-coral/15 px-2 py-0.5 text-[11px] font-semibold text-coral-ink"><FlagIcon width={11} height={11} /> {reports.length} report{reports.length > 1 ? "s" : ""}</span>
                    {reasons.map((r) => <span key={r} className="rounded-full bg-bg px-2 py-0.5 text-[11px]">{REASON_LABEL[r]}</span>)}
                  </div>
                </div>
              </div>
              {reports.some((r) => r.details) && (
                <ul className="mt-3 space-y-1 break-words rounded-xl bg-bg p-3 text-xs">
                  {reports.filter((r) => r.details).map((r) => <li key={r.id}><span className="font-semibold">{r.by}:</span> {r.details}</li>)}
                </ul>
              )}
              <Note label="Note for the log (sent to the creator if removed)" value={notes[clipId]} onChange={(v) => setNotes((n) => ({ ...n, [clipId]: v }))} />
              <div className="mt-2 flex gap-2">
                {!clip?.removed && <button disabled={!!busy} onClick={() => act(clipId, "remove")} className="coral-gradient h-11 flex-1 rounded-full text-sm font-semibold text-white disabled:opacity-40">Remove clip</button>}
                <button disabled={!!busy} onClick={() => act(clipId, "dismiss")} className="h-11 flex-1 rounded-full bg-bg text-sm font-semibold disabled:opacity-40">Dismiss reports</button>
              </div>
            </article>
          );
        }))}

        {data && tab === "appeals" && (pending.length === 0 ? (
          <Empty text="No appeals waiting for a decision." />
        ) : pending.map((a) => {
          const clip = data.clips.get(a.clipId);
          const creator = creatorOf(clip);
          const removal = data.actions.find((x) => x.id === a.actionId);
          return (
            <article key={a.id} className="rounded-2xl bg-surface p-4">
              <div className="flex items-center gap-2">{creator && <Avatar user={creator} size={32} />}<p className="min-w-0 truncate text-sm font-semibold">@{creator?.username} appealed</p><span className="ml-auto shrink-0 text-[11px] text-muted">{when(a.at)}</span></div>
              <div className="mt-3 flex gap-3">
                <Thumb clip={clip} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-xs text-muted">{clip?.caption || "No caption"}</p>
                  {removal && <p className="mt-1 break-words text-xs text-muted">Removed by {removal.by}: {removal.note}</p>}
                  <blockquote className="mt-2 break-words rounded-xl bg-bg p-3 text-sm">&ldquo;{a.message}&rdquo;</blockquote>
                </div>
              </div>
              <Note label="Decision note (sent to the creator)" value={notes[a.id]} onChange={(v) => setNotes((n) => ({ ...n, [a.id]: v }))} />
              <div className="mt-2 flex gap-2">
                <button disabled={!!busy} onClick={() => act(a.clipId, "restore", a.id)} className="coral-gradient h-11 flex-1 rounded-full text-sm font-semibold text-white disabled:opacity-40">Approve and restore</button>
                <button disabled={!!busy} onClick={() => act(a.clipId, "remove", a.id)} className="h-11 flex-1 rounded-full bg-bg text-sm font-semibold disabled:opacity-40">Deny</button>
              </div>
            </article>
          );
        }))}

        {data && tab === "log" && (decided.length === 0 ? (
          <Empty text="No decisions yet. Each one is kept here." />
        ) : (
          <>
            {decided.map((clipId) => {
              const clip = data.clips.get(clipId);
              return (
                <article key={clipId} className="rounded-2xl bg-surface p-4">
                  <button onClick={() => setOpen(open === clipId ? null : clipId)} aria-expanded={open === clipId} className="flex w-full items-center gap-2 text-left">
                    <ShieldIcon width={18} height={18} className="shrink-0 text-coral-ink" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{clip?.caption || "No caption"}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${clip?.removed ? "bg-coral/15 text-coral-ink" : "bg-bg text-muted"}`}>{clip?.removed ? "Removed" : "Live"}</span>
                  </button>
                  {open === clipId && (
                    <>
                      <ol className="mt-3 space-y-2 border-l-2 border-line pl-4">
                        {history(data, clipId).map((h) => (
                          <li key={`${h.kind}-${h.item.id}`} className="relative break-words text-xs">
                            <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-coral" />
                            <p className="font-semibold">
                              {h.kind === "report" && `Reported by ${h.item.by}: ${REASON_LABEL[h.item.reason]}`}
                              {h.kind === "action" && (h.item.appealId
                                ? `${h.item.by} ${h.item.action === "restore" ? "approved the appeal and restored the clip" : "denied the appeal"}`
                                : `${h.item.by} ${h.item.action === "dismiss" ? "dismissed the reports" : h.item.action === "remove" ? "removed the clip" : "restored the clip"}`)}
                              {h.kind === "appeal" && `${creatorOf(clip)?.username} appealed (${h.item.status})`}
                            </p>
                            <p className="text-muted">{h.kind === "action" ? h.item.note : h.kind === "appeal" ? h.item.message : h.item.details || "No details"}</p>
                            <p className="text-muted">{when(h.at)}</p>
                          </li>
                        ))}
                      </ol>
                      <div className="mt-3 flex gap-2">
                        <Link href={`/clip/${clipId}`} className="grid h-9 place-items-center rounded-full bg-bg px-4 text-xs font-semibold">Open clip</Link>
                        {clip?.removed && <button disabled={!!busy} onClick={() => act(clipId, "restore")} className="h-9 rounded-full bg-bg px-4 text-xs font-semibold disabled:opacity-40">Restore clip</button>}
                      </div>
                    </>
                  )}
                </article>
              );
            })}
            <p className="text-center text-[11px] text-muted">Every report, decision and appeal is kept. Tap a clip to see its full history.</p>
          </>
        ))}
      </main>
    </>
  );
}

const creatorOf = (clip?: Clip) => clip && (clip.creator ?? creatorById(clip.creatorId));

function defaultNote(action: Decision, appeal: boolean) {
  if (action === "remove") return appeal ? "The clip breaks the community guidelines, so it stays removed." : "Removed for breaking the community guidelines.";
  return action === "restore" ? "Restored after review." : "No violation found.";
}

function Thumb({ clip }: { clip?: Clip }) {
  if (!clip) return null;
  return (
    <Link href={`/clip/${clip.id}`} aria-label="Open clip" className="block h-24 w-16 shrink-0 overflow-hidden rounded-lg"
      style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 45%), hsl(${(clip.hue + 50) % 360} 55% 18%))` }}>
      <video src={`${clip.videoUrl}#t=1`} poster={clip.posterUrl ?? undefined} muted playsInline preload="metadata" className="h-full w-full object-cover" aria-hidden />
    </Link>
  );
}

function Note({ label, value = "", onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={1000} placeholder={label} aria-label={label} className="input mt-3 !bg-bg" />;
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl bg-surface px-6 py-14 text-center text-sm text-muted">{text}</p>;
}
