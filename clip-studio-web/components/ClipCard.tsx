"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "@/lib/mock";
import { creatorById } from "@/lib/mock";
import { captionParts, clock, compact } from "@/lib/format";
import { isTypingTarget } from "@/lib/keys";
import Avatar from "./Avatar";
import PlayerControls from "./PlayerControls";
import {
  BookmarkIcon, CommentIcon, HeartIcon, MapPinIcon, MusicIcon, MuteIcon, PlayIcon, PlusIcon,
  ShareIcon, SparklesIcon, VerifiedIcon, VolumeIcon,
} from "./icons";

interface Props {
  clip: Clip;
  active: boolean;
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
}

// One clip in the feed.
// Phones: the video fills the screen, the action column floats over it on the right.
// Computers: the clip plays on a rounded "stage" whose background is a blurred, live copy of
// the frame (so wide and tall videos both sit well), with the action column beside the
// video and a player bar (seek, time, speed, volume, full screen) along its bottom edge.
export default function ClipCard({
  clip, active, muted, volume, speed, liked, saved, following, isOwn = false,
  onToggleMute, onVolume, onSpeed, onLike, onSave, onFollow, onOpenComments, onOpenShare,
}: Props) {
  const creator = clip.creator ?? creatorById(clip.creatorId);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const ambient = useRef<HTMLCanvasElement>(null);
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

  // Ambient backdrop: copy the current frame into a tiny canvas a few times a second.
  // CSS blurs and dims it, so the stage glows with the clip's own colours.
  useEffect(() => {
    if (!active) return;
    const v = video.current;
    const c = ambient.current;
    const ctx = c?.getContext("2d");
    if (!v || !c || !ctx) return;
    const paint = () => { if (v.readyState >= 2) ctx.drawImage(v, 0, 0, c.width, c.height); };
    paint();
    v.addEventListener("loadeddata", paint);
    v.addEventListener("seeked", paint);
    const id = window.setInterval(() => { if (!v.paused) paint(); }, 350);
    return () => { window.clearInterval(id); v.removeEventListener("loadeddata", paint); v.removeEventListener("seeked", paint); };
  }, [active]);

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
      <div ref={stage} className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black lg:gap-4 lg:rounded-2xl">
        {/* Stage backdrop: the clip's gradient, then the blurred live frame on top of it */}
        <div
          aria-hidden
          className="absolute inset-0 hidden lg:block"
          style={{ background: `radial-gradient(120% 90% at 50% 40%, hsl(${clip.hue} 45% 22%), hsl(${(clip.hue + 50) % 360} 40% 6%))` }}
        />
        <canvas ref={ambient} width={18} height={32} aria-hidden
          className="pointer-events-none absolute inset-[-8%] hidden h-[116%] w-[116%] scale-110 opacity-60 blur-[70px] saturate-150 lg:block" />
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-black/35 lg:block" />

        {/* The video itself: full screen on phones, a 9:16 frame on the stage on computers */}
        <div className="group/video absolute inset-0 overflow-hidden lg:relative lg:inset-auto lg:aspect-[9/16] lg:h-full lg:max-w-[calc(100%-6rem)] lg:rounded-xl lg:shadow-[0_0_80px_rgba(0,0,0,0.45)]">
          <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 30%), hsl(${(clip.hue + 50) % 360} 55% 12%))` }} />
          <video
            ref={video}
            src={clip.videoUrl}
            poster={clip.posterUrl ?? undefined}
            className="absolute inset-0 h-full w-full object-cover"
            loop
            muted={muted}
            playsInline
            preload={active ? "auto" : "metadata"}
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

        {/* Action column: over the video on phones, beside it on the stage on computers */}
        <div className="absolute bottom-28 right-2.5 z-20 flex flex-col items-center gap-4 text-white lg:relative lg:bottom-auto lg:right-auto lg:mb-6 lg:gap-3 lg:self-end">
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
      <span key={bounceKey} className={`lg:grid lg:size-12 lg:place-items-center lg:rounded-full lg:bg-white/12 lg:backdrop-blur-md lg:drop-shadow-none lg:transition-colors lg:group-hover:bg-white/20 ${bounceKey ? "like-bounce" : ""}`}>{children}</span>
      <span className="text-xs font-semibold">{count}</span>
    </button>
  );
}

function CaptionBlock({ clip, following, isOwn, onFollow }: { clip: Clip; following: boolean; isOwn: boolean; onFollow: () => void }) {
  const creator = clip.creator ?? creatorById(clip.creatorId);
  const [open, setOpen] = useState(false);
  const long = clip.caption.length > 70;
  return (
    <div className="absolute bottom-20 left-3 right-20 z-20 text-white lg:bottom-14 lg:right-4">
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
