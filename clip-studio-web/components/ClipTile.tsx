"use client";

import Link from "next/link";
import { useRef } from "react";
import { creatorById, type Clip } from "@/lib/mock";
import { compact } from "@/lib/format";
import Avatar from "./Avatar";
import { HeartIcon, PlayIcon } from "./icons";

// Portrait thumbnail used in grids (Explore, hashtags, profiles).
// Shows the clip's cover (or the first frame, if it has none) over its gradient, and plays a silent preview while the
// pointer rests on it (or it has keyboard focus).
// `details` adds the caption, creator and likes under the thumbnail, as on Explore.
export default function ClipTile({
  clip, label, badge, details = false,
}: { clip: Clip; label?: string; badge?: string; details?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const creator = clip.creator ?? creatorById(clip.creatorId);

  const preview = (on: boolean) => {
    const v = video.current;
    if (!v) return;
    if (on && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) v.play().catch(() => {});
    else if (clip.posterUrl) v.load(); // back to the cover
    else { v.pause(); v.currentTime = 1; }
  };

  return (
    <div>
      <Link
        href={`/clip/${clip.id}`}
        aria-label={`${clip.caption} by @${creator.username}, ${compact(clip.views)} views`}
        onMouseEnter={() => preview(true)}
        onMouseLeave={() => preview(false)}
        onFocus={() => preview(true)}
        onBlur={() => preview(false)}
        className="group relative block aspect-[3/4] overflow-hidden rounded-lg bg-surface-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-coral"
        style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 45%), hsl(${(clip.hue + 50) % 360} 55% 18%))` }}
      >
        <video
          ref={video}
          src={clip.posterUrl ? clip.videoUrl : `${clip.videoUrl}#t=1`}
          poster={clip.posterUrl ?? undefined}
          muted
          loop
          playsInline
          preload={clip.posterUrl ? "none" : "metadata"}
          className="h-full w-full object-cover"
          aria-hidden
        />
        {badge && <span className="absolute left-2 top-2 rounded bg-coral-fill px-1.5 py-0.5 text-[11px] font-bold text-white">{badge}</span>}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent p-2 pt-6 text-[12px] font-semibold text-white">
          <span className="inline-flex items-center gap-1"><PlayIcon width={12} height={12} /> {compact(clip.views)}</span>
          {label && <span className="truncate">{label}</span>}
        </div>
      </Link>
      {details && (
        <div className="mt-2 px-0.5">
          <p className="line-clamp-1 text-sm">{clip.caption}</p>
          <div className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
            <Link href={`/u/${creator.username}`} className="flex min-w-0 items-center gap-1.5 hover:text-fg">
              <Avatar user={creator} size={20} />
              <span className="truncate">{creator.username}</span>
            </Link>
            <span className="ml-auto inline-flex shrink-0 items-center gap-1"><HeartIcon width={14} height={14} /> {compact(clip.likes)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
