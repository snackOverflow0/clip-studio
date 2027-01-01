"use client";

import { useSyncExternalStore } from "react";

// Sound on or off and the volume, shared by the feeds and the clip pages, so turning the sound
// on once keeps it on. It starts off again after a reload, because browsers don't let a page
// play sound before someone has used it.
const quiet = { muted: true, volume: 1 };
let sound = quiet;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const set = (next: typeof quiet) => { sound = next; listeners.forEach((l) => l()); };

export const toggleMuted = () => set({ ...sound, muted: !sound.muted });
export const changeVolume = (volume: number) => set({ volume, muted: volume === 0 });
export const useSound = () => useSyncExternalStore(subscribe, () => sound, () => quiet);
