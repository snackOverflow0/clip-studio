"use client";

import { useState } from "react";
import Sheet from "./Sheet";
import { CheckIcon, FlagIcon, ShareIcon, TrashIcon } from "./icons";
import type { Clip } from "@/lib/mock";
import { fileSampleReport, type Reason } from "@/lib/moderation";
import { useAuth } from "@/lib/auth";
import { deleteClip, recordShare, reportClip } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { useMediaQuery } from "@/lib/useMediaQuery";

const REASONS = [
  { id: "spam", label: "Spam or misleading" },
  { id: "harassment", label: "Harassment or bullying" },
  { id: "hate", label: "Hate speech" },
  { id: "violence", label: "Violence or dangerous acts" },
  { id: "nudity", label: "Nudity or sexual content" },
  { id: "misinformation", label: "False information" },
  { id: "copyright", label: "Intellectual property" },
  { id: "other", label: "Something else" },
];

// Share options plus "Report", which walks through choosing a reason. On your own clip it's "Delete".
export default function ShareSheet({ clip, onClose, onDeleted }: { clip: Clip | null; onClose: () => void; onDeleted?: (clipId: string) => void }) {
  const [step, setStep] = useState<"share" | "report" | "done" | "delete">("share");
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false); // shows the link to copy by hand
  const computer = useMediaQuery("(hover: hover) and (pointer: fine)");
  const [error, setError] = useState("");
  const { session, requireAuth } = useAuth();
  const uid = session?.user.id ?? null;
  // Shares and reports are stored for real clips; sample clips (no database) stay local.
  const real = hasSupabase;

  if (!clip) return null;
  const url = typeof window !== "undefined" ? `${window.location.origin}/clip/${clip.id}` : `/clip/${clip.id}`;
  const own = real && !!uid && clip.creatorId === uid;
  const close = () => { setStep("share"); setError(""); setReason(null); setDetails(""); setCopied(false); setCopyFailed(false); onClose(); };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true); setCopyFailed(false);
      if (real) recordShare(clip.id, uid, "link").catch(() => {});
    } catch { setCopied(false); setCopyFailed(true); }
  };
  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Clip Studio", text: clip.caption, url });
        if (real) recordShare(clip.id, uid, "native").catch(() => {});
      } catch { /* cancelled */ }
    } else {
      copy();
    }
  };

  const facebook = () => {
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, "_blank", "noopener,width=640,height=640");
    if (real) recordShare(clip.id, uid, "other").catch(() => {});
  };

  const remove = async () => {
    if (!uid) return;
    setDeleting(true); setError("");
    try { await deleteClip(clip.id, uid); close(); onDeleted?.(clip.id); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't delete the clip. Try again."); }
    finally { setDeleting(false); }
  };

  return (
    <Sheet open onClose={close} title={step === "share" ? "Share to" : step === "delete" ? "Delete this clip?" : step === "report" ? "Report clip" : "Thanks for letting us know"} height="80%">
      {step === "share" && (
        <div className="px-5 pb-[max(env(safe-area-inset-bottom),20px)]">
          <div className="grid grid-cols-4 gap-3">
            <ShareTile label={copied ? "Copied" : "Copy link"} onClick={copy} color="bg-dark-gray">{copied ? <CheckIcon /> : <span className="text-lg">🔗</span>}</ShareTile>
            <ShareTile label="Share" onClick={nativeShare} color="coral-gradient"><ShareIcon filled strokeWidth={0} /></ShareTile>
            {/* Messenger is in a phone's own share menu. Computers have no page to share to it. */}
            {!computer && <ShareTile label="Messenger" onClick={nativeShare} color="bg-[#0a7cff]"><span className="text-lg">💬</span></ShareTile>}
            <ShareTile label="Facebook" onClick={facebook} color="bg-[#1877f2]"><span className="text-lg font-bold">f</span></ShareTile>
          </div>
          {copyFailed && (
            <label className="mt-4 block text-sm">
              Couldn&apos;t copy the link. Copy it from here:
              <input readOnly value={url} onFocus={(e) => e.target.select()} className="input mt-1.5" />
            </label>
          )}
          {!own ? (
            <button
              onClick={() => setStep("report")}
              className="mt-6 flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left text-sm font-medium"
            >
              <FlagIcon width={18} height={18} className="text-coral-ink" /> Report this clip
            </button>
          ) : !clip.removed && ( // a removed clip stays, with its reports and appeal, for the moderators
            <button
              onClick={() => setStep("delete")}
              className="mt-6 flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left text-sm font-medium"
            >
              <TrashIcon width={18} height={18} className="text-coral-ink" /> Delete this clip
            </button>
          )}
        </div>
      )}

      {step === "report" && (
        <div className="flex flex-col overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),20px)]">
          <p className="text-sm text-muted">Why are you reporting this clip? Reports are anonymous to the creator.</p>
          <div className="mt-3 space-y-1">
            {REASONS.map((r) => (
              <label key={r.id} className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm ${reason === r.id ? "bg-coral/10 text-coral-ink" : "hover:bg-surface"}`}>
                {r.label}
                <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="accent-[#ff5b64]" />
              </label>
            ))}
          </div>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Add details (optional)"
            maxLength={500}
            className="mt-3 h-20 resize-none rounded-xl bg-surface p-3 text-sm outline-none placeholder:text-muted"
          />
          <button
            disabled={!reason}
            onClick={() => {
              if (!reason) return;
              if (!real) { fileSampleReport(clip.id, reason as Reason, details.trim()); setStep("done"); return; }
              requireAuth(async () => {
                if (!uid) return;
                setError("");
                try { await reportClip(clip.id, uid, reason, details.trim()); setStep("done"); }
                catch (e) { setError(e instanceof Error ? e.message : "Couldn't send the report."); }
              });
            }}
            className="coral-gradient mt-4 h-11 rounded-full text-sm font-semibold text-white disabled:opacity-40"
          >
            Submit report
          </button>
          {error && <p role="alert" className="mt-2 text-sm text-coral-ink">{error}</p>}
        </div>
      )}

      {step === "delete" && (
        <div className="px-5 pb-[max(env(safe-area-inset-bottom),20px)]">
          <p className="text-sm text-muted">The video, its likes, comments and views are deleted for good. This can&apos;t be undone.</p>
          <button onClick={remove} disabled={deleting} className="mt-4 h-11 w-full rounded-full bg-coral-fill text-sm font-semibold text-white hover:bg-coral-fill-hover disabled:opacity-40">{deleting ? "Deleting…" : "Delete clip"}</button>
          <button onClick={() => { setStep("share"); setError(""); }} disabled={deleting} className="mt-2 h-11 w-full rounded-full bg-surface text-sm font-semibold">Keep it</button>
          {error && <p role="alert" className="mt-2 text-sm text-coral-ink">{error}</p>}
        </div>
      )}

      {step === "done" && (
        <div className="px-5 pb-8 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-coral/10 text-coral-ink"><CheckIcon width={28} height={28} /></span>
          <p className="mt-3 text-sm text-muted">A moderator will review this clip. The creator won&apos;t know who reported it.</p>
          <button onClick={close} className="mt-5 h-11 w-full rounded-full bg-surface text-sm font-semibold">Done</button>
        </div>
      )}
    </Sheet>
  );
}

function ShareTile({ children, label, onClick, color }: { children: React.ReactNode; label: string; onClick: () => void; color: string }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 text-xs">
      <span className={`grid size-14 place-items-center rounded-full text-white ${color}`}>{children}</span>
      {label}
    </button>
  );
}
