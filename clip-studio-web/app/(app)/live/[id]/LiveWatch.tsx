"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import Loading from "@/components/Loading";
import { EyeIcon, MuteIcon, ShareIcon, VolumeIcon, XIcon } from "@/components/icons";
import { LiveChat, LiveComposer, LiveHearts, addFloatingHeart, type ChatLine, type FloatingHeart } from "@/components/LiveOverlay";
import { useAuth } from "@/lib/auth";
import { compact } from "@/lib/format";
import { LiveReceiver, fetchLive, isOver, openLiveRoom, type LiveMessage, type LiveRoom } from "@/lib/live";
import { useLoad } from "@/lib/useLoad";

type Status = "connecting" | "playing" | "ended" | "trouble";

// Watching someone's LIVE: their camera arrives over WebRTC; chat and hearts are shared with
// everyone in the room. Anyone can watch; chatting and hearts need an account.
export default function LiveWatch() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session, user, requireAuth } = useAuth();
  const stream = useLoad(`live:${id}`, () => fetchLive(id));
  const video = useRef<HTMLVideoElement>(null);
  const room = useRef<LiveRoom | null>(null);
  const receiver = useRef<LiveReceiver | null>(null);
  const [myKey] = useState(() => `v-${Math.random().toString(36).slice(2, 10)}`);
  const [status, setStatus] = useState<Status>("connecting");
  const [viewers, setViewers] = useState(0);
  const [muted, setMuted] = useState(true);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [hearts, setHearts] = useState<FloatingHeart[]>([]);

  const onMessage = useCallback((m: LiveMessage) => {
    receiver.current?.handle(m);
    if (m.t === "chat") setLines((l) => [...l.slice(-40), { id: m.id, name: m.name, avatar: m.avatar, body: m.body, fromHost: m.from === stream?.hostId }]);
    else if (m.t === "heart") addFloatingHeart(setHearts, m.hue);
    else if (m.t === "end" && m.from === stream?.hostId) setStatus("ended");
  }, [stream?.hostId]);

  useEffect(() => {
    if (!stream || stream.status !== "live") return;
    const name = user?.username ?? "viewer";
    const r = openLiveRoom(stream.id, { key: myKey, name, host: false }, onMessage, (people) => {
      setViewers(people.filter((p) => !p.host).length);
    });
    room.current = r;
    receiver.current = new LiveReceiver(myKey, stream.hostId, r, (s) => {
      if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
      setStatus("playing");
    }, (state) => {
      if (state === "failed") setStatus("trouble");
      if (state === "connected") setStatus("playing");
    });
    // Ask the host for the video until it arrives (they may have missed the first ask).
    const ask = () => { if (!receiver.current?.connected) r.send({ t: "join", from: myKey }); };
    ask();
    const id = window.setInterval(ask, 4000);
    // No video? The host may be gone without having ended the LIVE, so stop saying "Connecting".
    const check = window.setInterval(async () => {
      if (receiver.current?.connected || !(await isOver(stream.id).catch(() => false))) return;
      if (receiver.current && !receiver.current.connected) setStatus("ended");
    }, 8000);
    return () => { window.clearInterval(id); window.clearInterval(check); receiver.current?.close(); receiver.current = null; r.close(); room.current = null; };
  }, [stream, myKey, user?.username, onMessage]);

  useEffect(() => { if (video.current) video.current.muted = muted; }, [muted]);

  const say = (body: string) => requireAuth(() => {
    if (!user || !session) return;
    const line = { id: `${Date.now()}-${myKey}`, name: user.username, avatar: user.avatarUrl ?? null, body };
    room.current?.send({ t: "chat", from: myKey, ...line });
    setLines((l) => [...l.slice(-40), line]);
  });
  const heart = () => requireAuth(() => {
    const hue = [356, 340, 10, 320][Math.floor(Math.random() * 4)];
    room.current?.send({ t: "heart", from: myKey, hue });
    addFloatingHeart(setHearts, hue);
  });
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: `${stream?.host?.username ?? "Someone"} is LIVE on Clip Studio`, url }); } catch { /* cancelled */ } }
    else { try { await navigator.clipboard.writeText(url); } catch { /* blocked */ } }
  };

  if (stream === undefined) return <Loading />;
  const over = !stream || stream.status === "ended" || status === "ended";

  return (
    <div className="relative flex-1 overflow-hidden bg-black text-white lg:my-4 lg:h-[calc(100dvh-2rem)] lg:w-auto lg:flex-none lg:self-center lg:aspect-[9/16] lg:rounded-2xl lg:shadow-2xl">
      <video ref={video} playsInline autoPlay muted className="absolute inset-0 h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/60" />

      <div className="absolute inset-x-0 top-0 flex items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),14px)]">
        {stream?.host && (
          <Link href={`/u/${stream.host.username}`} className="flex min-w-0 items-center gap-2 rounded-full bg-black/35 py-1 pl-1 pr-3 backdrop-blur">
            <Avatar user={stream.host} size={32} />
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{stream.host.username}</span>{stream.title && <span className="block max-w-40 truncate text-[11px] text-white/75">{stream.title}</span>}</span>
          </Link>
        )}
        {!over && <span className="rounded-md bg-coral-fill px-2 py-0.5 text-xs font-bold">LIVE</span>}
        {!over && <span className="inline-flex items-center gap-1 rounded-md bg-black/40 px-2 py-0.5 text-xs font-semibold" aria-label={`${viewers} watching`}><EyeIcon width={13} height={13} /> {compact(viewers)}</span>}
        <button onClick={() => router.push("/live")} aria-label="Leave" className="ml-auto grid size-10 place-items-center rounded-full bg-black/35"><XIcon width={20} height={20} /></button>
      </div>

      {over ? (
        <div className="absolute inset-0 grid place-items-center bg-black/70 p-8 text-center">
          <div>
            <p className="text-xl font-bold">{stream ? "This LIVE has ended" : "LIVE not found"}</p>
            <Link href="/live" className="mt-4 inline-block rounded-full bg-coral-fill px-6 py-2.5 text-sm font-semibold hover:bg-coral-fill-hover">See who&apos;s live</Link>
          </div>
        </div>
      ) : (
        <>
          {status !== "playing" && (
            <p className="absolute inset-x-8 top-1/3 rounded-xl bg-black/55 px-4 py-3 text-center text-sm backdrop-blur" role="status">
              {status === "trouble" ? "Can't reach the host's video from this network. Try another Wi-Fi or mobile data." : "Connecting to the LIVE…"}
            </p>
          )}
          {status === "playing" && muted && (
            <button onClick={() => setMuted(false)} className="absolute left-1/2 top-24 -translate-x-1/2 rounded-full bg-black/55 px-4 py-2 text-sm font-semibold backdrop-blur">Tap for sound</button>
          )}
          <LiveHearts hearts={hearts} />
          <LiveChat lines={lines} />
          <LiveComposer onSend={say} onHeart={heart} placeholder={session ? "Add a comment..." : "Log in to chat"} />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-around px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-2 text-[11px] font-medium">
            <button onClick={() => setMuted((m) => !m)} className="flex flex-col items-center gap-1">{muted ? <MuteIcon width={22} height={22} /> : <VolumeIcon width={22} height={22} />}{muted ? "Sound off" : "Sound on"}</button>
            <button onClick={share} className="flex flex-col items-center gap-1"><ShareIcon width={22} height={22} />Share</button>
          </div>
        </>
      )}
    </div>
  );
}
