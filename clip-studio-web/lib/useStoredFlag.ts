"use client";

import { useCallback, useSyncExternalStore } from "react";

// A yes/no setting kept in localStorage (sidebar folded, sound on...). It reads the stored
// value without a setState-in-effect, stays false during server rendering, and keeps every
// component that uses the same key in step.
const listeners = new Set<() => void>();

function read(key: string) {
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

export function useStoredFlag(key: string): [boolean, (next: boolean) => void] {
  const subscribe = useCallback((cb: () => void) => {
    listeners.add(cb);
    window.addEventListener("storage", cb);
    return () => { listeners.delete(cb); window.removeEventListener("storage", cb); };
  }, []);
  const value = useSyncExternalStore(subscribe, () => read(key), () => false);
  const set = useCallback((next: boolean) => {
    try { localStorage.setItem(key, next ? "1" : "0"); } catch { /* storage blocked */ }
    listeners.forEach((l) => l());
  }, [key]);
  return [value, set];
}
