"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

// False on the server and during hydration, true afterwards. Pages that show browser-only
// state (the recording draft, the camera) render nothing until it's true, so server and
// client HTML always match.
export function useMounted(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}
