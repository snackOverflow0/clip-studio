"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ClipCard from "@/components/ClipCard";
import CommentsSheet from "@/components/CommentsSheet";
import ShareSheet from "@/components/ShareSheet";
import { ArrowLeftIcon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { fetchClip, fetchEngagement, setFollowing, setLiked, setSaved } from "@/lib/data";
import { clipById, type Clip } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";

// A single clip (opened from a grid or a shared link).
export default function ClipView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session, requireAuth } = useAuth();
  const uid = session?.user.id ?? null;
  const [clip, setClip] = useState<Clip | null | undefined>(undefined);
  const [live, setLive] = useState(false);
  const [muted, setMuted] = useState(true);
  const [liked, setL] = useState(false);
  const [saved, setS] = useState(false);
  const [following, setF] = useState(false);
  const [comments, setComments] = useState(false);
  const [share, setShare] = useState(false);

  useEffect(() => {
    const sample = clipById(id ?? "");
    if (sample || !hasSupabase) { setClip(sample ?? null); setLive(false); return; }
    fetchClip(id ?? "").then((c) => { setClip(c); setLive(!!c); });
  }, [id]);

  useEffect(() => {
    if (!live || !clip || !uid) return;
    fetchEngagement(uid, [clip.id]).then((e) => { setL(e.liked.has(clip.id)); setS(e.saved.has(clip.id)); setF(e.following.has(clip.creatorId)); });
  }, [live, clip, uid]);

  if (clip === undefined) return <div className="grid flex-1 place-items-center"><span className="size-8 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>;
  if (!clip) {
    return (
      <main className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <p className="font-semibold">This clip isn&apos;t available</p>
          <p className="mt-1 text-sm text-muted">It may have been removed.</p>
          <Link href="/" className="mt-4 inline-block text-sm font-semibold text-coral">Back to the feed</Link>
        </div>
      </main>
    );
  }

  const change = (field: "likes" | "saves", delta: number) => setClip((c) => (c ? { ...c, [field]: Math.max(0, c[field] + delta) } : c));

  return (
    <div data-fullwidth className="relative flex-1 overflow-hidden bg-black lg:bg-bg">
      <button
        onClick={() => router.back()}
        aria-label="Back"
        className="absolute left-3 top-[max(env(safe-area-inset-top),14px)] z-30 grid size-9 place-items-center rounded-full bg-black/30 text-white backdrop-blur-sm lg:bg-surface lg:text-fg"
      >
        <ArrowLeftIcon width={20} height={20} />
      </button>
      <ClipCard
        clip={clip}
        active
        muted={muted}
        liked={liked}
        saved={saved}
        following={following}
        isOwn={uid === clip.creatorId}
        onToggleMute={() => setMuted((m) => !m)}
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
          setF(true);
          if (live && uid) setFollowing(uid, clip.creatorId, true).catch(() => setF(false));
        })}
        onOpenComments={() => setComments(true)}
        onOpenShare={() => setShare(true)}
      />
      <CommentsSheet
        clip={comments ? clip : null}
        live={live}
        onClose={() => setComments(false)}
        onPosted={() => setClip((c) => (c ? { ...c, comments: c.comments + 1 } : c))}
      />
      <ShareSheet clip={share ? clip : null} onClose={() => setShare(false)} />
    </div>
  );
}
