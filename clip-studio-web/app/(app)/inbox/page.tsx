"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import Avatar from "@/components/Avatar";
import { CommentIcon, HeartIcon, ShieldIcon, UserIcon } from "@/components/icons";
import { creatorById, clipById, notifications, type Notification } from "@/lib/mock";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "like", label: "Likes" },
  { id: "comment", label: "Comments" },
  { id: "follow", label: "Followers" },
  { id: "moderation", label: "Moderation" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

const text: Record<Notification["type"], string> = {
  like: "liked your clip.",
  comment: "commented:",
  follow: "started following you.",
  mention: "mentioned you:",
  clip_removed: "Your clip was removed.",
  appeal_decided: "Appeal update:",
};

// Inbox: in-app notifications for likes, comments, follows, mentions and moderation decisions.
export default function InboxPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [read, setRead] = useState(false);
  const list = notifications.filter((n) =>
    filter === "all" ? true
      : filter === "moderation" ? n.type === "clip_removed" || n.type === "appeal_decided"
      : filter === "comment" ? n.type === "comment" || n.type === "mention"
      : n.type === filter
  );

  return (
    <>
      <PageHeader title="Inbox" right={<button onClick={() => setRead(true)} className="text-xs font-semibold text-coral-ink">Read all</button>} />
      <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 py-3">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ${filter === f.id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>
            {f.label}
          </button>
        ))}
      </div>
      <main className="no-scrollbar flex-1 overflow-y-auto lg:mx-auto lg:w-full lg:max-w-3xl pb-4">
        {list.length === 0 && <p className="px-8 py-16 text-center text-sm text-muted">Nothing here yet.</p>}
        <ul>
          {list.map((n) => {
            const actor = creatorById(n.actorId);
            const clip = n.clipId ? clipById(n.clipId) : undefined;
            const system = n.type === "clip_removed" || n.type === "appeal_decided";
            const Badge = n.type === "like" ? HeartIcon : n.type === "follow" ? UserIcon : system ? ShieldIcon : CommentIcon;
            return (
              <li key={n.id} className={`flex items-center gap-3 px-4 py-3 ${n.unread && !read ? "bg-coral/5" : ""}`}>
                <div className="relative">
                  {system ? (
                    <span className="coral-gradient grid size-11 place-items-center rounded-full text-white"><ShieldIcon width={20} height={20} /></span>
                  ) : (
                    <Link href={`/u/${actor.username}`}><Avatar user={actor} size={44} /></Link>
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-bg bg-coral-fill text-white">
                    <Badge width={10} height={10} filled strokeWidth={0} />
                  </span>
                </div>
                <p className="min-w-0 flex-1 text-sm">
                  {!system && <Link href={`/u/${actor.username}`} className="font-semibold">{actor.username} </Link>}
                  <span className={system ? "font-semibold" : ""}>{text[n.type]}</span>
                  {n.body && <span className="text-muted"> {n.body}</span>}
                  <span className="text-xs text-muted"> · {n.ago}</span>
                </p>
                {n.type === "clip_removed" && clip ? (
                  <Link href={`/appeal/${clip.id}`} className="rounded-lg bg-coral-fill px-3 py-1.5 text-xs font-semibold text-white">Appeal</Link>
                ) : clip ? (
                  <Link href={`/clip/${clip.id}`} className="block h-14 w-11 shrink-0 rounded-md"
                    style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 45%), hsl(${(clip.hue + 50) % 360} 55% 18%))` }} aria-label="Open clip" />
                ) : n.type === "follow" ? (
                  <button className="rounded-lg bg-coral-fill px-3 py-1.5 text-xs font-semibold text-white">Follow back</button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </main>
      <BottomNav />
    </>
  );
}
