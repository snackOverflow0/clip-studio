"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_SECONDS } from "@/lib/draft";
import { clock } from "@/lib/format";

interface Props {
  url: string;
  duration: number;
  start: number;
  end: number;
  current: number;
  onChange: (start: number, end: number) => void;
  onSeek: (t: number) => void;
}

const FRAMES = 8;

// Filmstrip of frames with draggable trim handles (max 30 s between them) and a playhead.
export default function Timeline({ url, duration, start, end, current, onChange, onSeek }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const drag = useRef<"start" | "end" | null>(null);

  // Grab evenly spaced frames from the video for the filmstrip.
  useEffect(() => {
    if (!duration) return;
    let cancelled = false;
    const v = document.createElement("video");
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.crossOrigin = "anonymous";
    const c = document.createElement("canvas");
    c.width = 72;
    c.height = 128;
    const ctx = c.getContext("2d");
    const out: string[] = [];
    const grab = (i: number) => {
      if (cancelled || i >= FRAMES || !ctx) { if (!cancelled) setThumbs(out); return; }
      v.currentTime = Math.min(duration - 0.05, (duration / FRAMES) * (i + 0.5));
      v.onseeked = () => {
        const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
        const w = v.videoWidth * s;
        const h = v.videoHeight * s;
        ctx.drawImage(v, (c.width - w) / 2, (c.height - h) / 2, w, h);
        try { out.push(c.toDataURL("image/jpeg", 0.6)); } catch { out.push(""); }
        setThumbs([...out]);
        grab(i + 1);
      };
    };
    v.onloadeddata = () => grab(0);
    return () => { cancelled = true; };
  }, [url, duration]);

  const toTime = (clientX: number) => {
    const r = strip.current!.getBoundingClientRect();
    return Math.min(Math.max((clientX - r.left) / r.width, 0), 1) * duration;
  };

  // Moves one end of the selection to a time, keeping it between 1 second and the longest clip.
  const trimTo = (handle: "start" | "end", t: number) => {
    if (handle === "start") {
      const s = Math.min(t, end - 1);
      onChange(Math.max(s, end - MAX_SECONDS, 0), end);
    } else {
      const en = Math.max(t, start + 1);
      onChange(start, Math.min(en, start + MAX_SECONDS, duration));
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (drag.current && duration) trimTo(drag.current, toTime(e.clientX));
  };

  // Arrow keys move a handle by 0.1 s, or 1 s with Shift. Home and End go as far as they can.
  const onHandleKey = (e: React.KeyboardEvent, handle: "start" | "end") => {
    const step = e.shiftKey ? 1 : 0.1;
    const now = handle === "start" ? start : end;
    const to = { ArrowLeft: now - step, ArrowDown: now - step, ArrowRight: now + step, ArrowUp: now + step, Home: 0, End: duration }[e.key];
    if (to === undefined || !duration) return;
    e.preventDefault();
    trimTo(handle, to);
  };

  const pct = (t: number) => (duration ? (t / duration) * 100 : 0);

  return (
    <div>
      <div
        ref={strip}
        className="relative h-16 select-none touch-none"
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
        onClick={(e) => { if (!drag.current) onSeek(Math.min(Math.max(toTime(e.clientX), start), end)); }}
      >
        <div className="absolute inset-0 flex overflow-hidden rounded-lg bg-surface-2">
          {Array.from({ length: FRAMES }).map((_, i) => (
            <div key={i} className="h-full flex-1 bg-cover bg-center" style={{ backgroundImage: thumbs[i] ? `url(${thumbs[i]})` : undefined }} />
          ))}
        </div>
        {/* Dim the trimmed-off parts */}
        <div className="absolute inset-y-0 left-0 rounded-l-lg bg-black/60" style={{ width: `${pct(start)}%` }} />
        <div className="absolute inset-y-0 right-0 rounded-r-lg bg-black/60" style={{ width: `${100 - pct(end)}%` }} />
        {/* Selected range frame */}
        <div className="pointer-events-none absolute inset-y-0 rounded-md border-y-[3px] border-coral" style={{ left: `${pct(start)}%`, width: `${pct(end) - pct(start)}%` }} />
        {(["start", "end"] as const).map((h) => (
          <button
            key={h}
            role="slider"
            aria-label={h === "start" ? "Trim start" : "Trim end"}
            aria-valuemin={0}
            aria-valuemax={Number(duration.toFixed(1))}
            aria-valuenow={Number((h === "start" ? start : end).toFixed(1))}
            aria-valuetext={`${(h === "start" ? start : end).toFixed(1)} seconds`}
            onKeyDown={(e) => onHandleKey(e, h)}
            onPointerDown={(e) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = h; }}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            className={`absolute inset-y-0 z-10 grid w-4 cursor-ew-resize place-items-center bg-coral ${h === "start" ? "-translate-x-full rounded-l-md" : "rounded-r-md"}`}
            style={{ left: `${pct(h === "start" ? start : end)}%` }}
          >
            <span className="block h-5 w-0.5 rounded bg-white/90" />
          </button>
        ))}
        {/* Playhead */}
        <div className="pointer-events-none absolute -top-1 bottom-[-4px] z-20 w-0.5 rounded bg-fg" style={{ left: `${pct(current)}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted tabular-nums">
        <span>{clock(start)}</span>
        <span className="font-semibold text-fg">{(end - start).toFixed(1)}s selected</span>
        <span>{clock(end)}</span>
      </div>
    </div>
  );
}
