"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import BottomNav from "./BottomNav";
import ClipCard from "./ClipCard";
import CommentsSheet from "./CommentsSheet";
import ShareSheet from "./ShareSheet";
import Avatar from "./Avatar";
import { ChevronRightIcon, PlusIcon, SearchIcon, UsersIcon } from "./icons";
import { useAuth } from "@/lib/auth";
import { fetchEngagement, fetchFeed, recordView, setFollowing, setLiked, setSaved } from "@/lib/data";
import { clips as sampleClips, type Clip } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";

const SAMPLE_FOLLOWING = new Set(["u3", "u5", "u4"]);

// The vertical, swipeable feed: one clip per screen, the action column beside it and
// up / down arrows on computers. "foryou" shows everyone; "following" shows people you follow.
export default function Feed({ kind }: { kind: "foryou" | "following" }) {
  const { session, user, ready, requireAuth, openLogin } = useAuth();
  const [list, setList] = useState<Clip[] | null>(null);
  const [usingSamples, setUsingSamples] = useState(!hasSupabase);
  const [liked, setLikedSet] = useState<Set<string>>(new Set());
  const [saved, setSavedSet] = useState<Set<string>>(new Set());
  const [following, setFollowingSet] = useState<Set<string>>(new Set());
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [commentsFor, setCommentsFor] = useState<Clip | null>(null);
  const [shareFor, setShareFor] = useState<Clip | null>(null);
  const [error, setError] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const viewed = useRef(new Set<string>());
  const uid = session?.user.id ?? null;

  // Load the feed: real clips when Supabase is connected, otherwise the samples.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      try {
        const real = await fetchFeed(kind, uid);
        if (cancelled) return;
        if (real === null || (real.length === 0 && kind === "foryou")) {
          setUsingSamples(true);
          setList(kind === "following" ? sampleClips.filter((c) => SAMPLE_FOLLOWING.has(c.creatorId)) : [...sampleClips]);
        } else {
          setUsingSamples(false);
          setList(real);
          if (uid) {
            const e = await fetchEngagement(uid, real.map((c) => c.id));
            if (!cancelled) { setLikedSet(e.liked); setSavedSet(e.saved); setFollowingSet(e.following); }
          }
        }
      } catch (e) {
        if (!cancelled) { setError(e instanceof Error ? e.message : "Couldn't load clips."); setList([...sampleClips]); setUsingSamples(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [kind, uid, ready]);

  // Which clip is on screen.
  useEffect(() => {
    const root = scroller.current;
    if (!root || !list) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.index))),
      { root, threshold: 0.6 }
    );
    root.querySelectorAll("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [list]);

  // Count a view once a real clip has been on screen for 2 seconds.
  useEffect(() => {
    const clip = list?.[active];
    if (!clip || usingSamples || viewed.current.has(clip.id)) return;
    const t = window.setTimeout(() => {
      viewed.current.add(clip.id);
      recordView(clip.id, uid, Math.min(2, clip.durationSeconds), false).catch(() => {});
    }, 2000);
    return () => window.clearTimeout(t);
  }, [active, list, usingSamples, uid]);

  // Arrow keys move between clips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const root = scroller.current;
      const tag = (e.target as HTMLElement)?.tagName;
      if (!root || tag === "INPUT" || tag === "TEXTAREA" || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      e.preventDefault();
      root.scrollBy({ top: (e.key === "ArrowDown" ? 1 : -1) * root.clientHeight, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const step = (dir: 1 | -1) => scroller.current?.scrollBy({ top: dir * scroller.current.clientHeight, behavior: "smooth" });

  const bump = useCallback((id: string, field: "likes" | "saves" | "comments", delta: number) => {
    setList((l) => l?.map((c) => (c.id === id ? { ...c, [field]: Math.max(0, c[field] + delta) } : c)) ?? l);
  }, []);

  const toggleIn = (set: Set<string>, id: string, on: boolean) => { const n = new Set(set); if (on) n.add(id); else n.delete(id); return n; };

  const like = (clip: Clip, on?: boolean) => requireAuth(() => {
    const next = on ?? !liked.has(clip.id);
    if (next === liked.has(clip.id)) return;
    setLikedSet((s) => toggleIn(s, clip.id, next));
    bump(clip.id, "likes", next ? 1 : -1);
    if (!usingSamples && uid) setLiked(uid, clip.id, next).catch(() => { setLikedSet((s) => toggleIn(s, clip.id, !next)); bump(clip.id, "likes", next ? -1 : 1); });
  });

  const save = (clip: Clip) => requireAuth(() => {
    const next = !saved.has(clip.id);
    setSavedSet((s) => toggleIn(s, clip.id, next));
    bump(clip.id, "saves", next ? 1 : -1);
    if (!usingSamples && uid) setSaved(uid, clip.id, next).catch(() => { setSavedSet((s) => toggleIn(s, clip.id, !next)); bump(clip.id, "saves", next ? -1 : 1); });
  });

  const follow = (clip: Clip) => requireAuth(() => {
    const target = clip.creatorId;
    const next = !following.has(target);
    setFollowingSet((s) => toggleIn(s, target, next));
    if (!usingSamples && uid) setFollowing(uid, target, next).catch(() => setFollowingSet((s) => toggleIn(s, target, !next)));
  });

  const empty = list && list.length === 0;

  return (
    <div data-fullwidth className="relative flex min-h-0 flex-1 overflow-hidden bg-black lg:bg-bg">
      {/* Phones: For You / Following tabs over the video */}
      <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between bg-gradient-to-b from-black/55 to-transparent px-4 pb-6 pt-[max(env(safe-area-inset-top),14px)] text-white lg:hidden">
        <Link href="/live" className="text-xs font-bold">LIVE</Link>
        <nav className="flex gap-5 text-[15px] font-semibold" aria-label="Feeds">
          {([["/following", "following", "Following"], ["/", "foryou", "For You"]] as const).map(([href, id, label]) => (
            <Link key={id} href={href} className={`relative pb-1.5 ${kind === id ? "text-white" : "text-white/60"}`}>
              {label}
              {kind === id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-white" />}
            </Link>
          ))}
        </nav>
        <Link href="/discover" aria-label="Search"><SearchIcon width={22} height={22} /></Link>
      </header>

      {/* Computers: actions in the top right corner */}
      <div className="absolute right-6 top-4 z-30 hidden items-center gap-2 lg:flex">
        <button onClick={() => requireAuth(() => { window.location.href = "/create"; })} className="flex items-center gap-1.5 rounded-lg border border-line bg-bg px-4 py-2 text-sm font-semibold hover:bg-surface">
          <PlusIcon width={18} height={18} strokeWidth={2.4} /> Upload
        </button>
        {!session ? (
          <button onClick={() => openLogin()} className="coral-gradient rounded-lg px-5 py-2 text-sm font-bold text-white">Log in</button>
        ) : user ? (
          <Link href="/profile" aria-label="Your profile"><Avatar user={user} size={36} /></Link>
        ) : null}
      </div>

      {list === null ? (
        <div className="grid flex-1 place-items-center"><span className="size-8 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>
      ) : empty ? (
        <div className="grid flex-1 place-items-center bg-bg px-8 text-center text-fg">
          <div>
            <UsersIcon width={44} height={44} className="mx-auto text-muted" />
            <h2 className="mt-4 text-lg font-bold">{session ? "No clips from people you follow yet" : "Log in to see who you follow"}</h2>
            <p className="mt-1 text-sm text-muted">{session ? "Follow creators from the For You feed and their clips show up here." : "Your Following feed shows clips from creators you follow."}</p>
            {session ? <Link href="/" className="coral-gradient mt-5 inline-block rounded-lg px-6 py-2.5 text-sm font-bold text-white">Go to For You</Link>
              : <button onClick={() => openLogin()} className="coral-gradient mt-5 rounded-lg px-6 py-2.5 text-sm font-bold text-white">Log in</button>}
          </div>
        </div>
      ) : (
        <div ref={scroller} className="no-scrollbar h-full w-full snap-y snap-mandatory overflow-y-scroll">
          {list.map((clip, i) => (
            <div key={`${kind}-${clip.id}`} data-index={i} className="h-full snap-start snap-always">
              <ClipCard
                clip={clip}
                active={i === active}
                muted={muted}
                liked={liked.has(clip.id)}
                saved={saved.has(clip.id)}
                following={following.has(clip.creatorId)}
                isOwn={!!uid && clip.creatorId === uid}
                onToggleMute={() => setMuted((m) => !m)}
                onLike={(on) => like(clip, on)}
                onSave={() => save(clip)}
                onFollow={() => follow(clip)}
                onOpenComments={() => setCommentsFor(clip)}
                onOpenShare={() => setShareFor(clip)}
              />
            </div>
          ))}
        </div>
      )}

      {list && list.length > 1 && (
        <div className="absolute right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-4 lg:flex">
          <button onClick={() => step(-1)} disabled={active === 0} aria-label="Previous clip" className="grid size-12 place-items-center rounded-full bg-surface text-fg transition hover:bg-surface-2 disabled:opacity-30">
            <ChevronRightIcon width={22} height={22} className="-rotate-90" />
          </button>
          <button onClick={() => step(1)} disabled={active >= list.length - 1} aria-label="Next clip" className="grid size-12 place-items-center rounded-full bg-surface text-fg transition hover:bg-surface-2 disabled:opacity-30">
            <ChevronRightIcon width={22} height={22} className="rotate-90" />
          </button>
        </div>
      )}

      {usingSamples && list && list.length > 0 && (
        <p className="absolute bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] text-white backdrop-blur lg:bottom-4">
          {hasSupabase ? "No clips yet: showing samples. Upload the first one!" : "Demo mode: sample clips"}
        </p>
      )}
      {error && <p className="absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full bg-coral px-3 py-1 text-xs text-white">{error}</p>}

      <div className="absolute inset-x-0 bottom-0 z-30">
        <BottomNav overlay />
      </div>

      <CommentsSheet
        clip={commentsFor}
        live={!usingSamples}
        onClose={() => setCommentsFor(null)}
        onPosted={(id) => bump(id, "comments", 1)}
      />
      <ShareSheet clip={shareFor} onClose={() => setShareFor(null)} />
    </div>
  );
}
