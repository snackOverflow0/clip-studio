"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ClipCard from "@/components/ClipCard";
import CommentsSheet from "@/components/CommentsSheet";
import LoadError from "@/components/LoadError";
import ShareSheet from "@/components/ShareSheet";
import { ArrowLeftIcon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { fetchClip, fetchEngagement, recordView, setFollowing, setLiked, setSaved } from "@/lib/data";
import { clipById, type Clip } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";
import { DESKTOP, useMediaQuery } from "@/lib/useMediaQuery";
import { changeVolume, toggleMuted, useSound } from "@/lib/useSound";

// A single clip (opened from a grid or a shared link). On computers it is laid out like a
// video page: the player stage on the left and the comments open beside it.
export default function ClipView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const fromComment = useSearchParams().has("comments");
  const { session, requireAuth } = useAuth();
  const uid = session?.user.id ?? null;
  const [clip, setClip] = useState<Clip | null | undefined>(undefined);
  const [live, setLive] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const desktop = useMediaQuery(DESKTOP);
  const { muted, volume } = useSound();
  const [speed, setSpeed] = useState(1);
  const [liked, setL] = useState(false);
  const [saved, setS] = useState(false);
  const [following, setF] = useState(false);
  const [comments, setComments] = useState<boolean | null>(null); // null until opened or closed by hand
  const [share, setShare] = useState(false);
  const clipId = clip?.id, creatorId = clip?.creatorId;
  const viewed = useRef<string | null>(null); // one view each time the page is opened

  useEffect(() => {
    const sample = clipById(id ?? "");
    let cancelled = false;
    const load = !hasSupabase ? Promise.resolve({ c: sample ?? null, real: false }) : fetchClip(id ?? "").then((c) => ({ c, real: !!c }));
    load.then(({ c, real }) => { if (!cancelled) { setClip(c); setLive(real); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [id, attempt]);

  useEffect(() => {
    if (!live || !clipId || !creatorId || !uid) return;
    let cancelled = false;
    fetchEngagement(uid, [clipId]).then((e) => { if (!cancelled) { setL(e.liked.has(clipId)); setS(e.saved.has(clipId)); setF(e.following.has(creatorId)); } });
    // Logging out clears them, so the next person doesn't see someone else's likes.
    return () => { cancelled = true; setL(false); setS(false); setF(false); };
  }, [live, clipId, creatorId, uid]);

  // Computers start with the comments open, and so do links from a notification about a comment.
  const showComments = comments ?? (desktop || fromComment);

  if (failed && !clip) return <LoadError what="this clip" onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />;
  if (clip === undefined) return <div className="grid flex-1 place-items-center"><span className="size-8 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>;
  if (!clip) {
    return (
      <main className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <p className="font-semibold">This clip isn&apos;t available</p>
          <p className="mt-1 text-sm text-muted">It may have been removed.</p>
          <Link href="/" className="mt-4 inline-block text-sm font-semibold text-coral-ink">Back to the feed</Link>
        </div>
      </main>
    );
  }

  const change = (field: "likes" | "saves", delta: number) => setClip((c) => (c ? { ...c, [field]: Math.max(0, c[field] + delta) } : c));

  return (
    <div data-fullwidth className="relative flex flex-1 overflow-hidden bg-black lg:bg-bg">
      <div className="relative min-w-0 flex-1">
      <button
        onClick={() => router.back()}
        aria-label="Back"
        className="absolute left-3 top-[max(env(safe-area-inset-top),14px)] z-30 grid size-9 place-items-center rounded-full bg-black/30 text-white backdrop-blur-sm lg:left-8 lg:top-8 lg:bg-white/15 lg:hover:bg-white/25"
      >
        <ArrowLeftIcon width={20} height={20} />
      </button>
      {clip.removed && (
        <p role="status" className="absolute inset-x-14 top-[max(env(safe-area-inset-top),14px)] z-30 mx-auto flex w-fit max-w-md items-center gap-3 rounded-full bg-black/75 px-4 py-2 text-sm text-white">
          This clip was removed.
          {uid === clip.creatorId && <Link href={`/appeal/${clip.id}`} className="font-semibold underline">See why</Link>}
        </p>
      )}
      <ClipCard
        clip={clip}
        active
        muted={muted}
        volume={volume}
        speed={speed}
        liked={liked}
        saved={saved}
        following={following}
        isOwn={uid === clip.creatorId}
        onToggleMute={toggleMuted}
        onVolume={changeVolume}
        onSpeed={setSpeed}
        onLike={(on) => requireAuth(() => {
          const next = on ?? !liked;
          if (next === liked) return;
          setL(next); change("likes", next ? 1 : -1);
          if (live && uid) setLiked(uid, clip.id, next).catch(() => { setL(!next); change("likes", next ? -1 : 1); });
        })}
        onSave={() => requireAuth(() => {
          const next = !saved;
          setS(next); change("saves", next ? 1 : -1);
          if (live && uid) setSaved(uid, clip.id, next).catch(() => { setS(!next); change("saves", next ? -1 : 1); });
        })}
        onFollow={() => requireAuth(() => {
          const next = !following;
          setF(next);
          if (live && uid) setFollowing(uid, clip.creatorId, next).catch(() => setF(!next));
        })}
        onOpenComments={() => setComments(!showComments)}
        onOpenShare={() => setShare(true)}
        onWatched={(w) => {
          if (!live || viewed.current === clip.id) return;
          viewed.current = clip.id;
          recordView(clip.id, session, w).catch(() => {});
        }}
      />
      </div>
      <CommentsSheet
        key={clip.id}
        clip={showComments ? clip : null}
        docked={desktop}
        live={live}
        onClose={() => setComments(false)}
        onCount={(_, change) => setClip((c) => (c ? { ...c, comments: Math.max(0, c.comments + change) } : c))}
      />
      <ShareSheet clip={share ? clip : null} onClose={() => setShare(false)} onDeleted={() => router.replace("/profile")} />
    </div>
  );
}
