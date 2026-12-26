"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import { CheckIcon, ShieldIcon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { appealable, history, loadModeration, sendAppeal, when, type Moderation } from "@/lib/moderation";
import { hasSupabase } from "@/lib/supabase";

// Creators see why a clip was removed and can appeal once. The appeal goes to the moderators' Appeals tab.
export default function AppealView() {
  const { id = "" } = useParams<{ id: string }>();
  const { ready, session, openLogin } = useAuth();
  const [loaded, setLoaded] = useState<{ key: string; data: Moderation } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const uid = session?.user.id;
  const key = `${id}:${uid ?? ""}`;

  const reload = useCallback(
    () => loadModeration(id).then((data) => setLoaded({ key, data }), () => setError("Couldn't load this page. Check your connection and try again.")),
    [id, key],
  );
  useEffect(() => { if (ready) reload(); }, [ready, reload]);

  const data = loaded?.key === key ? loaded.data : null;
  const clip = data?.clips.get(id);
  const mine = !!clip && (!hasSupabase || clip.creatorId === uid);
  const decisions = data?.actions.filter((a) => a.action !== "dismiss") ?? [];

  if (!data || !mine || decisions.length === 0) {
    return (
      <>
        <PageHeader title="Appeal" back />
        {!data && !error ? <Loading /> : (
          <div className="px-8 py-16 text-center text-sm text-muted">
            {error ? (
              <><p role="alert">{error}</p><button onClick={() => { setError(""); reload(); }} className="mt-3 font-semibold text-coral-ink">Try again</button></>
            ) : hasSupabase && !session ? (
              <><p>Log in to see decisions about your clips.</p><button onClick={() => openLogin()} className="mt-4 rounded-lg bg-coral-fill px-8 py-2.5 text-sm font-bold text-white">Log in</button></>
            ) : <p>There&apos;s no removal to appeal for this clip.</p>}
          </div>
        )}
      </>
    );
  }

  const latest = decisions[decisions.length - 1];
  const removal = appealable(data, id);
  const waiting = data.appeals.some((a) => a.status === "pending");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!removal || busy || message.trim().length < 10) return;
    setBusy(true);
    setError("");
    try {
      await sendAppeal(id, uid ?? clip.creatorId, removal.id, message.trim());
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the appeal. Try again.");
    }
    setBusy(false);
  };

  return (
    <>
      <PageHeader title={removal ? "Appeal a decision" : "Moderation decision"} back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 py-5 lg:mx-auto lg:w-full lg:max-w-3xl">
        <div className="rounded-2xl bg-surface p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><ShieldIcon width={18} height={18} className="text-coral-ink" /> {clip.removed ? "Your clip was removed" : "Your clip is live"}</p>
          <p className="mt-1 line-clamp-2 text-xs text-muted">{clip.caption || "No caption"}</p>
          <p className="mt-3 break-words text-sm"><span className="font-semibold">{clip.removed ? "Reason:" : "Note:"}</span> {latest.note}</p>
          <p className="text-xs text-muted">{when(latest.at)}</p>
        </div>

        {waiting ? (
          <div className="mt-6 text-center" role="status">
            <span className="coral-gradient mx-auto grid size-14 place-items-center rounded-full text-white"><CheckIcon width={26} height={26} /></span>
            <p className="mt-3 font-semibold">Appeal sent</p>
            <p className="mt-1 text-sm text-muted">A moderator will review it. You&apos;ll get a notification with the decision.</p>
            <Link href="/inbox" className="mt-5 inline-block rounded-full bg-surface px-5 py-2.5 text-sm font-semibold">Back to inbox</Link>
          </div>
        ) : removal ? (
          <form className="mt-5" onSubmit={submit}>
            <label className="text-xs font-semibold text-muted" htmlFor="appeal">Tell us why this clip should be restored</label>
            <textarea id="appeal" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 1000))} placeholder="Explain what the clip shows and why it follows the guidelines."
              className="mt-1 h-36 w-full resize-none rounded-xl bg-surface p-3 text-sm outline-none" />
            <div className="flex justify-between text-[11px] text-muted"><span>{message.trim().length < 10 ? "At least 10 characters" : "You can appeal once"}</span><span>{message.length}/1000</span></div>
            {error && <p role="alert" className="mt-2 text-sm text-coral-ink">{error}</p>}
            <button type="submit" disabled={busy || message.trim().length < 10} className="coral-gradient mt-4 h-11 w-full rounded-full text-sm font-semibold text-white disabled:opacity-40">{busy ? "Sending…" : "Send appeal"}</button>
          </form>
        ) : clip.removed && (
          <p className="mt-5 rounded-2xl bg-surface p-4 text-sm text-muted">Your appeal was reviewed and the clip stays removed. This decision is final.</p>
        )}

        <h2 className="mt-8 text-xs font-semibold uppercase tracking-wide text-muted">History</h2>
        <ol className="mt-2 space-y-2 border-l-2 border-line pl-4 text-xs">
          {history(data, id).map((h) => h.kind !== "report" && (
            <li key={`${h.kind}-${h.item.id}`} className="break-words">
              <p className="font-semibold">
                {h.kind === "appeal" ? "You appealed"
                  : h.item.appealId ? (h.item.action === "restore" ? "Appeal approved, clip restored" : "Appeal denied")
                  : h.item.action === "remove" ? "Removed" : h.item.action === "restore" ? "Restored" : "Reports reviewed, no action"}
              </p>
              <p className="text-muted">{h.kind === "appeal" ? h.item.message : h.item.note}</p>
              <p className="text-muted">{when(h.at)}</p>
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}
