"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { findTargets, loadBodyTracker, targetAt, type PoseDetector, type Target } from "@/lib/bodyTracker";
import { RotateIcon } from "./icons";

export type TrackerState = "loading" | "ready" | "unavailable";
export type CameraState = "starting" | "on" | "blocked" | "unsupported";

interface Props {
  /** Shots only count while the round is running. */
  live: boolean;
  /** Bumps each time the other player hits you: the screen flashes and the phone buzzes. */
  hitTakenKey: number;
  onHit: () => void;
  onCamera?: (s: CameraState) => void;
  onTracker?: (s: TrackerState) => void;
  muted?: boolean;
}

const COOLDOWN_MS = 450;

// A short synthesized "pew" (no audio files to load). Hits get a second, higher blip.
function zap(ctx: AudioContext, hit: boolean) {
  const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(1400, t);
  o.frequency.exponentialRampToValueAtTime(180, t + 0.16);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + 0.2);
  if (hit) {
    const o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o2.type = "square";
    o2.frequency.setValueAtTime(880, t + 0.08);
    o2.frequency.setValueAtTime(1320, t + 0.14);
    g2.gain.setValueAtTime(0.08, t + 0.08);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o2.connect(g2).connect(ctx.destination);
    o2.start(t + 0.08); o2.stop(t + 0.32);
  }
}

// The Laser Tag camera view: your camera, people in it outlined as targets, a crosshair in the
// middle and a fire button. A shot hits when the crosshair is on a person at that moment.
export default function LaserTagArena({ live, hitTakenKey, onHit, onCamera, onTracker, muted = false }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const tracker = useRef<PoseDetector | null>(null);
  const targets = useRef<Target[]>([]);
  const audio = useRef<AudioContext | null>(null);
  const lastShot = useRef(0);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [shown, setShown] = useState<Target[]>([]);
  const [locked, setLocked] = useState(false);
  const [shots, setShots] = useState<{ id: number; hit: boolean }[]>([]);
  const [flashKey, setFlashKey] = useState(0);

  // Camera.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { onCamera?.("unsupported"); return; }
      onCamera?.("starting");
      try {
        stream.current?.getTracks().forEach((t) => t.stop());
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); }
        onCamera?.("on");
      } catch {
        if (!cancelled) onCamera?.("blocked");
      }
    })();
    return () => { cancelled = true; };
  }, [facing, onCamera]);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  // Body tracking: load once, then look for people every animation frame.
  useEffect(() => {
    let cancelled = false;
    onTracker?.("loading");
    loadBodyTracker().then((d) => {
      if (cancelled) return;
      tracker.current = d;
      onTracker?.(d ? "ready" : "unavailable");
    });
    return () => { cancelled = true; };
  }, [onTracker]);

  useEffect(() => {
    let raf = 0;
    let lastTs = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const v = video.current, el = box.current, d = tracker.current;
      if (!v || !el || !d || ts - lastTs < 50) return;   // ~20 checks a second is plenty
      lastTs = ts;
      const found = findTargets(d, v, el.clientWidth, el.clientHeight, ts);
      // The front camera is shown mirrored, so mirror the boxes too.
      targets.current = facing === "user" ? found.map((t) => ({ ...t, x: 1 - t.x - t.w, head: { x: 1 - t.head.x, y: t.head.y } })) : found;
      setShown(targets.current);
      setLocked(!!targetAt(targets.current, 0.5, 0.5));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [facing]);

  // Being hit: flash and buzz.
  useEffect(() => {
    if (!hitTakenKey) return;
    navigator.vibrate?.(140);
    const id = window.setTimeout(() => setFlashKey(hitTakenKey), 0);
    return () => window.clearTimeout(id);
  }, [hitTakenKey]);

  const fire = useCallback(() => {
    const now = performance.now();
    if (!live || now - lastShot.current < COOLDOWN_MS) return;
    lastShot.current = now;
    const hit = !!targetAt(targets.current, 0.5, 0.5);
    if (!muted) {
      try {
        audio.current ??= new AudioContext();
        zap(audio.current, hit);
      } catch { /* no audio */ }
    }
    const id = now;
    setShots((s) => [...s.slice(-4), { id, hit }]);
    window.setTimeout(() => setShots((s) => s.filter((x) => x.id !== id)), 450);
    if (hit) onHit();
  }, [live, muted, onHit]);

  // Space or F fires (computers); tapping the view fires (phones).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === " " || e.key === "f" || e.key === "F") && !(e.target as HTMLElement)?.closest("input, textarea, button")) {
        e.preventDefault();
        fire();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fire]);

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-black" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest("button")) fire(); }}>
      <video ref={video} muted playsInline className={`absolute inset-0 h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />

      {/* Targets: corner brackets around each person; coral when the crosshair is on them */}
      {shown.map((t, i) => {
        const on = locked && targetAt([t], 0.5, 0.5);
        return (
          <div key={i} aria-hidden className={`laser-target pointer-events-none absolute ${on ? "is-locked" : ""}`}
            style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%`, width: `${t.w * 100}%`, height: `${t.h * 100}%` }} />
        );
      })}

      {/* Beam from the bottom of the screen to the crosshair, one per shot */}
      {shots.map((s) => (
        <span key={s.id} aria-hidden className={`laser-beam pointer-events-none absolute bottom-0 left-1/2 ${s.hit ? "is-hit" : ""}`} />
      ))}
      {shots.filter((s) => s.hit).map((s) => (
        <span key={`b${s.id}`} aria-hidden className="laser-burst pointer-events-none absolute left-1/2 top-1/2" />
      ))}

      {/* Crosshair */}
      <div aria-hidden className={`laser-crosshair pointer-events-none absolute left-1/2 top-1/2 ${locked ? "is-locked" : ""}`}>
        <span /><span /><span /><span />
      </div>

      {/* You got hit */}
      {flashKey > 0 && <div key={flashKey} aria-hidden className="laser-hit-flash pointer-events-none absolute inset-0" />}

      <button
        type="button"
        onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
        aria-label={facing === "user" ? "Use the back camera" : "Use the front camera"}
        className="absolute right-3 top-[max(calc(env(safe-area-inset-top)+64px),78px)] z-20 grid size-11 place-items-center rounded-full bg-black/45 text-white backdrop-blur"
      >
        <RotateIcon width={20} height={20} />
      </button>

      <button
        type="button"
        onClick={fire}
        disabled={!live}
        aria-label="Fire"
        className="laser-fire absolute bottom-[max(env(safe-area-inset-bottom),24px)] left-1/2 z-20 grid size-20 -translate-x-1/2 place-items-center rounded-full text-sm font-extrabold text-white disabled:opacity-40"
      >
        FIRE
      </button>
      <span role="status" className="sr-only">{locked ? "Target locked" : ""}</span>
    </div>
  );
}
