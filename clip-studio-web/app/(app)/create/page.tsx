"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MusicIcon, RotateIcon, SparklesIcon, UploadIcon, XIcon, RadioIcon } from "@/components/icons";
import MusicSheet from "@/components/MusicSheet";
import { EFFECTS, drawFrame, type Effect } from "@/lib/effects";
import { MAX_SECONDS, readDuration, setDraft } from "@/lib/draft";
import { detectFace, loadFaceDetector, smoothBox } from "@/lib/faceTracker";
import { MusicPreview } from "@/lib/music";
import type { FaceBox } from "@/lib/effects";

type CamState = "starting" | "ready" | "denied" | "unsupported";

function pickMimeType() {
  const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

// Create: live camera with effects, record up to 30 s, or upload a video.
export default function CreatePage() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const recordedSecs = useRef(0);
  const effectRef = useRef<Effect>(EFFECTS[0]);
  const fileInput = useRef<HTMLInputElement>(null);
  const detector = useRef<Awaited<ReturnType<typeof loadFaceDetector>>>(null);
  const face = useRef<FaceBox | null>(null);
  const frameNo = useRef(0);
  const music = useRef<MusicPreview | null>(null);
  const countdownTimer = useRef(0);

  const [cam, setCam] = useState<CamState>("starting");
  const [cameraTry, setCameraTry] = useState(0);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [effect, setEffect] = useState<Effect>(EFFECTS[0]);
  const [showEffects, setShowEffects] = useState(true);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [timer, setTimer] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState<string | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  // Face tracking loads once, the first time a face effect is picked; what the badge shows
  // follows from that and the current effect.
  const [tracker, setTracker] = useState<"idle" | "ready" | "failed">("idle");
  const wantsFace = effect.kind === "face_filter";
  const ar = !wantsFace ? "off" : tracker === "ready" ? "tracking" : tracker === "failed" ? "fallback" : "loading";

  effectRef.current = effect;

  useEffect(() => {
    if (!wantsFace || tracker !== "idle") return;
    let cancelled = false;
    loadFaceDetector().then((d) => {
      if (cancelled) return;
      detector.current = d;
      setTracker(d ? "ready" : "failed");
    });
    return () => { cancelled = true; };
  }, [wantsFace, tracker]);

  // Start (or restart) the camera.
  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) { setCam("unsupported"); return; }
      setCam("starting");
      try {
        stream.current?.getTracks().forEach((t) => t.stop());
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } },
          audio: true,
        });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        setCam("ready");
      } catch {
        if (!cancelled) setCam("denied");
      }
    }
    start();
    return () => { cancelled = true; };
  }, [facing, cameraTry]);

  // Stop the camera when leaving the page.
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  useEffect(() => () => { music.current?.close(); music.current = null; }, []);

  // Leaving during a recording or its countdown throws it away. The page can stay in memory, so
  // otherwise it would still be recording on return, and then jump to the editor by itself.
  useEffect(() => () => {
    window.clearInterval(countdownTimer.current);
    setCountdown(0);
    const rec = recorder.current;
    recorder.current = null;
    if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); }
    setRecording(false);
  }, []);

  // Picking a sound plays it. It stops with the sheet, and plays again from the start while recording.
  const pickSound = (name: string | null) => {
    setSound(name);
    music.current ??= new MusicPreview();
    music.current.play(name, 0).catch(() => {});
  };
  const closeSounds = useCallback(() => { setSoundOpen(false); music.current?.stop(); }, []);

  // Draw the camera + effect onto the canvas every frame. The canvas is what gets recorded.
  useEffect(() => {
    let raf = 0;
    const loop = (t: number) => {
      const c = canvas.current;
      const v = video.current;
      const ctx = c?.getContext("2d");
      if (c && v && ctx && v.readyState >= 2) {
        // Track the face every other frame while a face effect is active.
        if (effectRef.current.kind === "face_filter" && detector.current && frameNo.current++ % 2 === 0) {
          face.current = smoothBox(face.current, detectFace(detector.current, v, c.width, c.height, performance.now()));
        }
        drawFrame(ctx, v, effectRef.current, { mirror: facing === "user", t, face: detector.current ? face.current : null });
      }
      if (recording) {
        const secs = (performance.now() - startedAt.current) / 1000;
        setElapsed(secs);
        if (secs >= MAX_SECONDS) stopRecording();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
     
  }, [facing, recording]);

  const finish = useCallback(async (blob: Blob, source: "camera" | "upload") => {
    const url = URL.createObjectURL(blob);
    const read = await readDuration(url);
    if (source === "upload" && !(Number.isFinite(read) && read > 0)) {
      URL.revokeObjectURL(url);
      setError("This browser can't open that video. Try another one, or save it as an MP4 (H.264) first.");
      return;
    }
    const duration = Number.isFinite(read) && read > 0 ? read : recordedSecs.current;
    setDraft({
      url, mimeType: blob.type || "video/webm", duration,
      trimStart: 0, trimEnd: Math.min(duration, MAX_SECONDS),
      effect: effectRef.current.slug, filter: "none", overlay: "none", texts: [], stickers: [], sound, source,
    });
    router.push("/create/edit");
  }, [router, sound]);

  const beginRecording = () => {
    const c = canvas.current;
    if (!c || !stream.current) return;
    const mimeType = pickMimeType();
    if (!mimeType) { setError("Recording isn't supported in this browser. Try uploading a video instead."); return; }
    const out = c.captureStream(30);
    // With a sound, the microphone stays off: it would record the music from the speakers, and
    // the finished clip gets the music added cleanly anyway.
    if (!sound) stream.current.getAudioTracks().forEach((t) => out.addTrack(t));
    const rec = new MediaRecorder(out, { mimeType, videoBitsPerSecond: 2_500_000 });
    chunks.current = [];
    setError(null);
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = () => finish(new Blob(chunks.current, { type: mimeType.split(";")[0] }), "camera");
    recorder.current = rec;
    rec.start(250);
    if (sound) (music.current ??= new MusicPreview()).play(sound, 0).catch(() => {});
    startedAt.current = performance.now();
    setElapsed(0);
    setRecording(true);
    setShowEffects(false);
  };

  function stopRecording() {
    recordedSecs.current = Math.min((performance.now() - startedAt.current) / 1000, MAX_SECONDS);
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    music.current?.stop();
    setRecording(false);
  }

  const onRecordPress = () => {
    if (recording) return stopRecording();
    if (countdown) return;
    if (sound) (music.current ??= new MusicPreview()).allow();
    if (!timer) return beginRecording();
    let n = 3;
    setCountdown(n);
    countdownTimer.current = window.setInterval(() => {
      n -= 1;
      if (n <= 0) { window.clearInterval(countdownTimer.current); setCountdown(0); beginRecording(); }
      else setCountdown(n);
    }, 1000);
  };

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) { setError("Choose a video file (MP4, WebM or MOV)."); return; }
    if (file.size > 50 * 1024 * 1024) { setError("That video is over 50 MB. Try a shorter clip."); return; }
    setError(null);
    finish(file, "upload");
  };

  const progress = Math.min(elapsed / MAX_SECONDS, 1);
  const R = 38;
  const C = 2 * Math.PI * R;

  return (
    <div className="relative flex-1 overflow-hidden bg-black text-white lg:my-6 lg:h-[calc(100dvh-3rem)] lg:w-auto lg:flex-none lg:self-center lg:aspect-[9/16] lg:rounded-3xl lg:shadow-2xl">
      <video ref={video} playsInline muted className="hidden" />
      <canvas ref={canvas} width={720} height={1280} className="absolute inset-0 h-full w-full object-cover" />

      {cam !== "ready" && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-8 text-center [&_button]:pointer-events-auto">
          {cam === "starting" ? (
            <p className="text-sm text-white/70">Starting camera…</p>
          ) : (
            <div>
              <p className="font-semibold">{cam === "denied" ? "Camera access is off" : "No camera available"}</p>
              <p className="mt-1 text-sm text-white/70">
                {cam === "denied" ? "Allow camera and microphone access in your browser to record, or upload a video." : "Upload a video from your device instead."}
              </p>
              <button onClick={() => fileInput.current?.click()} className="coral-gradient mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold">
                <UploadIcon width={18} height={18} /> Upload video
              </button>
              {cam === "denied" && (
                <button onClick={() => setCameraTry((n) => n + 1)} className="mx-auto mt-3 block rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold hover:bg-white/25">Try the camera again</button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),14px)]">
        <Link href="/" aria-label="Close" className="grid size-9 place-items-center rounded-full bg-black/30"><XIcon width={20} height={20} /></Link>
        {!recording && (
          <button onClick={() => setSoundOpen(true)} disabled={countdown > 0} aria-label={sound ? `Sound: ${sound}. Change sound` : "Add sound"}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3.5 py-2 text-sm font-semibold backdrop-blur disabled:opacity-40">
            <MusicIcon width={15} height={15} /> {sound ?? "Add sound"}
          </button>
        )}
        <span className="w-9" />
      </div>

      {/* Right tools */}
      <div className="absolute right-3 top-24 flex flex-col items-center gap-5 text-[10px] font-medium">
        <button onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} disabled={recording} className="flex flex-col items-center gap-1 disabled:opacity-40">
          <span className="grid size-10 place-items-center rounded-full bg-black/30"><RotateIcon width={20} height={20} /></span>Flip
        </button>
        <button onClick={() => setTimer((t) => !t)} disabled={recording} className="flex flex-col items-center gap-1 disabled:opacity-40">
          <span className={`grid size-10 place-items-center rounded-full ${timer ? "bg-coral" : "bg-black/30"} text-sm font-bold`}>3s</span>Timer
        </button>
        <button onClick={() => setShowEffects((s) => !s)} disabled={recording} className="flex flex-col items-center gap-1 disabled:opacity-40">
          <span className={`grid size-10 place-items-center rounded-full ${showEffects ? "bg-coral" : "bg-black/30"}`}><SparklesIcon width={20} height={20} /></span>Effects
        </button>
      </div>

      {countdown > 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-8xl font-bold drop-shadow-lg">{countdown}</div>
      )}

      {recording && (
        <div className="absolute left-1/2 top-[max(env(safe-area-inset-top),14px)] -translate-x-1/2 rounded-full bg-coral px-3 py-1 text-xs font-bold tabular-nums">
          ● {elapsed.toFixed(1)}s / {MAX_SECONDS}s
        </div>
      )}

      {ar !== "off" && !recording && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-[11px] font-semibold backdrop-blur">
          {ar === "loading" ? "Loading AR face tracking…" : ar === "tracking" ? (face.current ? "✓ AR tracking your face" : "Looking for a face…") : "AR not supported here: using fallback"}
        </div>
      )}

      {error && (
        <div className="absolute inset-x-4 top-20 rounded-xl bg-black/70 p-3 text-center text-sm">{error}</div>
      )}

      {/* Bottom: effects, record button, modes */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent pb-[max(env(safe-area-inset-bottom),16px)] pt-10">
        {showEffects && !recording && (
          <div className="no-scrollbar mb-4 flex gap-3 overflow-x-auto px-4">
            {EFFECTS.map((e) => (
              <button key={e.slug} onClick={() => setEffect(e)} className="flex w-16 shrink-0 flex-col items-center gap-1 text-[10px]">
                <span className={`grid size-14 place-items-center rounded-2xl text-xl ${effect.slug === e.slug ? "ring-2 ring-coral ring-offset-2 ring-offset-black" : ""}`} style={{ background: e.swatch }}>
                  {e.sticker ?? (e.overlay === "sparkles" ? "✨" : e.slug === "none" ? "⦸" : "")}
                </span>
                <span className="w-full truncate text-center">{e.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-around px-6">
          <button onClick={() => fileInput.current?.click()} disabled={recording} className="flex flex-col items-center gap-1 text-[11px] font-medium disabled:opacity-40">
            <span className="grid size-11 place-items-center rounded-xl border-2 border-white/80"><UploadIcon width={20} height={20} /></span>Upload
          </button>

          <button onClick={onRecordPress} disabled={cam !== "ready"} aria-label={recording ? "Stop recording" : "Start recording"} className="relative grid size-[88px] place-items-center disabled:opacity-40">
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 88 88" aria-hidden>
              <circle cx="44" cy="44" r={R} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="6" />
              <circle cx="44" cy="44" r={R} fill="none" stroke="#ff5b64" strokeWidth="6" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
            </svg>
            <span className={`bg-coral transition-all ${recording ? "size-8 rounded-lg" : "rec-pulse size-[66px] rounded-full"}`} />
          </button>

          <Link href="/live/studio" className={`flex flex-col items-center gap-1 text-[11px] font-medium ${recording ? "pointer-events-none opacity-40" : ""}`}>
            <span className="grid size-11 place-items-center rounded-xl border-2 border-white/80"><RadioIcon width={20} height={20} /></span>Go Live
          </Link>
        </div>
        <p className="mt-3 text-center text-[11px] text-white/70">
          {recording ? "Tap to stop" : `Tap to record · up to ${MAX_SECONDS}s${effect.kind === "face_filter" ? " · AR face effect" : ""}${sound ? " · mic off" : ""}`}
        </p>
      </div>

      <MusicSheet open={soundOpen} title="Add sound" none="No sound (use the microphone)" selected={sound} onPick={pickSound} onClose={closeSounds}
        note="Tap to listen. The sound plays while you record, and the microphone stays off." />

      <input ref={fileInput} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden"
        onChange={(e) => { onUpload(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
