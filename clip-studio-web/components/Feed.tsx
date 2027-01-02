"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "./BottomNav";
import ClipCard from "./ClipCard";
import CommentsSheet from "./CommentsSheet";
import LoadError from "./LoadError";
import ShareSheet from "./ShareSheet";
import { ChevronRightIcon, SearchIcon, UsersIcon } from "./icons";
import { useAuth } from "@/lib/auth";
import { fetchEngagement, fetchFeed, recordView, setFollowing, setLiked, setSaved } from "@/lib/data";
import { clips as sampleClips, type Clip } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";
import { isTypingTarget } from "@/lib/keys";
import type { Watched } from "@/lib/watch";
import { DESKTOP, useMediaQuery } from "@/lib/useMediaQuery";
import { changeVolume, toggleMuted, useSound } from "@/lib/useSound";

const SAMPLE_FOLLOWING = new Set(["u3", "u5", "u4"]);

// The vertical, swipeable feed: one clip per screen. "foryou" shows everyone; "following"
// shows people you follow. On computers the clip sits on a stage with up / down buttons, and
// comments open in a panel beside it (the address changes to the clip's own page, so the link
// can be copied and shared). Shortcuts: Up/Down next clip, M sound, C comments; the clip on
// screen also takes Space/K, L, J and ;.
export default function Feed({ kind }: { kind: "foryou" | "following" }) {
  const { session, ready, requireAuth, openLogin } = useAuth();
  const desktop = useMediaQuery(DESKTOP);
  const router = useRouter();
  const [list, setList] = useState<Clip[] | null>(null);
  const [usingSamples, setUsingSamples] = useState(!hasSupabase);
  const [liked, setLikedSet] = useState<Set<string>>(new Set());
  const [saved, setSavedSet] = useState<Set<string>>(new Set());
  const [following, setFollowingSet] = useState<Set<string>>(new Set());
  const [active, setActive] = useState(0);
  const { muted, volume } = useSound();
  const [speed, setSpeed] = useState(1);
  const [commentsFor, setCommentsFor] = useState<Clip | null>(null);
  const [shareFor, setShareFor] = useState<Clip | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
        // Samples only when there's no database at all (local development without .env.local).
        if (real === null) {
          setUsingSamples(true);
          setList(kind === "following" ? sampleClips.filter((c) => SAMPLE_FOLLOWING.has(c.creatorId)) : [...sampleClips]);
        } else {
          setUsingSamples(false);
          setList(real);
          setFailed(false);
          if (uid) {
            const e = await fetchEngagement(uid, real.map((c) => c.id));
            if (!cancelled) { setLikedSet(e.liked); setSavedSet(e.saved); setFollowingSet(e.following); }
          } else { // logged out: these were the last person's
            setLikedSet(new Set()); setSavedSet(new Set()); setFollowingSet(new Set());
          }
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [kind, uid, ready, attempt]);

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

  // One view per clip each time the feed is opened, saved when you move on from the clip.
  const watched = (clip: Clip, w: Watched) => {
    if (usingSamples || viewed.current.has(clip.id)) return;
    viewed.current.add(clip.id);
    recordView(clip.id, session, w).catch(() => {});
  };

  // Feed shortcuts: Up/Down move between clips, M toggles sound, C opens comments.
  const keyState = useRef({ list, active, commentsFor });
  useEffect(() => { keyState.current = { list, active, commentsFor }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const root = scroller.current;
      if (!root || isTypingTarget(e) || document.querySelector("[role=dialog][aria-modal=true]")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        root.scrollBy({ top: (e.key === "ArrowDown" ? 1 : -1) * root.clientHeight, behavior: "smooth" });
      } else if (e.key === "m" || e.key === "M") {
        toggleMuted();
      } else if (e.key === "c" || e.key === "C") {
        const { list: l, active: i, commentsFor: open } = keyState.current;
        setCommentsFor(open ? null : l?.[i] ?? null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // On computers the open panel follows the clip on screen as you scroll.
  const shownComments = desktop && commentsFor && list?.[active] ? list[active] : commentsFor;

  // While the comments panel is open on a computer, the address shows the clip's own page.
  const shownId = desktop ? shownComments?.id : undefined;
  useEffect(() => {
    if (!shownId) return;
    const home = window.location.pathname;
    window.history.replaceState(window.history.state, "", `/clip/${shownId}`);
    return () => window.history.replaceState(window.history.state, "", home);
  }, [shownId]);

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
      <div className="relative flex min-w-0 flex-1 overflow-hidden">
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

      {failed && !list ? (
        <LoadError what="clips" onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />
      ) : list === null ? (
        <div className="grid flex-1 place-items-center"><span className="size-8 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>
      ) : empty ? (
        <div className="grid flex-1 place-items-center bg-bg px-8 text-center text-fg">
          <div>
            <UsersIcon width={44} height={44} className="mx-auto text-muted" />
            {kind === "foryou" ? (
              <>
                <h2 className="mt-4 text-lg font-bold">No clips yet</h2>
                <p className="mt-1 text-sm text-muted">Be the first to post. Record or upload a clip up to 30 seconds.</p>
                <button onClick={() => requireAuth(() => router.push("/create"))} className="mt-5 rounded-lg bg-coral-fill px-6 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Upload a clip</button>
              </>
            ) : (
              <>
                <h2 className="mt-4 text-lg font-bold">{session ? "No clips from people you follow yet" : "Log in to see who you follow"}</h2>
                <p className="mt-1 text-sm text-muted">{session ? "Follow creators from the For You feed and their clips show up here." : "Your Following feed shows clips from creators you follow."}</p>
                {session ? <Link href="/" className="mt-5 inline-block rounded-lg bg-coral-fill px-6 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Go to For You</Link>
                  : <button onClick={() => openLogin()} className="mt-5 rounded-lg bg-coral-fill px-6 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Log in</button>}
              </>
            )}
          </div>
        </div>
      ) : (
        <div ref={scroller} className="no-scrollbar h-full w-full snap-y snap-mandatory overflow-y-scroll">
          {list.map((clip, i) => (
            <div key={`${kind}-${clip.id}`} data-index={i} className="h-full snap-start snap-always">
              <ClipCard
                clip={clip}
                active={i === active}
                next={i === active + 1}
                muted={muted}
                volume={volume}
                speed={speed}
                liked={liked.has(clip.id)}
                saved={saved.has(clip.id)}
                following={following.has(clip.creatorId)}
                isOwn={!!uid && clip.creatorId === uid}
                onToggleMute={toggleMuted}
                onVolume={changeVolume}
                onSpeed={setSpeed}
                onLike={(on) => like(clip, on)}
                onSave={() => save(clip)}
                onFollow={() => follow(clip)}
                onOpenComments={() => setCommentsFor((c) => (desktop && c ? null : clip))}
                onOpenShare={() => setShareFor(clip)}
                onWatched={(w) => watched(clip, w)}
              />
            </div>
          ))}
        </div>
      )}

      {list && list.length > 1 && (
        <div className="absolute right-8 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
          <button onClick={() => step(-1)} disabled={active === 0} aria-label="Go to previous video" className="grid size-12 place-items-center rounded-full bg-white/12 text-white backdrop-blur-md transition hover:bg-white/25 disabled:opacity-0">
            <ChevronRightIcon width={22} height={22} className="-rotate-90" />
          </button>
          <button onClick={() => step(1)} disabled={active >= list.length - 1} aria-label="Go to next video" className="grid size-12 place-items-center rounded-full bg-white/12 text-white backdrop-blur-md transition hover:bg-white/25 disabled:opacity-0">
            <ChevronRightIcon width={22} height={22} className="rotate-90" />
          </button>
        </div>
      )}

      {usingSamples && list && list.length > 0 && (
        <p className="absolute bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] text-white backdrop-blur lg:bottom-auto lg:top-7">
          Demo mode: sample clips
        </p>
      )}

      <div className="absolute inset-x-0 bottom-0 z-30">
        <BottomNav overlay />
      </div>
      </div>

      <CommentsSheet
        key={shownComments?.id ?? "none"}
        clip={shownComments}
        docked={desktop}
        live={!usingSamples}
        onClose={() => setCommentsFor(null)}
        onCount={(id, change) => bump(id, "comments", change)}
      />
      <ShareSheet clip={shareFor} onClose={() => setShareFor(null)} onDeleted={(id) => setList((l) => l?.filter((c) => c.id !== id) ?? l)} />
    </div>
  );
}
