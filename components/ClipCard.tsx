"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "@/lib/mock";
import { creatorById } from "@/lib/mock";
import { captionParts, compact } from "@/lib/format";
import Avatar from "./Avatar";
import {
  BookmarkIcon, CommentIcon, HeartIcon, MapPinIcon, MusicIcon, MuteIcon, PlayIcon, PlusIcon,
  ShareIcon, SparklesIcon, VerifiedIcon, VolumeIcon,
} from "./icons";

interface Props {
  clip: Clip;
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenComments: (clip: Clip) => void;
  onOpenShare: (clip: Clip) => void;
}

// One full-screen clip in the feed, laid out like the design: video, right action rail,
// creator + caption + sound at the bottom left, and a thin progress bar.
export default function ClipCard({ clip, active, muted, onToggleMute, onOpenComments, onOpenShare }: Props) {
  const creator = creatorById(clip.creatorId);
  const video = useRef<HTMLVideoElement>(null);
  const lastTap = useRef(0);
  const tapTimer = useRef(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [bounce, setBounce] = useState(0);

  // Play only the clip that's on screen.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) {
      v.currentTime = 0;
      v.play().then(() => setPaused(false)).catch(() => setPaused(true));
    } else {
      v.pause();
    }
  }, [active]);

  useEffect(() => {
    if (video.current) video.current.muted = muted;
  }, [muted]);

  const togglePlay = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); setPaused(false); }
    else { v.pause(); setPaused(true); }
  };

  const like = (on?: boolean) => {
    setLiked((l) => (on === undefined ? !l : on));
    setBounce((b) => b + 1);
  };

  // Single tap pauses; double tap likes and shows a heart where you tapped.
  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      like(true);
      const id = now;
      setBursts((b) => [...b, { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
      window.setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 900);
      window.clearTimeout(tapTimer.current);
    } else {
      lastTap.current = now;
      tapTimer.current = window.setTimeout(() => { if (lastTap.current === now) togglePlay(); }, 280);
    }
  };

  const count = (n: number, on: boolean) => compact(n + (on ? 1 : 0));

  return (
    <article className="relative flex h-full w-full justify-center bg-black lg:items-end lg:gap-5 lg:bg-transparent lg:px-4 lg:pb-6 lg:pt-16" aria-label={`Clip by @${creator.username}`}>
      <div className="relative h-full w-full overflow-hidden lg:aspect-[9/16] lg:w-auto lg:max-w-full lg:rounded-2xl lg:shadow-2xl">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 30%), hsl(${(clip.hue + 50) % 360} 55% 12%))` }}
      />
      <video
        ref={video}
        src={clip.videoUrl}
        className="absolute inset-0 h-full w-full object-cover"
        loop
        muted={muted}
        playsInline
        preload={active ? "auto" : "metadata"}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.duration) setProgress(v.currentTime / v.duration);
        }}
      />

      {/* Tap layer */}
      <div className="absolute inset-0 z-10" onClick={onTap} />

      {paused && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <span className="grid size-16 place-items-center rounded-full bg-black/35 text-white/90 backdrop-blur-sm fade-in">
            <PlayIcon width={30} height={30} />
          </span>
        </div>
      )}

      {bursts.map((b) => (
        <span key={b.id} className="heart-pop pointer-events-none absolute z-20 text-coral drop-shadow-lg" style={{ left: b.x, top: b.y }}>
          <HeartIcon filled width={96} height={96} strokeWidth={0} />
        </span>
      ))}

      {/* Shade for readable text */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-2/3 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

      {/* Mute */}
      <button
        onClick={onToggleMute}
        aria-label={muted ? "Unmute" : "Mute"}
        className="absolute left-3 top-24 z-20 grid size-9 place-items-center rounded-full bg-black/30 text-white backdrop-blur-sm lg:top-3"
      >
        {muted ? <MuteIcon width={18} height={18} /> : <VolumeIcon width={18} height={18} />}
      </button>

      {/* Creator, caption and sound */}
      <CaptionBlock clip={clip} />

      {/* Progress */}
      <div className="absolute inset-x-0 bottom-[68px] z-20 h-[3px] bg-white/20 lg:bottom-0">
        <div className="h-full bg-white" style={{ width: `${progress * 100}%` }} />
      </div>
      </div>

      {/* Right action rail: over the video on phones, beside it on computers */}
      <div className="absolute bottom-28 right-2.5 z-20 flex flex-col items-center gap-4 text-white lg:static lg:mb-1 lg:gap-3 lg:text-fg">
        <div className="relative mb-2">
          <Link href={`/u/${creator.username}`} aria-label={`@${creator.username}`}>
            <Avatar user={creator} size={46} ring />
          </Link>
          {!following && (
            <button
              onClick={() => setFollowing(true)}
              aria-label={`Follow @${creator.username}`}
              className="absolute -bottom-2.5 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-coral text-white"
            >
              <PlusIcon width={13} height={13} strokeWidth={3} />
            </button>
          )}
        </div>
        <RailButton label="Like" active={liked} onClick={() => like()} count={count(clip.likes, liked)} bounceKey={bounce}>
          <HeartIcon filled width={32} height={32} strokeWidth={0} className={liked ? "text-coral" : "text-white lg:text-fg"} />
        </RailButton>
        <RailButton label="Comments" onClick={() => onOpenComments(clip)} count={compact(clip.comments)}>
          <CommentIcon filled width={30} height={30} strokeWidth={0} />
        </RailButton>
        <RailButton label="Save" active={saved} onClick={() => setSaved((s) => !s)} count={count(clip.saves, saved)}>
          <BookmarkIcon filled width={28} height={28} strokeWidth={0} className={saved ? "text-amber-400" : "text-white lg:text-fg"} />
        </RailButton>
        <RailButton label="Share" onClick={() => onOpenShare(clip)} count={compact(clip.shares)}>
          <ShareIcon filled width={30} height={30} strokeWidth={0} />
        </RailButton>
        <span className="spin-slow mt-1 grid size-11 place-items-center rounded-full border-[6px] border-zinc-800 bg-zinc-900 lg:hidden">
          <Avatar user={creator} size={22} />
        </span>
      </div>

    </article>
  );
}

function RailButton({
  children, label, count, onClick, active, bounceKey,
}: { children: React.ReactNode; label: string; count: string; onClick: () => void; active?: boolean; bounceKey?: number }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={active} className="flex flex-col items-center gap-0.5 drop-shadow-md">
      <span key={bounceKey} className={`lg:grid lg:size-12 lg:place-items-center lg:rounded-full lg:bg-surface lg:drop-shadow-none ${bounceKey ? "like-bounce" : ""}`}>{children}</span>
      <span className="text-xs font-semibold">{count}</span>
    </button>
  );
}

function CaptionBlock({ clip }: { clip: Clip }) {
  const creator = creatorById(clip.creatorId);
  return (
      <div className="absolute bottom-20 left-3 right-20 z-20 text-white lg:bottom-5 lg:right-4">
        <Link href={`/u/${creator.username}`} className="inline-flex items-center gap-1.5 text-[15px] font-semibold">
          @{creator.username} {creator.verified && <VerifiedIcon />}
        </Link>
        <p className="mt-1 text-sm leading-snug">
          {captionParts(clip.caption).map((p, i) =>
            p.kind === "tag" ? (
              <Link key={i} href={`/tag/${p.text.slice(1).toLowerCase()}`} className="font-semibold">{p.text}</Link>
            ) : (
              <span key={i}>{p.text}</span>
            )
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
          {clip.location && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 backdrop-blur-sm"><MapPinIcon width={12} height={12} /> {clip.location}</span>
          )}
          {clip.effect && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 backdrop-blur-sm"><SparklesIcon width={12} height={12} /> {clip.effect}</span>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2 overflow-hidden text-sm">
          <MusicIcon width={14} height={14} className="shrink-0" />
          <div className="w-44 overflow-hidden">
            <div className="marquee flex w-max gap-8 whitespace-nowrap">
              <span>{clip.sound}</span><span aria-hidden>{clip.sound}</span>
            </div>
          </div>
        </div>
      </div>
  );
}
