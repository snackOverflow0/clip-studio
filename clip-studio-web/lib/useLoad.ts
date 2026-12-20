"use client";

import { useEffect, useState } from "react";

// Loads async data for a screen. `undefined` while loading; reloads when `key` changes
// (and shows the loading state again for the new key, not the previous result).
export function useLoad<T>(key: string, load: () => Promise<T>): T | undefined {
  const [state, setState] = useState<{ key: string; value: T } | null>(null);
  useEffect(() => {
    let cancelled = false;
    load().then((value) => { if (!cancelled) setState({ key, value }); }).catch(() => { /* keep loading state */ });
    return () => { cancelled = true; };
    // `load` is a fresh closure each render; `key` says when the data should change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state && state.key === key ? state.value : undefined;
}
