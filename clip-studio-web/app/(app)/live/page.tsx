"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { EyeIcon, GiftIcon, HeartIcon, MoreIcon, RotateIcon, ShareIcon, SmileIcon, XIcon } from "@/components/icons";
import { creatorById, liveChat, me } from "@/lib/mock";
import { compact } from "@/lib/format";

interface Msg { id: number; userId: string; body: string }
interface Heart { id: number; drift: number; hue: number }

// Go Live: camera, LIVE badge and viewers, streaming chat, floating hearts, gifts and End.
export default function LivePage() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [camOk, setCamOk] = useState<boolean | null>(null);
  const [live, setLive] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [viewers, setViewers] = useState(0);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const [text, setText] = useState("");
  const [ended, setEnded] = useState(false);
  const [title, setTitle] = useState("");
  const counter = useRef(0);
  const heartCount = useRef(0);
  const [totalHearts, setTotalHearts] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        stream.current?.getTracks().forEach((t) => t.stop());
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: true });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
        setCamOk(true);
      } catch {
        if (!cancelled) setCamOk(false);
      }
    })();
    return () => { cancelled = true; };
  }, [facing]);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  const addHeart = () => {
    const id = ++counter.current;
    heartCount.current++;
    setHearts((h) => [...h.slice(-20), { id, drift: Math.round(Math.random() * 60 - 30), hue: [356, 340, 10, 320][id % 4] }]);
    window.setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 2600);
  };

  // Simulated audience while live: viewers join, chat flows, hearts float up.
  useEffect(() => {
    if (!live) return;
    const tick = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    const crowd = window.setInterval(() => setViewers((v) => Math.max(1, v + Math.round(Math.random() * 90 - 20))), 1500);
    let i = 0;
    const chat = window.setInterval(() => {
      const m = liveChat[i % liveChat.length];
      i++;
      setMsgs((list) => [...list.slice(-7), { id: ++counter.current, userId: m.userId, body: m.body }]);
    }, 2200);
    const love = window.setInterval(() => { if (Math.random() > 0.35) addHeart(); }, 700);
    return () => { [tick, crowd, chat, love].forEach((id) => window.clearInterval(id)); };
  }, [live]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setMsgs((list) => [...list.slice(-7), { id: ++counter.current, userId: me.id, body }]);
    setText("");
  };

  const end = () => {
    setLive(false);
    setEnded(true);
    setTotalHearts(heartCount.current);
    stream.current?.getTracks().forEach((t) => t.stop());
  };

  const share = async () => {
    const url = `${window.location.origin}/live`;
    if (navigator.share) { try { await navigator.share({ title: "I'm live on Clip Studio", url }); } catch { /* cancelled */ } }
    else { try { await navigator.clipboard.writeText(url); } catch { /* ignore */ } }
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  if (ended) {
    return (
      <main className="grid flex-1 place-items-center bg-charcoal p-8 text-center text-white lg:my-6 lg:rounded-3xl">
        <div>
          <p className="text-sm uppercase tracking-widest text-white/60">Live ended</p>
          <p className="mt-2 text-4xl font-bold tabular-nums">{mm}:{ss}</p>
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div><p className="text-xl font-bold">{compact(viewers * 3)}</p><p className="text-xs text-white/60">Viewers</p></div>
            <div><p className="text-xl font-bold">{compact(totalHearts)}</p><p className="text-xs text-white/60">Hearts</p></div>
            <div><p className="text-xl font-bold">{msgs.length + 12}</p><p className="text-xs text-white/60">Comments</p></div>
          </div>
          <button onClick={() => router.push("/")} className="coral-gradient mt-8 rounded-full px-8 py-3 text-sm font-semibold">Done</button>
        </div>
      </main>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden bg-black text-white lg:my-6 lg:h-[calc(100dvh-3rem)] lg:w-auto lg:flex-none lg:self-center lg:aspect-[9/16] lg:rounded-3xl lg:shadow-2xl">
      <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />
      {camOk === false && (
        <div className="absolute inset-0" style={{ background: "linear-gradient(160deg,#ff8b91,#7c3aed 55%,#17191f)" }} />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60" />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),14px)]">
        {live ? (
          <>
            <span className="coral-gradient rounded-md px-2 py-0.5 text-xs font-bold">● LIVE</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-black/40 px-2 py-0.5 text-xs font-semibold"><EyeIcon width={13} height={13} /> {compact(viewers)}</span>
            <span className="text-xs tabular-nums text-white/80">{mm}:{ss}</span>
          </>
        ) : (
          <span className="rounded-md bg-black/40 px-2 py-0.5 text-xs font-semibold">Preview</span>
        )}
        <button onClick={() => (live ? end() : router.back())} aria-label="Close" className="ml-auto grid size-9 place-items-center rounded-full bg-black/30"><XIcon width={20} height={20} /></button>
      </div>

      {!live && (
        <div className="absolute inset-x-6 top-1/3 rounded-2xl bg-black/45 p-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Avatar user={me} size={40} />
            <div><p className="text-sm font-semibold">@{me.username}</p><p className="text-xs text-white/70">{camOk === false ? "Camera unavailable: you can still go live with audio" : "Ready when you are"}</p></div>
          </div>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Add a title to your live"
            className="mt-3 h-10 w-full rounded-lg bg-white/15 px-3 text-sm outline-none placeholder:text-white/60" />
          <button onClick={() => { setLive(true); setViewers(1); }} className="coral-gradient mt-3 h-11 w-full rounded-full text-sm font-bold">Go Live</button>
        </div>
      )}

      {/* Floating hearts */}
      <div className="pointer-events-none absolute bottom-32 right-4 h-72 w-14">
        {hearts.map((h) => (
          <span key={h.id} className="float-up absolute bottom-0 right-2" style={{ ["--drift" as string]: `${h.drift}px`, color: `hsl(${h.hue} 95% 65%)` } as React.CSSProperties}>
            <HeartIcon filled strokeWidth={0} width={30} height={30} />
          </span>
        ))}
      </div>

      {live && (
        <>
          {/* Chat */}
          <ul className="absolute bottom-36 left-3 right-20 space-y-2" aria-live="polite">
            {msgs.map((m) => {
              const u = creatorById(m.userId);
              return (
                <li key={m.id} className="fade-in flex items-start gap-2">
                  <Avatar user={u} size={30} />
                  <div className="rounded-2xl bg-black/30 px-3 py-1.5 backdrop-blur-sm">
                    <p className="text-[11px] font-semibold text-white/80">{u.username}</p>
                    <p className="text-sm">{m.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Comment box */}
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="absolute bottom-[88px] left-3 right-3 flex items-center gap-2">
            <div className="flex h-11 flex-1 items-center rounded-full bg-black/40 px-4 backdrop-blur">
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={150} placeholder="Add a comment..." aria-label="Add a comment"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-white/60" />
              <SmileIcon width={20} height={20} className="text-white/80" />
            </div>
            <button type="button" onClick={addHeart} aria-label="Send a heart" className="grid size-11 place-items-center rounded-full bg-black/40 text-coral"><HeartIcon filled strokeWidth={0} width={22} height={22} /></button>
            <button type="button" aria-label="Send a gift" className="grid size-11 place-items-center rounded-full bg-black/40"><GiftIcon width={22} height={22} /></button>
          </form>

          {/* Bottom tools */}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-around px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-2 text-[11px] font-medium">
            <button onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} className="flex flex-col items-center gap-1"><RotateIcon width={22} height={22} />Rotate</button>
            <button onClick={share} className="flex flex-col items-center gap-1"><ShareIcon width={22} height={22} />Share</button>
            <button className="flex flex-col items-center gap-1"><MoreIcon width={22} height={22} />More</button>
            <button onClick={end} className="coral-gradient rounded-full px-6 py-2.5 text-sm font-bold">End</button>
          </div>
        </>
      )}
    </div>
  );
}
