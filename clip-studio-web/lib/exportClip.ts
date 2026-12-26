// Turns a draft into the finished video. The trimmed part plays once, off screen, onto a canvas
// with every edit drawn in, and that canvas (plus the sound) is recorded. It takes about as long
// as the clip, so it starts when you leave the editor and runs while you write the caption.

import type { Draft } from "./draft";
import { createCompositor } from "./compose";
import { loadTrack, startLoop } from "./music";

export interface ExportedClip { blob: Blob; mimeType: string; duration: number }
export interface ExportState { status: "idle" | "running" | "done" | "failed"; progress: number }

const WIDTH = 720, HEIGHT = 1280;
const STALL_MS = 15_000;

/** Is anything different from the original file? If not, the original is posted as it is. */
export function hasEdits(d: Draft): boolean {
  return d.trimStart > 0.05 || d.trimEnd < d.duration - 0.05 || d.filter !== "none" || d.overlay !== "none"
    || d.texts.length > 0 || d.stickers.length > 0 || !!(d.sound && loadTrack(d.sound));
}

// H.264 MP4 first: it plays everywhere. Firefox records WebM only.
function recordingType(): string {
  const types = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

const once = (el: HTMLVideoElement, event: string, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const t = window.setTimeout(() => reject(new Error("The video took too long to load.")), STALL_MS);
  const done = (fn: () => void) => () => { window.clearTimeout(t); fn(); };
  el.addEventListener(event, done(resolve), { once: true, signal });
  el.addEventListener("error", done(() => reject(new Error("This video can't be opened."))), { once: true, signal });
  signal.addEventListener("abort", done(() => reject(new Error("Cancelled"))), { once: true });
});

async function render(d: Draft, signal: AbortSignal, onProgress: (p: number) => void): Promise<ExportedClip> {
  const type = recordingType();
  if (!type) throw new Error("This browser can't save edited videos. Try the latest Chrome, Edge or Safari.");

  // Created before the first await, while the tap that started the export still allows sound.
  const audio = new AudioContext();
  audio.resume().catch(() => {});
  const video = document.createElement("video");
  const cleanup = new AbortController();
  let recorder: MediaRecorder | null = null;
  try {
    video.playsInline = true;
    video.preload = "auto";
    video.src = d.url;
    // Safari only decodes videos that are on the page.
    video.setAttribute("aria-hidden", "true");
    video.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    const loaded = once(video, "loadeddata", signal);
    document.body.appendChild(video);

    const sound = audio.createMediaStreamDestination();
    // Goes to the recording, not the speakers. The limiter stops loud clips plus music distorting.
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.ratio.value = 20; limiter.attack.value = 0.002;
    limiter.connect(sound);
    audio.createMediaElementSource(video).connect(limiter);
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH; canvas.height = HEIGHT;
    const [draw, music] = await Promise.all([createCompositor(canvas, d), d.sound ? loadTrack(d.sound) : null, loaded]);

    if (d.trimStart > 0.01) {
      const sought = once(video, "seeked", signal);
      video.currentTime = d.trimStart;
      await sought;
    }
    draw(video);

    const stream = canvas.captureStream(30);
    sound.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const rec = recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000, audioBitsPerSecond: 128_000 });
    const chunks: Blob[] = [];
    const stopped = new Promise<void>((resolve, reject) => {
      rec.onstop = () => resolve();
      rec.onerror = () => reject(new Error("The video couldn't be saved."));
    });
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

    await video.play();
    rec.start(500);
    if (music) startLoop(audio, music, limiter);

    const length = d.trimEnd - d.trimStart;
    await new Promise<void>((resolve, reject) => {
      let raf = 0, last = -1, moved = performance.now();
      const finish = (error?: Error) => { cancelAnimationFrame(raf); if (error) reject(error); else resolve(); };
      const frame = () => {
        if (video.ended || video.currentTime >= d.trimEnd) return finish();
        const now = performance.now();
        if (video.currentTime !== last) { last = video.currentTime; moved = now; }
        else if (now - moved > STALL_MS) return finish(new Error("The video stopped while it was being saved."));
        draw(video);
        onProgress(Math.min(1, (video.currentTime - d.trimStart) / length));
        raf = requestAnimationFrame(frame);
      };
      // Browsers stop drawing in a hidden tab, so wait there instead of recording a frozen picture.
      const onVisibility = () => {
        if (document.hidden) {
          cancelAnimationFrame(raf);
          video.pause(); audio.suspend().catch(() => {});
          if (rec.state === "recording") rec.pause();
        } else {
          if (rec.state === "paused") rec.resume();
          audio.resume().catch(() => {});
          video.play().catch(() => finish(new Error("The video couldn't continue.")));
          moved = performance.now();
          raf = requestAnimationFrame(frame);
        }
      };
      document.addEventListener("visibilitychange", onVisibility, { signal: cleanup.signal });
      signal.addEventListener("abort", () => finish(new Error("Cancelled")), { once: true, signal: cleanup.signal });
      if (document.hidden) onVisibility(); else raf = requestAnimationFrame(frame);
    });

    video.pause();
    rec.stop();
    await stopped;
    const mimeType = type.split(";")[0];
    return { blob: new Blob(chunks, { type: mimeType }), mimeType, duration: length };
  } finally {
    cleanup.abort();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    audio.close().catch(() => {});
  }
}

// ---------------------------------------------------------------- the current export

const IDLE: ExportState = { status: "idle", progress: 0 };
let state = IDLE;
let job: { key: string; result: Promise<ExportedClip>; abort: AbortController } | null = null;
const listeners = new Set<() => void>();

function set(next: ExportState) { state = next; listeners.forEach((l) => l()); }
export const exportState = () => state;
export const idleExportState = () => IDLE;
export function onExportState(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export function cancelExport() {
  job?.abort.abort();
  job = null;
  set(IDLE);
}

/** The finished video for a draft. Starts the export, or returns the one already made for these edits. */
export function exportDraft(d: Draft): Promise<ExportedClip> {
  const key = JSON.stringify([d.url, d.trimStart, d.trimEnd, d.filter, d.overlay, d.texts, d.stickers, d.sound]);
  if (job?.key === key && state.status !== "failed") return job.result;
  cancelExport();

  const abort = new AbortController();
  const mine = () => job?.abort === abort;
  const result = hasEdits(d)
    ? render(d, abort.signal, (progress) => { if (mine()) set({ status: "running", progress }); })
    : fetch(d.url).then((r) => r.blob()).then((blob) => ({ blob, mimeType: d.mimeType || blob.type || "video/webm", duration: d.duration }));
  job = { key, result, abort };
  set({ status: "running", progress: 0 });
  result.then(
    () => { if (mine()) set({ status: "done", progress: 1 }); },
    () => { if (mine()) set({ status: "failed", progress: 0 }); },
  );
  return result;
}
