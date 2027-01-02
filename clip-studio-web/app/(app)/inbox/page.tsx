"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import Avatar from "@/components/Avatar";
import Loading from "@/components/Loading";
import LoadError from "@/components/LoadError";
import UnreadBadge from "@/components/UnreadBadge";
import { ChevronRightIcon, CommentIcon, HeartIcon, MailIcon, ShieldIcon, UserIcon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { fetchNotifications, markNotificationsRead, setFollowing, type Activity } from "@/lib/data";
import { countUnread } from "@/lib/messages";
import { clipById, creatorById, notifications as samples } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { refreshUnread } from "@/lib/useUnread";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "like", label: "Likes" },
  { id: "comment", label: "Comments" },
  { id: "follow", label: "Followers" },
  { id: "moderation", label: "Moderation" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

const text: Record<string, string> = {
  like: "liked your clip.",
  comment: "commented:",
  reply: "replied:",
  follow: "started following you.",
  mention: "mentioned you:",
  clip_removed: "Your clip was removed.",
  clip_restored: "Your clip is back.",
  appeal_decided: "Appeal update:",
};

const isSystem = (t: string) => ["clip_removed", "clip_restored", "appeal_decided"].includes(t);

const sampleClip = (n: (typeof samples)[number]) => {
  const clip = n.clipId ? clipById(n.clipId) : undefined;
  return clip && { ...clip, removed: n.type === "clip_removed" };
};

// Inbox: your real notifications (likes, comments, follows, mentions, moderation decisions).
export default function InboxPage() {
  const { session, ready, openLogin } = useAuth();
  const uid = session?.user.id ?? null;
  const [filter, setFilter] = useState<Filter>("all");
  const [readAll, setReadAll] = useState(false);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});

  // null when it couldn't be loaded.
  const [attempt, setAttempt] = useState(0);
  const all = useLoad(`inbox:${uid ?? "none"}:${ready}:${attempt}`, async (): Promise<Activity[] | null> => {
    if (!hasSupabase) {
      return samples.map((n) => ({ id: n.id, type: n.type, body: n.body ?? "", ago: n.ago, unread: !!n.unread, actor: creatorById(n.actorId), clip: sampleClip(n) }));
    }
    return uid ? fetchNotifications(uid).catch(() => null) : [];
  });

  const unread = useLoad(`unread:${uid ?? "none"}`, () => (uid ? countUnread(uid) : Promise.resolve(0))) ?? 0;

  const list = (all ?? []).filter((n) =>
    filter === "all" ? true
      : filter === "moderation" ? isSystem(n.type)
      : filter === "comment" ? ["comment", "reply", "mention"].includes(n.type)
      : n.type === filter
  );

  const markRead = () => {
    setReadAll(true);
    if (uid) markNotificationsRead(uid).then(() => refreshUnread(uid)).catch(() => {});
  };

  const followBack = (actorId: string) => {
    if (!uid) return;
    setFollowed((f) => ({ ...f, [actorId]: true }));
    setFollowing(uid, actorId, true).catch(() => setFollowed((f) => ({ ...f, [actorId]: false })));
  };

  if (hasSupabase && ready && !session) {
    return (
      <>
        <PageHeader title="Inbox" />
        <main className="grid flex-1 place-items-center px-8 text-center">
          <div>
            <h1 className="text-lg font-bold">Log in to see your inbox</h1>
            <p className="mt-1 text-sm text-muted">Likes, comments and new followers show up here.</p>
            <button onClick={() => openLogin()} className="mt-5 rounded-lg bg-coral-fill px-8 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Log in</button>
          </div>
        </main>
        <BottomNav />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Inbox" right={<button onClick={markRead} className="text-xs font-semibold text-coral-ink">Read all</button>} />
      <Link href="/messages" className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3 hover:bg-surface">
        <span className="grid size-11 place-items-center rounded-full bg-surface"><MailIcon width={20} height={20} /></span>
        <span className="flex-1 text-[15px] font-semibold">Messages</span>
        <UnreadBadge count={unread} />
        <ChevronRightIcon width={18} height={18} className="text-muted" />
      </Link>
      <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 py-3">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ${filter === f.id ? "bg-fg text-bg" : "bg-surface text-muted"}`}>
            {f.label}
          </button>
        ))}
      </div>
      <main className="no-scrollbar flex-1 overflow-y-auto pb-4 lg:mx-auto lg:w-full lg:max-w-3xl">
        {all === undefined ? <Loading /> : all === null ? <LoadError what="your notifications" onRetry={() => setAttempt((n) => n + 1)} /> : list.length === 0 && (
          <p className="px-8 py-16 text-center text-sm text-muted">Nothing here yet. When people like, comment on or follow you, it shows up here.</p>
        )}
        <ul>
          {list.map((n) => {
            const actor = n.actor;
            const clip = n.clip;
            const system = isSystem(n.type);
            const talk = !!clip && !clip.removed && ["comment", "reply", "mention"].includes(n.type);
            const open = `/clip/${clip?.id}${talk ? "?comments" : ""}`;
            const follows = !!actor && (followed[actor.id] ?? !!n.followed);
            const Badge = n.type === "like" ? HeartIcon : n.type === "follow" ? UserIcon : system ? ShieldIcon : CommentIcon;
            return (
              <li key={n.id} className={`flex items-center gap-3 px-4 py-3 ${n.unread && !readAll ? "bg-coral/5" : ""}`}>
                <div className="relative">
                  {system || !actor ? (
                    <span className="coral-gradient grid size-11 place-items-center rounded-full text-white"><ShieldIcon width={20} height={20} /></span>
                  ) : (
                    <Link href={`/u/${actor.username}`}><Avatar user={actor} size={44} /></Link>
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-bg bg-coral-fill text-white">
                    <Badge width={10} height={10} filled strokeWidth={0} />
                  </span>
                </div>
                <p className="min-w-0 flex-1 text-sm">
                  {!system && actor && <Link href={`/u/${actor.username}`} className="font-semibold">{actor.username} </Link>}
                  <span className={system ? "font-semibold" : ""}>{text[n.type] ?? ""}</span>
                  {n.body && <span className="text-muted"> {n.body}</span>}
                  <span className="text-xs text-muted"> · {n.ago}</span>
                  {talk && <Link href={open} className="ml-1 font-semibold text-coral-ink">{n.type === "reply" ? "See reply" : "See comment"}</Link>}
                </p>
                {n.type === "clip_removed" && clip?.removed ? (
                  <Link href={`/appeal/${clip.id}`} className="rounded-lg bg-coral-fill px-3 py-1.5 text-xs font-semibold text-white">Appeal</Link>
                ) : clip ? (
                  <Link href={open} aria-label="Open clip" className="block h-14 w-11 shrink-0 overflow-hidden rounded-md"
                    style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 45%), hsl(${(clip.hue + 50) % 360} 55% 18%))` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {clip.posterUrl && <img src={clip.posterUrl} alt="" className="h-full w-full object-cover" />}
                  </Link>
                ) : n.type === "follow" && actor ? (
                  <button onClick={() => followBack(actor.id)} disabled={follows}
                    className="rounded-lg bg-coral-fill px-3 py-1.5 text-xs font-semibold text-white disabled:bg-surface disabled:text-fg">
                    {follows ? "Following" : "Follow back"}
                  </button>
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
