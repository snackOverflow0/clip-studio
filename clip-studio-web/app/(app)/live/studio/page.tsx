"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { EyeIcon, LinkIcon, MuteIcon, RotateIcon, VolumeIcon, XIcon } from "@/components/icons";
import { LiveChat, LiveComposer, LiveHearts, addFloatingHeart, type ChatLine, type FloatingHeart } from "@/components/LiveOverlay";
import { useAuth } from "@/lib/auth";
import { compact } from "@/lib/format";
import { LiveBroadcaster, endLive, heartbeat, openLiveRoom, startLive, type LiveMessage, type LiveRoom, type LiveStream } from "@/lib/live";
import { hasSupabase } from "@/lib/supabase";

// Go LIVE: your camera and microphone go to everyone watching, in real time. Viewers, chat
// and hearts are real; the totals are saved when you end.
export default function LiveStudio() {
  const router = useRouter();
  const { session, user, ready, openLogin } = useAuth();
  const video = useRef<HTMLVideoElement>(null);
  const media = useRef<MediaStream | null>(null);
  const room = useRef<LiveRoom | null>(null);
  const caster = useRef<LiveBroadcaster | null>(null);
  const totals = useRef({ peak: 0, hearts: 0, comments: 0, viewers: 0 });
  const onAir = useRef<LiveStream | null>(null); // the LIVE to end if the host leaves
  const here = useRef(true);

  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [cam, setCam] = useState<"starting" | "on" | "off">("starting");
  const [cameraTry, setCameraTry] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [title, setTitle] = useState("");
  const [stream, setStream] = useState<LiveStream | null>(null);
  const [starting, setStarting] = useState(false);
  const [ended, setEnded] = useState<{ seconds: number; peak: number; hearts: number; comments: number } | null>(null);
  const [viewers, setViewers] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [hearts, setHearts] = useState<FloatingHeart[]>([]);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Camera + microphone preview.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: true });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        const old = media.current;
        media.current = s;
        s.getAudioTracks().forEach((t) => { t.enabled = micOn; });
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
        caster.current?.replaceStream(s);
        old?.getTracks().forEach((t) => t.stop());
        setCam("on");
      } catch {
        if (!cancelled) setCam("off");
      }
    })();
    return () => { cancelled = true; };
    // micOn is applied separately below; restarting the camera for it would drop viewers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing, cameraTry]);

  useEffect(() => { media.current?.getAudioTracks().forEach((t) => { t.enabled = micOn; }); }, [micOn]);
  useEffect(() => () => media.current?.getTracks().forEach((t) => t.stop()), []);

  const onMessage = useCallback((m: LiveMessage) => {
    caster.current?.handle(m);
    if (m.t === "chat") {
      totals.current.comments++;
      setLines((l) => [...l.slice(-40), { id: m.id, name: m.name, avatar: m.avatar, body: m.body }]);
    } else if (m.t === "heart") {
      totals.current.hearts++;
      addFloatingHeart(setHearts, m.hue);
    }
  }, []);

  // Leaving for another page ends the LIVE, because the camera stops. This page stays mounted in
  // the background, so it also goes back to the preview for next time. Keep this above the room's
  // effect: the goodbye has to go out before the room closes.
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      const s = onAir.current;
      onAir.current = null;
      if (s) {
        const { peak, hearts, comments } = totals.current;
        room.current?.send({ t: "end", from: s.hostId });
        endLive(s.id, { peak, hearts, comments }).catch(() => {});
      }
      setStream(null); setEnded(null); setLines([]); setHearts([]); setViewers(0);
    };
  }, []);

  // While live: the room, a clock, and a check-in every 10 s so the stream stays listed.
  useEffect(() => {
    if (!stream || !media.current) return;
    const hostKey = stream.hostId;
    const r = openLiveRoom(stream.id, { key: hostKey, name: user?.username ?? "host", host: true }, onMessage, (people) => {
      const watching = people.filter((p) => !p.host);
      totals.current.viewers = watching.length;
      totals.current.peak = Math.max(totals.current.peak, watching.length);
      setViewers(watching.length);
      caster.current?.dropMissing(new Set(watching.map((p) => p.key)));
    });
    room.current = r;
    caster.current = new LiveBroadcaster(hostKey, media.current, r);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const beat = window.setInterval(() => {
      const t = totals.current;
      heartbeat(stream.id, { viewers: t.viewers, peak: t.peak, hearts: t.hearts, comments: t.comments }).catch(() => {});
    }, 10_000);
    return () => {
      window.clearInterval(tick); window.clearInterval(beat);
      caster.current?.close(); caster.current = null;
      r.close(); room.current = null;
    };
  }, [stream, user?.username, onMessage]);

  // Closing the tab ends the stream too (best effort; the 30 s check-in window covers the rest).
  useEffect(() => {
    if (!stream) return;
    const bye = () => { room.current?.send({ t: "end", from: stream.hostId }); };
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, [stream]);

  const goLive = async () => {
    if (!session) { openLogin(); return; }
    setStarting(true); setError("");
    try {
      const s = await startLive(session.user.id, title);
      if (!here.current) { await endLive(s.id, { peak: 0, hearts: 0, comments: 0 }); return; } // left while it was starting
      onAir.current = s;
      totals.current = { peak: 0, hearts: 0, comments: 0, viewers: 0 };
      const t = Date.now();
      setStartedAt(t); setNow(t);
      setStream(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't go live.");
    } finally { setStarting(false); }
  };

  const end = async () => {
    if (!stream) { router.back(); return; }
    const t = totals.current;
    onAir.current = null;
    room.current?.send({ t: "end", from: stream.hostId });
    setEnded({ seconds: Math.round((Date.now() - startedAt) / 1000), peak: t.peak, hearts: t.hearts, comments: t.comments });
    setStream(null);
    media.current?.getTracks().forEach((tr) => tr.stop());
    await endLive(stream.id, { peak: t.peak, hearts: t.hearts, comments: t.comments }).catch(() => {});
  };

  const say = (body: string) => {
    if (!stream || !user) return;
    const line = { id: `${Date.now()}-host`, name: user.username, avatar: user.avatarUrl ?? null, body };
    room.current?.send({ t: "chat", from: stream.hostId, ...line });
    setLines((l) => [...l.slice(-40), { ...line, fromHost: true }]);
  };
  const heart = () => {
    const hue = [356, 340, 10, 320][Math.floor(Math.random() * 4)];
    if (stream) room.current?.send({ t: "heart", from: stream.hostId, hue });
    addFloatingHeart(setHearts, hue);
  };

  const shareUrl = stream && typeof window !== "undefined" ? `${window.location.origin}/live/${stream.id}` : "";
  const copy = async () => { try { await navigator.clipboard.writeText(shareUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ } };

  const secs = stream ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
  const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

  if (ended) {
    return (
      <main className="grid flex-1 place-items-center bg-charcoal p-8 text-center text-white">
        <div>
          <p className="text-sm text-white/60">LIVE ended</p>
          <p className="mt-2 text-4xl font-bold tabular-nums">{clock(ended.seconds)}</p>
          <div className="mt-6 grid grid-cols-3 gap-6">
            <div><p className="text-xl font-bold">{compact(ended.peak)}</p><p className="text-xs text-white/60">Most viewers</p></div>
            <div><p className="text-xl font-bold">{compact(ended.hearts)}</p><p className="text-xs text-white/60">Hearts</p></div>
            <div><p className="text-xl font-bold">{compact(ended.comments)}</p><p className="text-xs text-white/60">Comments</p></div>
          </div>
          <button onClick={() => router.push("/live")} className="mt-8 rounded-full bg-coral-fill px-8 py-3 text-sm font-semibold hover:bg-coral-fill-hover">Done</button>
        </div>
      </main>
    );
  }

  if (!hasSupabase) {
    return <main className="grid flex-1 place-items-center p-8 text-center text-sm text-muted">LIVE needs the Supabase connection (see README).</main>;
  }

  return (
    <div className="relative flex-1 overflow-hidden bg-black text-white lg:my-4 lg:h-[calc(100dvh-2rem)] lg:w-auto lg:flex-none lg:self-center lg:aspect-[9/16] lg:rounded-2xl lg:shadow-2xl">
      <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />
      {cam === "off" && <div className="absolute inset-0 bg-charcoal" />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/60" />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),14px)]">
        {stream ? (
          <>
            <span className="rounded-md bg-coral-fill px-2 py-0.5 text-xs font-bold">● LIVE</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-black/40 px-2 py-0.5 text-xs font-semibold" aria-label={`${viewers} watching`}><EyeIcon width={13} height={13} /> {compact(viewers)}</span>
            <span className="text-xs tabular-nums text-white/80">{clock(secs)}</span>
          </>
        ) : (
          <span className="rounded-md bg-black/40 px-2 py-0.5 text-xs font-semibold">Preview</span>
        )}
        <button onClick={end} aria-label={stream ? "End LIVE" : "Close"} className="ml-auto grid size-10 place-items-center rounded-full bg-black/35"><XIcon width={20} height={20} /></button>
      </div>

      {!stream && (
        <div className="absolute inset-x-5 top-1/3 rounded-2xl bg-black/55 p-4 backdrop-blur-md">
          {ready && !session ? (
            <div className="text-center">
              <p className="font-semibold">Log in to go LIVE</p>
              <button onClick={() => openLogin()} className="mt-3 h-11 w-full rounded-full bg-coral-fill text-sm font-bold hover:bg-coral-fill-hover">Log in</button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                {user && <Avatar user={user} size={40} />}
                <div><p className="text-sm font-semibold">@{user?.username ?? "…"}</p><p className="text-xs text-white/70">{cam === "on" ? "Camera and mic ready" : cam === "starting" ? "Starting camera…" : "Camera unavailable"}</p></div>
              </div>
              <label htmlFor="live-title" className="sr-only">Title</label>
              <input id="live-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Add a title to your LIVE"
                className="mt-3 h-10 w-full rounded-lg bg-white/15 px-3 text-sm outline-none placeholder:text-white/60 focus:ring-2 focus:ring-coral/60" />
              <button onClick={goLive} disabled={starting || cam !== "on"} className="mt-3 h-11 w-full rounded-full bg-coral-fill text-sm font-bold hover:bg-coral-fill-hover disabled:opacity-50">
                {starting ? "Starting…" : "Go LIVE"}
              </button>
              {cam === "off" && (
                <div role="alert" className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <p>Allow the camera and microphone for this site, then try again.</p>
                  <button onClick={() => { setCam("starting"); setCameraTry((n) => n + 1); }} className="h-10 shrink-0 rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25">Try again</button>
                </div>
              )}
              {error && <p role="alert" className="mt-2 text-xs text-coral-ink">{error}</p>}
            </>
          )}
        </div>
      )}

      <LiveHearts hearts={hearts} />

      {stream && (
        <>
          {lines.length === 0 && viewers === 0 && (
            <p className="absolute inset-x-6 top-24 rounded-xl bg-black/45 px-3 py-2 text-center text-xs backdrop-blur">You&apos;re live. Share your link so people can watch.</p>
          )}
          <LiveChat lines={lines} />
          <LiveComposer onSend={say} onHeart={heart} placeholder="Say something to your viewers..." />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-around px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-2 text-[11px] font-medium">
            <button onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} className="flex flex-col items-center gap-1"><RotateIcon width={22} height={22} />Flip</button>
            <button onClick={() => setMicOn((m) => !m)} aria-pressed={!micOn} className="flex flex-col items-center gap-1">{micOn ? <VolumeIcon width={22} height={22} /> : <MuteIcon width={22} height={22} />}{micOn ? "Mic on" : "Mic off"}</button>
            <button onClick={copy} className="flex flex-col items-center gap-1"><LinkIcon width={22} height={22} />{copied ? "Copied" : "Link"}</button>
            <button onClick={end} className="rounded-full bg-coral-fill px-6 py-2.5 text-sm font-bold hover:bg-coral-fill-hover">End</button>
          </div>
        </>
      )}
      {!stream && <Link href="/live" className="absolute bottom-6 left-1/2 -translate-x-1/2 text-sm font-semibold text-white/80 hover:text-white">See who&apos;s live</Link>}
    </div>
  );
}
