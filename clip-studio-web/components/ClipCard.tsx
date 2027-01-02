"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "@/lib/mock";
import { creatorById } from "@/lib/mock";
import { captionParts, clock, compact } from "@/lib/format";
import { isTypingTarget } from "@/lib/keys";
import { countsAsView, trackWatching, type Watched } from "@/lib/watch";
import Avatar from "./Avatar";
import PlayerControls from "./PlayerControls";
import {
  BookmarkIcon, CommentIcon, HeartIcon, MapPinIcon, MusicIcon, MuteIcon, PlayIcon, PlusIcon,
  ShareIcon, SparklesIcon, VerifiedIcon, VolumeIcon,
} from "./icons";

interface Props {
  clip: Clip;
  active: boolean;
  /** The clip after the one on screen: it loads ahead, so it starts right away. */
  next?: boolean;
  muted: boolean;
  volume: number;
  speed: number;
  liked: boolean;
  saved: boolean;
  following: boolean;
  isOwn?: boolean;
  onToggleMute: () => void;
  onVolume: (v: number) => void;
  onSpeed: (s: number) => void;
  onLike: (on?: boolean) => void;
  onSave: () => void;
  onFollow: () => void;
  onOpenComments: () => void;
  onOpenShare: () => void;
  /** Called when someone has watched this clip and moved on, or left the page. */
  onWatched?: (w: Watched) => void;
}

// One clip in the feed.
// Phones: the video fills the screen, the action column floats over it on the right.
// Computers: the clip fills a rounded "stage" edge to edge (cropped to fit, like TikTok), with
// the action column on the right and a player bar (seek, time, speed, volume, full screen)
// along its bottom edge.
export default function ClipCard({
  clip, active, next = false, muted, volume, speed, liked, saved, following, isOwn = false,
  onToggleMute, onVolume, onSpeed, onLike, onSave, onFollow, onOpenComments, onOpenShare, onWatched,
}: Props) {
  const creator = clip.creator ?? creatorById(clip.creatorId);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lastTap = useRef(0);
  const tapTimer = useRef(0);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(clip.durationSeconds);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [bounce, setBounce] = useState(0);

  // Play only the clip that's on screen, from the start.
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
    const v = video.current;
    if (!v) return;
    v.muted = muted;
    v.volume = volume;
    v.playbackRate = speed;
  }, [muted, volume, speed]);

  // Measure what was really watched, from when the clip comes on screen until it leaves, the
  // page closes or the tab is hidden (phones may never come back from that).
  const report = useRef(onWatched);
  useEffect(() => { report.current = onWatched; });
  useEffect(() => {
    const v = video.current;
    if (!v || !active) return;
    let tracker: ReturnType<typeof trackWatching> | null = trackWatching(v, clip.durationSeconds);
    const finish = () => {
      const w = tracker?.stop();
      tracker = null;
      if (w && countsAsView(w)) report.current?.(w);
    };
    const onVisibility = () => {
      if (document.hidden) finish();
      else tracker ??= trackWatching(v, clip.durationSeconds);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", finish);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", finish);
      finish();
    };
  }, [active, clip.id, clip.durationSeconds]);

  const togglePlay = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); setPaused(false); }
    else { v.pause(); setPaused(true); }
  };

  const seek = (t: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = Math.min(Math.max(0, t), v.duration || duration);
    setTime(v.currentTime);
  };

  const like = (on?: boolean) => {
    onLike(on);
    setBounce((b) => b + 1);
  };

  // Shortcuts for the clip on screen: Space or K play/pause, L like, J / ; seek 5 s.
  // (Up/Down, M and C belong to the feed.)
  const keys = useRef({ togglePlay, like, seek });
  useEffect(() => { keys.current = { togglePlay, like, seek }; });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e) || document.querySelector("[role=dialog][aria-modal=true]")) return;
      const v = video.current;
      if (e.key === " " || e.key === "k" || e.key === "K") {
        // Space on a focused button should press the button, not pause.
        if (e.key === " " && (e.target as HTMLElement)?.closest("button, a, [role=slider]")) return;
        e.preventDefault(); keys.current.togglePlay();
      } else if (e.key === "l" || e.key === "L") keys.current.like();
      else if (e.key === "j" || e.key === "J") keys.current.seek((v?.currentTime ?? 0) - 5);
      else if (e.key === ";") keys.current.seek((v?.currentTime ?? 0) + 5);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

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

  const fullscreen = () => {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  };

  return (
    // Clips above and below the one on screen are inert, so Tab and screen readers stay on the
    // clip you're watching instead of walking through every clip in the feed.
    <article inert={!active} className="relative h-full w-full bg-black lg:bg-transparent lg:px-4 lg:py-4" aria-label={`Clip by @${creator.username}`}>
      <div ref={stage} className="relative h-full w-full overflow-hidden bg-black lg:rounded-2xl">
        {/* The video fills the screen on phones and the whole stage on computers (cropped to fit, like TikTok) */}
        <div className="group/video absolute inset-0 overflow-hidden">
          <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 30%), hsl(${(clip.hue + 50) % 360} 55% 12%))` }} />
          <video
            ref={video}
            src={clip.videoUrl}
            poster={clip.posterUrl ?? undefined}
            className="absolute inset-0 h-full w-full object-cover"
            loop
            muted={muted}
            playsInline
            preload={active || next ? "auto" : clip.posterUrl ? "none" : "metadata"}
            onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration); }}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
          />

          {/* Tap layer */}
          <div className="absolute inset-0 z-10" onClick={onTap} />

          {paused && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
              <span className="fade-in grid size-16 place-items-center rounded-full bg-black/35 text-white/90 backdrop-blur-sm">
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
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-2/3 bg-gradient-to-t from-black/75 via-black/25 to-transparent lg:h-1/2" />

          {/* Mute (phones; computers use the player bar) */}
          <button
            onClick={onToggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className="absolute left-3 top-24 z-20 grid size-9 place-items-center rounded-full bg-black/30 text-white backdrop-blur-sm lg:hidden"
          >
            {muted ? <MuteIcon width={18} height={18} /> : <VolumeIcon width={18} height={18} />}
          </button>

          <CaptionBlock clip={clip} following={following} isOwn={isOwn} onFollow={onFollow} />

          {/* Phones: a thin progress line above the tab bar */}
          <div className="absolute inset-x-0 bottom-[68px] z-20 h-[3px] bg-white/20 lg:hidden" aria-hidden>
            <div className="h-full bg-white" style={{ width: `${duration ? (time / duration) * 100 : 0}%` }} />
          </div>

          {/* Computers: the player bar */}
          <PlayerControls
            time={time}
            duration={duration}
            paused={paused}
            muted={muted}
            volume={volume}
            speed={speed}
            onTogglePlay={togglePlay}
            onSeek={seek}
            onToggleMute={onToggleMute}
            onVolume={onVolume}
            onSpeed={onSpeed}
            onFullscreen={fullscreen}
          />
          <span className="sr-only" aria-live="off">{clock(time)} of {clock(duration)}</span>
        </div>

        {/* Action column: over the video, on the right */}
        <div className="absolute bottom-28 right-2.5 z-20 flex flex-col items-center gap-4 text-white lg:bottom-16 lg:right-24 lg:gap-3">
          <div className="relative mb-2">
            <Link href={`/u/${creator.username}`} aria-label={`@${creator.username}`}>
              <Avatar user={creator} size={46} ring />
            </Link>
            {!following && !isOwn && (
              <button
                onClick={onFollow}
                aria-label={`Follow @${creator.username}`}
                className="absolute -bottom-2.5 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-coral-fill text-white"
              >
                <PlusIcon width={13} height={13} strokeWidth={3} />
              </button>
            )}
          </div>
          <RailButton label={liked ? "Unlike video" : "Like video"} active={liked} onClick={() => like()} count={compact(clip.likes)} bounceKey={bounce}>
            <HeartIcon filled width={30} height={30} strokeWidth={0} className={liked ? "text-coral" : "text-white"} />
          </RailButton>
          <RailButton label="Read or add comments" onClick={onOpenComments} count={compact(clip.comments)}>
            <CommentIcon filled width={28} height={28} strokeWidth={0} />
          </RailButton>
          <RailButton label={saved ? "Remove from Favorites" : "Add to Favorites"} active={saved} onClick={onSave} count={compact(clip.saves)}>
            <BookmarkIcon filled width={26} height={26} strokeWidth={0} className={saved ? "text-amber-400" : "text-white"} />
          </RailButton>
          <RailButton label="Share video" onClick={onOpenShare} count={compact(clip.shares)}>
            <ShareIcon filled width={28} height={28} strokeWidth={0} />
          </RailButton>
          <span className="spin-slow mt-1 grid size-11 place-items-center rounded-full border-[6px] border-zinc-800 bg-zinc-900 lg:size-12" aria-hidden>
            <Avatar user={creator} size={22} />
          </span>
        </div>
      </div>
    </article>
  );
}

function RailButton({
  children, label, count, onClick, active, bounceKey,
}: { children: React.ReactNode; label: string; count: string; onClick: () => void; active?: boolean; bounceKey?: number }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={active} className="group flex flex-col items-center gap-0.5 drop-shadow-md">
      <span key={bounceKey} className={`lg:grid lg:size-12 lg:place-items-center lg:rounded-full lg:bg-black/30 lg:backdrop-blur-md lg:drop-shadow-none lg:transition-colors lg:group-hover:bg-black/45 ${bounceKey ? "like-bounce" : ""}`}>{children}</span>
      <span className="text-xs font-semibold">{count}</span>
    </button>
  );
}

function CaptionBlock({ clip, following, isOwn, onFollow }: { clip: Clip; following: boolean; isOwn: boolean; onFollow: () => void }) {
  const creator = clip.creator ?? creatorById(clip.creatorId);
  const [open, setOpen] = useState(false);
  const long = clip.caption.length > 70;
  return (
    <div className="absolute bottom-20 left-3 right-20 z-20 text-white lg:bottom-14 lg:left-5 lg:right-auto lg:max-w-[min(560px,55%)]">
      <div className="mb-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
        {clip.location && (
          <span className="inline-flex items-center gap-1 rounded-md bg-black/35 px-2 py-1 backdrop-blur-sm"><MapPinIcon width={12} height={12} /> {clip.location}</span>
        )}
        {clip.effect && (
          <span className="inline-flex items-center gap-1 rounded-md bg-black/35 px-2 py-1 backdrop-blur-sm"><SparklesIcon width={12} height={12} /> {clip.effect}</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Link href={`/u/${creator.username}`} className="inline-flex items-center gap-1.5 text-[15px] font-bold hover:underline">
          <Avatar user={creator} size={26} />
          {creator.username} {creator.verified && <VerifiedIcon />}
        </Link>
        {!isOwn && (
          <button onClick={onFollow} className={`hidden rounded-md px-3 py-0.5 text-[13px] font-semibold lg:inline-block ${following ? "bg-white/20" : "bg-coral-fill hover:bg-coral-fill-hover"}`}>
            {following ? "Following" : "Follow"}
          </button>
        )}
      </div>
      <p className={`mt-1 text-sm leading-snug ${open ? "" : "line-clamp-2"}`}>
        {captionParts(clip.caption).map((p, i) =>
          p.kind === "tag" ? (
            <Link key={i} href={`/tag/${p.text.slice(1).toLowerCase()}`} className="font-bold hover:underline">{p.text}</Link>
          ) : p.kind === "mention" ? (
            <Link key={i} href={`/u/${p.text.slice(1).toLowerCase()}`} className="font-bold hover:underline">{p.text}</Link>
          ) : (
            <span key={i}>{p.text}</span>
          )
        )}
      </p>
      {long && (
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-0.5 text-sm font-bold">{open ? "less" : "more"}</button>
      )}
      <div className="mt-2 flex items-center gap-2 overflow-hidden text-[13px]">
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
