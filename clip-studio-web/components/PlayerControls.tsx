"use client";

import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";
import { FullscreenIcon, MuteIcon, PauseIcon, PlayIcon, VolumeIcon } from "./icons";

const SPEEDS = [0.5, 1, 1.5, 2];

interface Props {
  time: number;
  duration: number;
  paused: boolean;
  muted: boolean;
  volume: number;
  speed: number;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onToggleMute: () => void;
  onVolume: (v: number) => void;
  onSpeed: (s: number) => void;
  onFullscreen: () => void;
}

// The player bar along the bottom of the video on computers. The seek line is always
// visible; the buttons fade in while the pointer is over the video, while something in the
// bar has keyboard focus, or while the clip is paused.
export default function PlayerControls({
  time, duration, paused, muted, volume, speed,
  onTogglePlay, onSeek, onToggleMute, onVolume, onSpeed, onFullscreen,
}: Props) {
  const [speedOpen, setSpeedOpen] = useState(false);
  const speedRef = useRef<HTMLDivElement>(null);
  const pct = duration ? Math.min(100, (time / duration) * 100) : 0;
  const shownVolume = muted ? 0 : volume;

  useEffect(() => {
    if (!speedOpen) return;
    const close = (e: MouseEvent) => { if (!speedRef.current?.contains(e.target as Node)) setSpeedOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSpeedOpen(false);
    document.addEventListener("click", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", esc); };
  }, [speedOpen]);

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 hidden px-3 pb-2 text-white lg:block">
      {/* Seek line: thin until hovered, coral where you've watched */}
      <div className="group/seek relative flex h-4 items-center">
        <div className="pointer-events-none absolute inset-x-0 h-[3px] rounded-full bg-white/25 transition-[height] group-hover/seek:h-[5px]">
          <div className="h-full rounded-full bg-coral" style={{ width: `${pct}%` }} />
        </div>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.05}
          value={Math.min(time, duration || 1)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Video progress"
          aria-valuetext={`${clock(time)} of ${clock(duration)}`}
          className="seek relative h-4 w-full cursor-pointer appearance-none bg-transparent"
        />
      </div>

      <div className="flex items-center gap-1 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/video:opacity-100 data-[paused=true]:opacity-100" data-paused={paused}>
        <button onClick={onTogglePlay} aria-label={paused ? "Play" : "Pause"} className="grid size-8 place-items-center rounded-md hover:bg-white/15">
          {paused ? <PlayIcon width={18} height={18} /> : <PauseIcon width={18} height={18} />}
        </button>
        <span className="px-1 text-xs font-semibold tabular-nums">{clock(time)} / {clock(duration)}</span>

        <div className="ml-auto flex items-center gap-1">
          <div ref={speedRef} className="relative">
            <button onClick={() => setSpeedOpen((o) => !o)} aria-haspopup="menu" aria-expanded={speedOpen} aria-label={`Speed ${speed}x`}
              className="h-8 rounded-md px-2 text-xs font-bold tabular-nums hover:bg-white/15">
              {speed}x
            </button>
            {speedOpen && (
              <div role="menu" aria-label="Playback speed" className="fade-in absolute bottom-full right-0 mb-2 w-24 rounded-lg bg-black/85 p-1 backdrop-blur">
                {[...SPEEDS].reverse().map((s) => (
                  <button key={s} role="menuitemradio" aria-checked={s === speed}
                    onClick={() => { onSpeed(s); setSpeedOpen(false); }}
                    className={`block w-full rounded-md px-3 py-1.5 text-left text-xs font-semibold hover:bg-white/15 ${s === speed ? "text-coral" : ""}`}>
                    {s}x
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="group/vol flex items-center">
            <input
              type="range" min={0} max={1} step={0.05}
              value={shownVolume}
              onChange={(e) => onVolume(Number(e.target.value))}
              aria-label="Volume"
              className="volume w-0 cursor-pointer appearance-none bg-transparent opacity-0 transition-all group-focus-within/vol:mr-1 group-focus-within/vol:w-16 group-focus-within/vol:opacity-100 group-hover/vol:mr-1 group-hover/vol:w-16 group-hover/vol:opacity-100"
              style={{ ["--fill" as string]: `${shownVolume * 100}%` }}
            />
            <button onClick={onToggleMute} aria-label={muted ? "Unmute" : "Mute"} className="grid size-8 place-items-center rounded-md hover:bg-white/15">
              {muted || volume === 0 ? <MuteIcon width={18} height={18} /> : <VolumeIcon width={18} height={18} />}
            </button>
          </div>

          <button onClick={onFullscreen} aria-label="Full screen" className="grid size-8 place-items-center rounded-md hover:bg-white/15">
            <FullscreenIcon width={18} height={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
