"use client";

import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import { HeartIcon, SmileIcon, XIcon } from "./icons";
import { useAuth } from "@/lib/auth";
import { addComment, fetchCommentLikes, fetchComments, setCommentLiked } from "@/lib/data";
import { comments as sampleComments, creatorById, type Clip, type Comment } from "@/lib/mock";
import { compact } from "@/lib/format";

// Comments: a bottom sheet on phones, a panel on the right on computers.
// `live` means the clip is real (from Supabase), so comments load from and post to the database.
// `docked` (computers, on the feed) puts the panel beside the player instead of over it,
// the way the big short-video sites do, so the clip keeps playing while you read.
export default function CommentsSheet({
  clip, live = false, docked = false, onClose, onPosted,
}: { clip: Clip | null; live?: boolean; docked?: boolean; onClose: () => void; onPosted?: (clipId: string) => void }) {
  const { session, user, requireAuth } = useAuth();
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [likedBefore, setLikedBefore] = useState<Set<string>>(new Set()); // your likes already counted in c.likes
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Parents key this component by clip id, so the list starts empty (spinner) for each clip.
  useEffect(() => {
    if (!clip) return;
    let cancelled = false;
    const load = live ? fetchComments(clip.id).then((c) => c ?? []) : Promise.resolve(sampleComments.filter((c) => c.clipId === clip.id));
    load.then(async (c) => {
      if (cancelled) return;
      setList(c);
      if (live && session) {
        const mine = await fetchCommentLikes(session.user.id, c.map((x) => x.id));
        if (!cancelled) { setLikedBefore(mine); setLiked(Object.fromEntries([...mine].map((id) => [id, true]))); }
      }
    });
    return () => { cancelled = true; };
  }, [clip, live, session]);

  useEffect(() => {
    if (!clip) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clip, onClose]);

  if (!clip) return null;
  const closed = clip.allowComments === false;

  const send = () => requireAuth(async () => {
    const body = text.trim();
    if (!body || !user || !session) return;
    setBusy(true); setError("");
    try {
      if (live) await addComment(clip.id, session.user.id, body);
      setList((l) => [{ id: `new-${Date.now()}`, clipId: clip.id, userId: user.id, user, body, likes: 0, ago: "now" }, ...(l ?? [])]);
      setText("");
      onPosted?.(clip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post your comment.");
    } finally { setBusy(false); }
  });

  const body = (
      <>
        {!docked && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-light-gray/60 lg:hidden" />}
        <header className="flex items-center justify-between px-5 pb-2 pt-3 lg:pt-5">
          <h2 className="text-[15px] font-bold">Comments <span className="font-semibold text-muted">{compact(clip.comments)}</span></h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-muted hover:bg-surface"><XIcon width={20} height={20} /></button>
        </header>

        <ul className="no-scrollbar min-h-40 flex-1 space-y-5 overflow-y-auto px-5 pb-4 pt-2">
          {list === null && <li className="py-10 text-center"><span className="inline-block size-6 animate-spin rounded-full border-2 border-coral border-t-transparent" /></li>}
          {list?.length === 0 && <li className="py-10 text-center text-sm text-muted">{closed ? "Comments are turned off." : "No comments yet. Start the conversation."}</li>}
          {list?.map((c) => {
            const u = c.user ?? creatorById(c.userId);
            const on = !!liked[c.id];
            const count = c.likes + (on ? 1 : 0) - (likedBefore.has(c.id) ? 1 : 0);
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar user={u} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-muted">{u.username}</p>
                  <p className="mt-0.5 text-sm leading-snug">{c.body}</p>
                  <p className="mt-1 text-xs text-muted">{c.ago} · <button className="font-semibold">Reply</button></p>
                </div>
                <button onClick={() => requireAuth(() => {
                  setLiked((l) => ({ ...l, [c.id]: !on }));
                  if (live && session) setCommentLiked(session.user.id, c.id, !on).catch(() => setLiked((l) => ({ ...l, [c.id]: on })));
                })} className="flex flex-col items-center text-muted" aria-label={on ? "Unlike comment" : "Like comment"} aria-pressed={on}>
                  <HeartIcon width={16} height={16} filled={on} className={on ? "text-coral-ink" : ""} />
                  <span className="text-[11px]">{compact(Math.max(0, count))}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {error && <p className="px-5 pb-2 text-xs text-coral-ink">{error}</p>}
        {closed ? null : session && user ? (
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 border-t border-line px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)]">
            <Avatar user={user} size={32} />
            <div className="flex flex-1 items-center rounded-full bg-surface px-4">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment..." aria-label="Add a comment" maxLength={500}
                className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
              <SmileIcon width={20} height={20} className="text-muted" />
            </div>
            <button type="submit" disabled={!text.trim() || busy} className="text-sm font-bold text-coral-ink disabled:opacity-40">Post</button>
          </form>
        ) : (
          <button onClick={() => requireAuth(() => {})} className="border-t border-line px-5 py-4 text-left text-sm font-semibold text-coral-ink pb-[max(env(safe-area-inset-bottom),16px)]">
            Log in to comment
          </button>
        )}
      </>
  );

  if (docked) {
    return (
      <aside aria-label="Comments" className="slide-in-right flex h-full w-[380px] shrink-0 flex-col border-l border-line bg-bg text-fg xl:w-[420px]">
        {body}
      </aside>
    );
  }

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end lg:flex-row lg:justify-end">
      <button aria-label="Close comments" onClick={onClose} className="fade-in absolute inset-0 bg-black/45 lg:bg-black/20" />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Comments"
        className="sheet-up relative flex max-h-[72%] flex-col rounded-t-3xl bg-bg text-fg shadow-2xl lg:h-full lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-l lg:border-line"
      >
        {body}
      </section>
    </div>
  );
}
