"use client";

import { useState } from "react";
import Sheet from "./Sheet";
import Avatar from "./Avatar";
import { HeartIcon, SmileIcon } from "./icons";
import { comments as allComments, creatorById, me, type Clip, type Comment } from "@/lib/mock";
import { compact } from "@/lib/format";

export default function CommentsSheet({ clip, onClose }: { clip: Clip | null; onClose: () => void }) {
  const [added, setAdded] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [liked, setLiked] = useState<Record<string, boolean>>({});

  if (!clip) return null;
  const list = [...added.filter((c) => c.clipId === clip.id), ...allComments.filter((c) => c.clipId === clip.id)];

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setAdded((a) => [{ id: `new-${Date.now()}`, clipId: clip.id, userId: me.id, body, likes: 0, ago: "now" }, ...a]);
    setText("");
  };

  return (
    <Sheet open onClose={onClose} title={`${compact(clip.comments + added.filter((c) => c.clipId === clip.id).length)} comments`}>
      <ul className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-5 pb-4">
        {list.length === 0 && <li className="py-10 text-center text-sm text-muted">No comments yet. Start the conversation.</li>}
        {list.map((c) => {
          const u = creatorById(c.userId);
          const on = !!liked[c.id];
          return (
            <li key={c.id} className="flex gap-3">
              <Avatar user={u} size={34} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-muted">{u.username} · {c.ago}</p>
                <p className="mt-0.5 text-sm">{c.body}</p>
                {c.replies ? <button className="mt-1 text-xs font-semibold text-muted">View {c.replies} replies</button> : null}
              </div>
              <button onClick={() => setLiked((l) => ({ ...l, [c.id]: !on }))} className="flex flex-col items-center text-muted" aria-label="Like comment">
                <HeartIcon width={16} height={16} filled={on} className={on ? "text-coral" : ""} />
                <span className="text-[11px]">{compact(c.likes + (on ? 1 : 0))}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <form
        onSubmit={(e) => { e.preventDefault(); send(); }}
        className="flex items-center gap-2 border-t border-line px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)]"
      >
        <Avatar user={me} size={32} />
        <div className="flex flex-1 items-center rounded-full bg-surface px-4">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a comment..."
            aria-label="Add a comment"
            maxLength={500}
            className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          <SmileIcon width={20} height={20} className="text-muted" />
        </div>
        <button type="submit" disabled={!text.trim()} className="text-sm font-semibold text-coral disabled:opacity-40">Post</button>
      </form>
    </Sheet>
  );
}
