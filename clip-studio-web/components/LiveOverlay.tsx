"use client";

import { useState, type FormEvent } from "react";
import Avatar from "./Avatar";
import { HeartIcon, SmileIcon } from "./icons";
import type { Creator } from "@/lib/mock";

export interface ChatLine { id: string; name: string; avatar: string | null; body: string; fromHost?: boolean }
export interface FloatingHeart { id: number; drift: number; hue: number }

/** The last few chat messages over the video, newest at the bottom. */
export function LiveChat({ lines }: { lines: ChatLine[] }) {
  return (
    <ul className="pointer-events-none absolute bottom-36 left-3 right-20 space-y-2" aria-live="polite" aria-label="Live chat">
      {lines.slice(-7).map((m) => {
        const u: Creator = { id: m.id, username: m.name, displayName: m.name, bio: "", followers: 0, following: 0, likes: 0, hue: (m.name.charCodeAt(0) * 37) % 360, avatarUrl: m.avatar };
        return (
          <li key={m.id} className="fade-in flex items-start gap-2">
            <Avatar user={u} size={30} />
            <div className="rounded-2xl bg-black/35 px-3 py-1.5 backdrop-blur-sm">
              <p className="text-[11px] font-semibold text-white/80">{m.name}{m.fromHost && <span className="ml-1 rounded bg-coral-fill px-1 text-[9px] text-white">HOST</span>}</p>
              <p className="text-sm [overflow-wrap:anywhere]">{m.body}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Hearts rising on the right, one per heart anyone sends. */
export function LiveHearts({ hearts }: { hearts: FloatingHeart[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute bottom-32 right-4 h-72 w-14">
      {hearts.map((h) => (
        <span key={h.id} className="float-up absolute bottom-0 right-2" style={{ ["--drift" as string]: `${h.drift}px`, color: `hsl(${h.hue} 95% 65%)` } as React.CSSProperties}>
          <HeartIcon filled strokeWidth={0} width={30} height={30} />
        </span>
      ))}
    </div>
  );
}

/** Comment box plus the heart button. */
export function LiveComposer({ onSend, onHeart, disabled, placeholder = "Add a comment..." }: { onSend: (text: string) => void; onHeart: () => void; disabled?: boolean; placeholder?: string }) {
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    onSend(body);
    setText("");
  };
  return (
    <form onSubmit={submit} className="absolute bottom-[88px] left-3 right-3 flex items-center gap-2">
      <div className="flex h-11 flex-1 items-center rounded-full bg-black/40 px-4 backdrop-blur">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={150} placeholder={placeholder} aria-label="Add a comment" disabled={disabled}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/60" />
        <SmileIcon width={20} height={20} className="text-white/80" />
      </div>
      <button type="button" onClick={onHeart} aria-label="Send a heart" className="grid size-11 place-items-center rounded-full bg-black/40 text-coral active:scale-90">
        <HeartIcon filled strokeWidth={0} width={22} height={22} />
      </button>
    </form>
  );
}

/** Adds a heart that floats up for ~2.6 s. */
export function addFloatingHeart(set: React.Dispatch<React.SetStateAction<FloatingHeart[]>>, hue?: number) {
  const id = Date.now() + Math.random();
  set((h) => [...h.slice(-24), { id, drift: Math.round(Math.random() * 60 - 30), hue: hue ?? [356, 340, 10, 320][Math.floor(Math.random() * 4)] }]);
  window.setTimeout(() => set((h) => h.filter((x) => x.id !== id)), 2600);
}
