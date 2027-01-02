"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import Avatar from "./Avatar";
import LoadError from "./LoadError";
import { HeartIcon, SmileIcon, XIcon } from "./icons";
import { useAuth } from "@/lib/auth";
import { addComment, deleteComment, fetchCommentLikes, fetchComments, setCommentLiked } from "@/lib/data";
import { comments as sampleComments, creatorById, type Clip, type Comment } from "@/lib/mock";
import { captionParts, compact } from "@/lib/format";
import { useDialogFocus } from "@/lib/useDialogFocus";

// Comments: a bottom sheet on phones, a panel on the right on computers.
// `live` means the clip is real (from Supabase), so comments load from and post to the database.
// `docked` (computers, on the feed) puts the panel beside the player instead of over it,
// the way the big short-video sites do, so the clip keeps playing while you read.
export default function CommentsSheet({
  clip, live = false, docked = false, onClose, onCount,
}: { clip: Clip | null; live?: boolean; docked?: boolean; onClose: () => void; onCount?: (clipId: string, change: number) => void }) {
  const { session, user, role, requireAuth } = useAuth();
  const [list, setList] = useState<Comment[] | null>(null);
  const [failed, setFailed] = useState(false); // the comments couldn't be loaded
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState("");
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [likedBefore, setLikedBefore] = useState<Set<string>>(new Set()); // your likes already counted in c.likes
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({}); // comments whose replies are all shown
  const [deleting, setDeleting] = useState<string | null>(null); // the comment being asked about
  const input = useRef<HTMLInputElement>(null);
  const dialog = useDialogFocus<HTMLElement>(!!clip && !docked);

  // Parents key this component by clip id, so the list starts empty (spinner) for each clip.
  // Only the id matters here: the clip object also changes with every like and comment.
  const clipId = clip?.id;
  useEffect(() => {
    if (!clipId) return;
    let cancelled = false;
    const load = live ? fetchComments(clipId).then((c) => c ?? []) : Promise.resolve(sampleComments.filter((c) => c.clipId === clipId));
    load.then(async (c) => {
      if (cancelled) return;
      setList(c);
      if (live && session) {
        const mine = await fetchCommentLikes(session.user.id, c.map((x) => x.id));
        if (!cancelled) { setLikedBefore(mine); setLiked(Object.fromEntries([...mine].map((id) => [id, true]))); }
      }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [clipId, live, session, attempt]);

  useEffect(() => {
    if (!clip) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clip, onClose]);

  if (!clip) return null;
  const closed = clip.allowComments === false;

  // Replies sit under the comment that started the thread, however deep they go.
  const byId = new Map((list ?? []).map((c) => [c.id, c]));
  const rootOf = (c: Comment) => {
    let root = c;
    while (root.parentId && byId.has(root.parentId)) root = byId.get(root.parentId)!;
    return root;
  };
  const threads = (list ?? []).filter((c) => !c.parentId);
  const replies = new Map<string, Comment[]>();
  for (const c of list ?? []) if (c.parentId) replies.set(rootOf(c).id, [...(replies.get(rootOf(c).id) ?? []), c]);
  const authorOf = (c: Comment) => c.user ?? creatorById(c.userId);

  const startReply = (c: Comment) => requireAuth(() => { setReplyTo(c); setError(""); input.current?.focus(); });

  const send = () => requireAuth(async () => {
    const body = text.trim();
    if (!body || !user || !session) return;
    setBusy(true); setError("");
    try {
      const id = live ? await addComment(clip.id, session.user.id, body, replyTo?.id) : `new-${Date.now()}`;
      const added: Comment = { id, clipId: clip.id, userId: user.id, user, parentId: replyTo?.id ?? null, body, likes: 0, ago: "now" };
      setList((l) => replyTo ? [...(l ?? []), added] : [added, ...(l ?? [])]);
      if (replyTo) setOpen((o) => ({ ...o, [rootOf(replyTo).id]: true }));
      setText(""); setReplyTo(null);
      onCount?.(clip.id, 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post your comment.");
    } finally { setBusy(false); }
  });

  const canDelete = (c: Comment) => live && !!session && (c.userId === session.user.id || clip.creatorId === session.user.id || role !== "user");

  const remove = async (c: Comment) => {
    setBusy(true); setError("");
    try {
      await deleteComment(c.id);
      // Its replies go with it, however deep they are.
      const gone = new Set([c.id]);
      const all = list ?? [];
      for (let before = 0; before !== gone.size;) {
        before = gone.size;
        for (const x of all) if (x.parentId && gone.has(x.parentId)) gone.add(x.id);
      }
      setList((l) => (l ?? []).filter((x) => !gone.has(x.id)));
      if (replyTo && gone.has(replyTo.id)) setReplyTo(null);
      onCount?.(clip.id, -gone.size);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete the comment. Try again.");
    } finally { setBusy(false); setDeleting(null); }
  };

  const row = (c: Comment, size: number, answers?: Comment) => {
    const u = authorOf(c);
    const on = !!liked[c.id];
    const count = c.likes + (on ? 1 : 0) - (likedBefore.has(c.id) ? 1 : 0);
    return (
      <div className="flex gap-3">
        <Link href={`/u/${u.username}`} aria-hidden tabIndex={-1} className="shrink-0 self-start"><Avatar user={u} size={size} /></Link>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-muted"><Link href={`/u/${u.username}`} className="hover:underline">{u.username}</Link></p>
          <p className="mt-0.5 break-words text-sm leading-snug">
            {answers && <span className="font-semibold text-muted">@{authorOf(answers).username} </span>}
            {captionParts(c.body).map((p, i) => p.kind === "mention"
              ? <Link key={i} href={`/u/${p.text.slice(1).toLowerCase()}`} className="font-semibold hover:underline">{p.text}</Link>
              : <Fragment key={i}>{p.text}</Fragment>)}
          </p>
          <p className="mt-1 text-xs text-muted">
            {c.ago}
            {!closed && <> · <button onClick={() => startReply(c)} aria-label={`Reply to ${u.username}`} className="-my-2 py-2 font-semibold">Reply</button></>}
            {canDelete(c) && (deleting === c.id ? (
              <> · <button onClick={() => remove(c)} disabled={busy} className="-my-2 py-2 font-semibold text-coral-ink disabled:opacity-40">Delete for good</button>
                {" "}· <button onClick={() => setDeleting(null)} disabled={busy} className="-my-2 py-2 font-semibold">Keep</button></>
            ) : <> · <button onClick={() => setDeleting(c.id)} aria-label={`Delete comment by ${u.username}`} className="-my-2 py-2 font-semibold">Delete</button></>)}
          </p>
        </div>
        <button onClick={() => requireAuth(() => {
          setLiked((l) => ({ ...l, [c.id]: !on }));
          if (live && session) setCommentLiked(session.user.id, c.id, !on).catch(() => setLiked((l) => ({ ...l, [c.id]: on })));
        })} className="flex flex-col items-center text-muted" aria-label={on ? "Unlike comment" : "Like comment"} aria-pressed={on}>
          <HeartIcon width={16} height={16} filled={on} className={on ? "text-coral-ink" : ""} />
          <span className="text-[11px]">{compact(Math.max(0, count))}</span>
        </button>
      </div>
    );
  };

  const body = (
      <>
        {!docked && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-light-gray/60 lg:hidden" />}
        <header className="flex items-center justify-between px-5 pb-2 pt-3 lg:pt-5">
          <h2 className="text-[15px] font-bold">Comments <span className="font-semibold text-muted">{compact(clip.comments)}</span></h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-muted hover:bg-surface"><XIcon width={20} height={20} /></button>
        </header>

        <ul className="no-scrollbar min-h-40 flex-1 space-y-5 overflow-y-auto px-5 pb-4 pt-2">
          {list === null && failed && <li><LoadError what="the comments" onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} /></li>}
          {list === null && !failed && <li className="py-10 text-center"><span className="inline-block size-6 animate-spin rounded-full border-2 border-coral border-t-transparent" /></li>}
          {list?.length === 0 && <li className="py-10 text-center text-sm text-muted">{closed ? "Comments are turned off." : "No comments yet. Start the conversation."}</li>}
          {threads.map((c) => {
            const under = replies.get(c.id) ?? [];
            const shown = open[c.id] ? under : under.slice(0, 1);
            return (
              <li key={c.id}>
                {row(c, 36)}
                {under.length > 0 && (
                  <ul className="mt-4 space-y-4 pl-12">
                    {shown.map((r) => <li key={r.id}>{row(r, 28, r.parentId !== c.id ? byId.get(r.parentId!) : undefined)}</li>)}
                    {under.length > 1 && (
                      <li>
                        <button onClick={() => setOpen((o) => ({ ...o, [c.id]: !o[c.id] }))} aria-expanded={!!open[c.id]} className="py-1 text-xs font-semibold text-muted">
                          {open[c.id] ? "Hide replies" : `View ${under.length - 1} more ${under.length === 2 ? "reply" : "replies"}`}
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        {error && <p className="px-5 pb-2 text-xs text-coral-ink">{error}</p>}
        {!closed && replyTo && (
          <div className="flex items-center justify-between border-t border-line px-5 py-1.5 text-xs text-muted">
            <span className="min-w-0 truncate">Replying to <span className="font-semibold text-fg">{authorOf(replyTo).username}</span></span>
            <button onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="-mr-2 rounded-full p-2"><XIcon width={14} height={14} /></button>
          </div>
        )}
        {closed ? null : session && user ? (
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className={`flex items-center gap-2 ${replyTo ? "" : "border-t border-line"} px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)]`}>
            <Avatar user={user} size={32} />
            <div className="flex flex-1 items-center rounded-full bg-surface px-4">
              <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={replyTo ? "Add a reply..." : "Add a comment..."} aria-label={replyTo ? "Add a reply" : "Add a comment"} maxLength={500}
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
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Comments"
        className="sheet-up relative flex max-h-[72%] outline-none flex-col rounded-t-3xl bg-bg text-fg shadow-2xl lg:h-full lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-l lg:border-line"
      >
        {body}
      </section>
    </div>
  );
}
