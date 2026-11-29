import Link from "next/link";
import type { Clip } from "@/lib/mock";
import { compact } from "@/lib/format";
import { PlayIcon } from "./icons";

// Portrait thumbnail used in grids (Discover, hashtags, profiles).
// Shows the video's first frame over the clip's gradient while it loads.
export default function ClipTile({ clip, label }: { clip: Clip; label?: string }) {
  return (
    <Link
      href={`/clip/${clip.id}`}
      className="group relative block aspect-[3/4] overflow-hidden rounded-xl bg-surface-2"
      style={{ background: `linear-gradient(160deg, hsl(${clip.hue} 60% 45%), hsl(${(clip.hue + 50) % 360} 55% 18%))` }}
    >
      <video
        src={`${clip.videoUrl}#t=1`}
        muted
        playsInline
        preload="metadata"
        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        aria-hidden
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent p-2 text-[11px] font-semibold text-white">
        <span className="inline-flex items-center gap-1"><PlayIcon width={11} height={11} /> {compact(clip.views)}</span>
        {label && <span className="truncate">{label}</span>}
      </div>
    </Link>
  );
}
