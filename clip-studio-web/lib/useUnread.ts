"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { countUnreadNotifications } from "./data";
import { countUnread } from "./messages";

// How many notifications and messages are waiting, for the badge on Inbox. The sidebar and the
// tab bar share one number. It is checked on every page change and once a minute while visible.
const CHECK_EVERY = 60_000;
const none = { uid: "", count: 0 };
let state = none;
let checkedAt = 0;
let checkNo = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Counts again now, for example after something was read. */
export async function refreshUnread(uid: string) {
  const mine = ++checkNo;
  checkedAt = Date.now();
  const [notifications, messages] = await Promise.all([countUnreadNotifications(uid), countUnread(uid)]);
  if (mine !== checkNo) return; // a newer check is on its way
  state = { uid, count: notifications + messages };
  listeners.forEach((l) => l());
}

export function useUnread(uid: string | null | undefined): number {
  const path = usePathname();
  useEffect(() => {
    if (!uid) return;
    const check = () => {
      if (document.hidden || (state.uid === uid && Date.now() - checkedAt < 1000)) return;
      refreshUnread(uid).catch(() => {});
    };
    check();
    const timer = window.setInterval(check, CHECK_EVERY);
    document.addEventListener("visibilitychange", check);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [uid, path]);
  const s = useSyncExternalStore(subscribe, () => state, () => none);
  return uid && s.uid === uid ? s.count : 0;
}
