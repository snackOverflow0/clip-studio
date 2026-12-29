// The clip being created, kept in memory while moving between Create → Edit → Publish.
// (Lost on refresh; that's fine until uploads go to Supabase Storage.)

import { cancelExport } from "./exportClip";

export interface TextLayer { id: string; text: string; x: number; y: number; color: string; size: number }
export interface StickerLayer { id: string; emoji: string; x: number; y: number; size: number }

export interface Draft {
  url: string;               // object URL of the recorded or uploaded video
  mimeType: string;
  duration: number;          // seconds, full length of the file
  trimStart: number;
  trimEnd: number;           // trimEnd - trimStart <= 30
  effect: string;            // effect slug applied while recording
  filter: string;            // color filter chosen in the editor (slug)
  overlay: string;           // motion/texture effect chosen in the editor (slug)
  texts: TextLayer[];
  stickers: StickerLayer[];
  sound: string | null;
  source: "camera" | "upload";
}

export const MAX_SECONDS = 30;

let current: Draft | null = null;

// Pages stay mounted in the background after you leave them, so they need to hear about changes.
let clipNo = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
export function onDraftChange(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
/** Goes up with every new clip. Used as a key, so a page starts fresh for each one. */
export const draftNumber = () => clipNo;

export function setDraft(d: Draft) {
  cancelExport();
  if (current && current.url !== d.url) URL.revokeObjectURL(current.url);
  current = d;
  clipNo++;
  changed();
}

export function getDraft(): Draft | null {
  return current;
}

export function updateDraft(patch: Partial<Draft>) {
  if (!current) return;
  current = { ...current, ...patch };
  changed();
}

export function clearDraft() {
  cancelExport();
  if (current) URL.revokeObjectURL(current.url);
  current = null;
  clipNo++;
  changed();
}

/** Reads a video file's duration in seconds, or 0 when this browser can't show its picture. */
export function readDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      // Some formats, such as an iPhone's HEVC in some browsers, load with the sound only.
      if (!v.videoWidth) { resolve(0); return; }
      // MediaRecorder webm files can report Infinity until seeked; nudge to get the real length.
      if (v.duration === Infinity) {
        v.currentTime = 1e9;
        v.ontimeupdate = () => { v.ontimeupdate = null; resolve(v.duration); };
      } else {
        resolve(v.duration);
      }
    };
    v.onerror = () => resolve(0);
    v.src = url;
  });
}
