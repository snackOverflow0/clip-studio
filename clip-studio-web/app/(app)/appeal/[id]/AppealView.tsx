"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import { CheckIcon, ShieldIcon } from "@/components/icons";
import { clipById, me } from "@/lib/mock";
import { fileAppeal, history, state, when } from "@/lib/moderation";

// Creators appeal a removal. The appeal goes to the moderators' Appeals tab.
export default function AppealView() {
  const { id } = useParams<{ id: string }>();
  const clip = clipById(id ?? "");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const removal = clip ? [...state.actions].reverse().find((a) => a.clipId === clip.id && a.action === "remove") : undefined;
  const existing = clip ? state.appeals.find((a) => a.clipId === clip.id && a.status === "pending") : undefined;

  if (!clip || !removal) {
    return (
      <>
        <PageHeader title="Appeal" back />
        <p className="px-8 py-16 text-center text-sm text-muted">There&apos;s no removal to appeal for this clip.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Appeal a decision" back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 py-5">
        <div className="rounded-2xl bg-surface p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><ShieldIcon width={18} height={18} className="text-coral-ink" /> Your clip was removed</p>
          <p className="mt-1 line-clamp-2 text-xs text-muted">{clip.caption}</p>
          <p className="mt-3 text-sm"><span className="font-semibold">Reason:</span> {removal.note}</p>
          <p className="text-xs text-muted">{when(removal.at)}</p>
        </div>

        {sent || existing ? (
          <div className="mt-6 text-center">
            <span className="coral-gradient mx-auto grid size-14 place-items-center rounded-full text-white"><CheckIcon width={26} height={26} /></span>
            <p className="mt-3 font-semibold">Appeal sent</p>
            <p className="mt-1 text-sm text-muted">A moderator will review it. You&apos;ll get a notification with the decision.</p>
            <Link href="/inbox" className="mt-5 inline-block rounded-full bg-surface px-5 py-2.5 text-sm font-semibold">Back to inbox</Link>
          </div>
        ) : (
          <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (message.trim().length >= 10 && fileAppeal(clip.id, me.id, message.trim())) setSent(true); }}>
            <label className="text-xs font-semibold text-muted" htmlFor="appeal">Tell us why this clip should be restored</label>
            <textarea id="appeal" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 1000))} placeholder="Explain what the clip shows and why it follows the guidelines."
              className="mt-1 h-36 w-full resize-none rounded-xl bg-surface p-3 text-sm outline-none" />
            <div className="flex justify-between text-[11px] text-muted"><span>{message.trim().length < 10 ? "At least 10 characters" : "Looks good"}</span><span>{message.length}/1000</span></div>
            <button type="submit" disabled={message.trim().length < 10} className="coral-gradient mt-4 h-11 w-full rounded-full text-sm font-semibold text-white disabled:opacity-40">Send appeal</button>
          </form>
        )}

        <h2 className="mt-8 text-xs font-semibold uppercase tracking-wide text-muted">History</h2>
        <ol className="mt-2 space-y-2 border-l-2 border-line pl-4 text-xs">
          {history(clip.id).filter((h) => h.kind !== "report").map((h) => (
            <li key={`${h.kind}-${h.item.id}`}>
              <p className="font-semibold">{h.kind === "action" ? (h.item.action === "remove" ? "Removed" : h.item.action === "restore" ? "Restored" : "Reviewed") : `Appeal ${h.kind === "appeal" ? h.item.status : ""}`}</p>
              <p className="text-muted">{when(h.at)}</p>
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}
