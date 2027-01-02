"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import ClipTile from "./ClipTile";
import Loading from "./Loading";
import LoadError from "./LoadError";
import { BookmarkIcon, ChartIcon, HeartIcon, LinkIcon, VerifiedIcon, VideoIcon } from "./icons";
import { clips, clipsByCreator, type Clip, type Creator } from "@/lib/mock";
import { useAuth } from "@/lib/auth";
import { fetchCollection, setFollowing as saveFollow } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { compact } from "@/lib/format";

type Tab = "clips" | "saved" | "liked";
type Sort = "latest" | "popular" | "oldest";

// Profile layout shared by "my profile" and other creators' pages.
// `realClips` is set for profiles loaded from Supabase; sample profiles use the sample clips.
export default function ProfileView({ user, isMe = false, realClips }: { user: Creator; isMe?: boolean; realClips?: Clip[] }) {
  const { session, role, requireAuth, signOut } = useAuth();
  const router = useRouter();
  const live = realClips !== undefined;
  const [tab, setTab] = useState<Tab>("clips");
  const [sort, setSort] = useState<Sort>("latest");
  const [copied, setCopied] = useState(false);
  const [following, setFollowing] = useState(false);
  const [wasFollowing, setWasFollowing] = useState(false);

  // Is the signed-in user already following this profile?
  useEffect(() => {
    if (!live || isMe || !session || !supabase) return;
    let cancelled = false;
    supabase.from("follows").select("following_id").eq("follower_id", session.user.id).eq("following_id", user.id).maybeSingle()
      .then(({ data }) => { if (!cancelled) { setFollowing(!!data); setWasFollowing(!!data); } });
    return () => { cancelled = true; setFollowing(false); setWasFollowing(false); }; // for when you log out
  }, [live, isMe, session, user.id]);

  const toggleFollow = () => requireAuth(() => {
    const next = !following;
    setFollowing(next);
    if (live && session) saveFollow(session.user.id, user.id, next).catch(() => setFollowing(!next));
  });

  // Favorites or Liked, whichever tab is open. `list` is null when it couldn't be loaded.
  const [collection, setCollection] = useState<{ tab: Tab; list: Clip[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!live || !isMe || !session || tab === "clips") return;
    let cancelled = false;
    fetchCollection(session.user.id, tab === "saved" ? "saves" : "likes").catch(() => null)
      .then((l) => { if (!cancelled) setCollection({ tab, list: l }); });
    return () => { cancelled = true; };
  }, [live, isMe, session, tab, attempt]);
  const loaded = !live || tab === "clips" || collection?.tab === tab;

  // Moderators can load other people's removed clips too; those belong in Moderation, not here.
  const own = (realClips ?? clipsByCreator(user.id)).filter((c) => isMe || !c.removed);
  const sorted = [...own].sort((a, b) =>
    sort === "popular" ? b.views - a.views : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
  const list = tab === "clips" ? sorted : live ? collection?.list ?? [] : tab === "saved" ? clips.slice(0, 3) : clips.slice(2, 5);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/u/${user.username}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard blocked */ }
  };

  const stats: [number, string][] = [
    [user.following, "Following"],
    [user.followers + (following ? 1 : 0) - (wasFollowing ? 1 : 0), "Followers"],
    [user.likes, "Likes"],
  ];

  return (
    <div className="no-scrollbar flex-1 overflow-y-auto pb-6">
      {/* Header: centred on phones; photo on the left and details beside it on computers */}
      <section className="flex flex-col items-center px-6 pt-6 text-center lg:flex-row lg:items-start lg:gap-7 lg:px-8 lg:pt-8 lg:text-left">
        <span className="lg:hidden"><Avatar user={user} size={96} /></span>
        <span className="hidden lg:block"><Avatar user={user} size={180} /></span>
        <div className="flex min-w-0 flex-col items-center lg:items-start">
          <h1 className="mt-3 flex items-center gap-1.5 text-xl font-bold lg:mt-1 lg:text-2xl">
            {user.username} {user.verified && <VerifiedIcon width={20} height={20} />}
          </h1>
          <p className="text-[15px] text-muted lg:mt-0.5 lg:text-base lg:font-semibold lg:text-fg">{user.displayName}</p>

          <div className="mt-4 flex w-full max-w-sm justify-center gap-2 whitespace-nowrap lg:order-last lg:mt-4 lg:max-w-none">
            {isMe ? (
              <>
                <Link href="/profile/edit" className="flex-1 rounded-lg bg-coral-fill px-3 py-2 text-center text-[15px] font-semibold text-white hover:bg-coral-fill-hover lg:flex-none lg:px-6">Edit profile</Link>
                <Link href="/studio" className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-surface px-3 py-2 text-[15px] font-semibold hover:bg-surface-2 lg:flex-none lg:px-4">
                  <ChartIcon width={18} height={18} className="hidden lg:block" /> <span><span className="sr-only lg:not-sr-only">Creator </span>Studio</span>
                </Link>
                {live && <button onClick={() => signOut()} className="rounded-lg bg-surface px-3 py-2 text-[15px] font-semibold hover:bg-surface-2 lg:px-4">Log out</button>}
              </>
            ) : (
              <>
                <button
                  onClick={toggleFollow}
                  className={`flex-1 rounded-lg px-8 py-2 text-[15px] font-semibold lg:flex-none ${following ? "bg-surface hover:bg-surface-2" : "bg-coral-fill text-white hover:bg-coral-fill-hover"}`}
                >
                  {following ? "Following" : "Follow"}
                </button>
                <button onClick={() => requireAuth(() => router.push(`/messages/${user.username}`))}
                  className="flex-1 rounded-lg bg-surface px-6 py-2 text-[15px] font-semibold hover:bg-surface-2 lg:flex-none">Message</button>
              </>
            )}
            <button onClick={copyLink} aria-label="Copy profile link" className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface hover:bg-surface-2">
              <LinkIcon width={18} height={18} />
            </button>
            <span role="status" className="sr-only">{copied ? "Profile link copied" : ""}</span>
          </div>

          <dl className="mt-4 flex gap-6 lg:mt-3 lg:gap-5">
            {stats.map(([n, label]) => (
              <div key={label} className="flex flex-col items-center gap-0 lg:flex-row lg:items-baseline lg:gap-1.5">
                <dd className="order-first text-lg font-bold">{compact(n)}</dd>
                <dt className="text-sm text-muted lg:text-base">{label}</dt>
              </div>
            ))}
          </dl>
          {user.bio && <p className="mt-3 max-w-md whitespace-pre-line text-[15px]">{user.bio}</p>}
          {live && isMe && role !== "user" && (
            <p className="mt-3 flex gap-4 text-sm font-semibold text-coral-ink">
              <Link href="/moderation" className="hover:underline">Moderation</Link>
              {role === "admin" && <Link href="/admin" className="hover:underline">Admin</Link>}
            </p>
          )}
          {copied && <p className="mt-2 text-xs font-semibold text-coral-ink lg:hidden" aria-hidden>Link copied</p>}
        </div>
      </section>

      <div className="sticky top-0 z-10 mt-6 flex items-end justify-between border-b border-line bg-bg lg:px-8">
        <nav className="flex flex-1 lg:flex-none" aria-label="Profile tabs" role="tablist">
          {([
            ["clips", VideoIcon, "Videos"],
            ...(isMe ? [["saved", BookmarkIcon, "Favorites"], ["liked", HeartIcon, "Liked"]] : []),
          ] as [Tab, typeof VideoIcon, string][]).map(([id, Icon, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`relative flex flex-1 items-center justify-center gap-2 py-3 text-[15px] font-semibold lg:w-36 lg:flex-none ${tab === id ? "text-fg" : "text-muted hover:text-fg"}`}>
              <Icon width={20} height={20} />
              <span className="hidden sm:inline">{label}</span>
              <span className="sr-only sm:hidden">{label}</span>
              {tab === id && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-fg" />}
            </button>
          ))}
        </nav>
        {tab === "clips" && own.length > 1 && (
          <div className="mb-2 hidden sm:block"><SortVideos sort={sort} onSort={setSort} /></div>
        )}
      </div>

      {/* Phones have no room for it beside the tabs */}
      {tab === "clips" && own.length > 1 && <div className="flex justify-center py-2 sm:hidden"><SortVideos sort={sort} onSort={setSort} /></div>}

      {!loaded ? <div className="py-14"><Loading /></div> : live && tab !== "clips" && !collection?.list ? (
        <LoadError what={tab === "saved" ? "your favorites" : "your liked videos"} onRetry={() => { setCollection(null); setAttempt((n) => n + 1); }} />
      ) : list.length ? (
        <div className="grid grid-cols-3 gap-0.5 pt-0.5 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-3 lg:gap-y-4 lg:px-8 lg:pt-4">{list.map((c) => <ClipTile key={c.id} clip={c} badge={c.removed ? "Removed" : undefined} />)}</div>
      ) : (
        <div className="px-8 py-14 text-center">
          <p className="font-semibold">{tab !== "clips" ? (tab === "saved" ? "No favorites yet" : "No liked videos yet") : isMe ? "Share your first clip" : "No clips yet"}</p>
          {tab !== "clips" && (
            <p className="mt-1 text-sm text-muted">
              {tab === "saved" ? "Tap the bookmark on a clip to keep it here." : "Tap the heart on a clip to keep it here."}
            </p>
          )}
          {isMe && tab === "clips" && (
            <>
              <p className="mt-1 text-sm text-muted">Record or upload a clip up to 30 seconds.</p>
              <Link href="/create" className="coral-gradient mt-4 inline-block rounded-full px-6 py-2.5 text-sm font-semibold text-white">Create</Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SortVideos({ sort, onSort }: { sort: Sort; onSort: (s: Sort) => void }) {
  return (
    <div className="flex rounded-lg bg-surface p-0.5" role="group" aria-label="Sort videos">
      {(["latest", "popular", "oldest"] as const).map((k) => (
        <button key={k} onClick={() => onSort(k)} aria-pressed={sort === k}
          className={`rounded-md px-4 py-2 text-sm font-semibold capitalize sm:px-3 sm:py-1 ${sort === k ? "bg-bg shadow-sm" : "text-muted hover:text-fg"}`}>
          {k}
        </button>
      ))}
    </div>
  );
}
