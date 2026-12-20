"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "./icons";

type Theme = "light" | "dark";

// The theme lives on <html data-theme> (set before paint by ThemeScript), so read it from there
// and re-render whenever it changes, even when another toggle on the page changed it.
function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

// Switches between the light and dark designs and remembers the choice.
// `withLabel` shows the words too (sidebar); without it, an icon button (page headers).
export default function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
  const theme = useSyncExternalStore<Theme>(subscribe, current, () => "dark");

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("cs-theme", next); } catch { /* storage blocked */ }
  };

  if (withLabel) {
    return (
      <button onClick={toggle} role="switch" aria-checked={theme === "dark"} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[15px] font-semibold hover:bg-surface">
        {theme === "dark" ? <MoonIcon width={22} height={22} /> : <SunIcon width={22} height={22} />}
        <span className="flex-1 text-left">Dark mode</span>
        <span aria-hidden className={`relative h-5 w-9 rounded-full transition-colors ${theme === "dark" ? "bg-coral-fill" : "bg-light-gray"}`}>
          <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${theme === "dark" ? "left-[18px]" : "left-0.5"}`} />
        </span>
      </button>
    );
  }

  return (
    <button onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} className="rounded-full p-1.5 hover:bg-surface">
      {theme === "dark" ? <SunIcon width={20} height={20} /> : <MoonIcon width={20} height={20} />}
    </button>
  );
}
