"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import ClipTile from "./ClipTile";
import { BookmarkIcon, ChartIcon, HeartIcon, SettingsIcon, ShieldIcon, VerifiedIcon, VideoIcon } from "./icons";
import { clips, clipsByCreator, type Clip, type Creator } from "@/lib/mock";
import { useAuth } from "@/lib/auth";
import { fetchCollection, setFollowing as saveFollow } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { compact } from "@/lib/format";

type Tab = "clips" | "saved" | "liked";

// Profile layout shared by "my profile" and other creators' pages.
// `realClips` is set for profiles loaded from Supabase; sample profiles use the sample clips.
export default function ProfileView({ user, isMe = false, realClips }: { user: Creator; isMe?: boolean; realClips?: Clip[] }) {
  const { session, requireAuth, signOut } = useAuth();
  const live = realClips !== undefined;
  const [tab, setTab] = useState<Tab>("clips");
  const [following, setFollowing] = useState(false);
  const [wasFollowing, setWasFollowing] = useState(false);

  // Is the signed-in user already following this profile?
  useEffect(() => {
    if (!live || isMe || !session || !supabase) return;
    supabase.from("follows").select("following_id").eq("follower_id", session.user.id).eq("following_id", user.id).maybeSingle()
      .then(({ data }) => { setFollowing(!!data); setWasFollowing(!!data); });
  }, [live, isMe, session, user.id]);

  const toggleFollow = () => requireAuth(() => {
    const next = !following;
    setFollowing(next);
    if (live && session) saveFollow(session.user.id, user.id, next).catch(() => setFollowing(!next));
  });

  const [collection, setCollection] = useState<Clip[]>([]);
  useEffect(() => {
    if (!live || !isMe || !session || tab === "clips") return;
    fetchCollection(session.user.id, tab === "saved" ? "saves" : "likes").then(setCollection);
  }, [live, isMe, session, tab]);

  const own = realClips ?? clipsByCreator(user.id);
  const list = tab === "clips" ? own : live ? collection : tab === "saved" ? clips.slice(0, 3) : clips.slice(2, 5);

  return (
    <div className="no-scrollbar flex-1 overflow-y-auto pb-6">
      <section className="flex flex-col items-center px-6 pt-6 text-center">
        <Avatar user={user} size={92} />
        <h2 className="mt-3 flex items-center gap-1.5 text-lg font-bold">@{user.username} {user.verified && <VerifiedIcon />}</h2>
        <p className="text-sm text-muted">{user.displayName}</p>

        <div className="mt-4 flex w-full max-w-xs justify-around">
          {[
            [user.following, "Following"],
            [user.followers + (following ? 1 : 0) - (wasFollowing ? 1 : 0), "Followers"],
            [user.likes, "Likes"],
          ].map(([n, label]) => (
            <div key={label as string}>
              <p className="text-lg font-bold">{compact(n as number)}</p>
              <p className="text-xs text-muted">{label}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex w-full max-w-xs gap-2">
          {isMe ? (
            <>
              <Link href="/profile/edit" className="flex-1 rounded-xl bg-surface py-2.5 text-sm font-semibold">Edit profile</Link>
              {live ? (
                <button onClick={() => signOut()} className="flex-1 rounded-xl bg-surface py-2.5 text-sm font-semibold">Log out</button>
              ) : (
                <Link href="/studio" className="flex-1 rounded-xl bg-surface py-2.5 text-sm font-semibold">Creator studio</Link>
              )}
            </>
          ) : (
            <>
              <button
                onClick={toggleFollow}
                className={`flex-1 rounded-xl py-2.5 text-sm font-semibold ${following ? "bg-surface" : "coral-gradient text-white"}`}
              >
                {following ? "Following" : "Follow"}
              </button>
              <button className="flex-1 rounded-xl bg-surface py-2.5 text-sm font-semibold">Message</button>
            </>
          )}
        </div>
        <p className="mt-4 max-w-xs text-sm">{user.bio}</p>

        {isMe && (
          <div className="mt-4 grid w-full max-w-xs grid-cols-2 gap-2 text-left">
            <Link href="/studio" className="flex items-center gap-2 rounded-xl bg-surface p-3 text-sm font-medium"><ChartIcon width={18} height={18} className="text-coral" /> Analytics</Link>
            <Link href="/moderation" className="flex items-center gap-2 rounded-xl bg-surface p-3 text-sm font-medium"><ShieldIcon width={18} height={18} className="text-coral" /> Moderation</Link>
            <Link href="/admin" className="col-span-2 flex items-center gap-2 rounded-xl bg-surface p-3 text-sm font-medium"><SettingsIcon width={18} height={18} className="text-coral" /> Admin: accounts and AR effects</Link>
          </div>
        )}
      </section>

      <nav className="sticky top-0 z-10 mt-5 flex border-b border-line bg-bg" aria-label="Profile tabs">
        {([
          ["clips", VideoIcon, "Clips"],
          ...(isMe ? [["saved", BookmarkIcon, "Saved"], ["liked", HeartIcon, "Liked"]] : []),
        ] as [Tab, typeof VideoIcon, string][]).map(([id, Icon, label]) => (
          <button key={id} onClick={() => setTab(id)} aria-label={label}
            className={`flex flex-1 justify-center py-3 ${tab === id ? "border-b-2 border-fg text-fg" : "text-muted"}`}>
            <Icon width={20} height={20} />
          </button>
        ))}
      </nav>

      {list.length ? (
        <div className="grid grid-cols-3 gap-0.5 pt-0.5 md:grid-cols-4 lg:grid-cols-5 lg:gap-2 lg:px-6 lg:pt-4">{list.map((c) => <ClipTile key={c.id} clip={c} />)}</div>
      ) : (
        <div className="px-8 py-14 text-center">
          <p className="font-semibold">{isMe ? "Share your first clip" : "No clips yet"}</p>
          {isMe && (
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
