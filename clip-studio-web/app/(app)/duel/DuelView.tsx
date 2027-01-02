"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import LaserTagArena, { type CameraState, type TrackerState } from "@/components/LaserTagArena";
import { CheckIcon, LinkIcon, MuteIcon, VolumeIcon, XIcon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { cancelDuel, createDuel, fetchDuel, finishDuel, joinDuel, newCode, openDuelLink, type DuelLink, type DuelMessage } from "@/lib/duel";
import { hasSupabase } from "@/lib/supabase";

type Phase = "lobby" | "waiting" | "joining" | "countdown" | "playing" | "result";
const COUNTDOWN_MS = 3500;

interface Result { mine: number; theirs: number; outcome: "win" | "lose" | "draw"; saved: boolean }

// Laser Tag live duel. One player makes a room and shares its code (or link), the other joins
// with it; both point their phone cameras at each other. Hits are scored by whoever lands
// them and sent to the other player straight away; the final score is saved to the duel.
// Add ?demo to the address to play between two tabs without an account.
export default function DuelView() {
  const params = useSearchParams();
  const router = useRouter();
  const { session, user, ready, requireAuth } = useAuth();
  const demo = params.has("demo") || !hasSupabase;
  const [localId] = useState(() => `guest-${Math.random().toString(36).slice(2, 8)}`);
  const me = demo ? localId : session?.user.id ?? "";
  const myName = user?.username ?? (demo ? "Player" : "");

  const [phase, setPhase] = useState<Phase>("lobby");
  const [duelId, setDuelId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [isHost, setIsHost] = useState(false);
  const [rival, setRival] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(60);
  const [startAt, setStartAt] = useState(0);
  const [now, setNow] = useState(0);
  const [myHits, setMyHits] = useState(0);
  const [taken, setTaken] = useState(0);
  const [hitKey, setHitKey] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState(params.get("join")?.toUpperCase() ?? "");
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState<CameraState>("starting");
  const [tracker, setTracker] = useState<TrackerState>("loading");

  const link = useRef<DuelLink | null>(null);
  const started = useRef(false);
  const score = useRef({ mine: 0, taken: 0 });
  useEffect(() => { score.current = { mine: myHits, taken }; }, [myHits, taken]);

  // Refs the message handler and the clock read, so the channel isn't reopened on every change.
  const isHostRef = useRef(false), meRef = useRef(""), nameRef = useRef(""), secondsRef = useRef(60), duelIdRef = useRef<string | null>(null), phaseRef = useRef<Phase>("lobby");
  useEffect(() => { isHostRef.current = isHost; meRef.current = me; nameRef.current = myName; secondsRef.current = seconds; duelIdRef.current = duelId; phaseRef.current = phase; });


  const endAt = startAt + seconds * 1000;
  const secondsLeft = Math.max(0, Math.ceil((endAt - now) / 1000));
  const countdown = Math.max(0, Math.ceil((startAt - now) / 1000));

  // The round is over: show the local score at once, then save it and show the stored one.
  const finishRound = useCallback(() => {
    setPhase("result");
    const { mine, taken: theirs } = score.current;
    link.current?.send({ t: "done", from: meRef.current, hits: mine, taken: theirs });
    setResult({ mine, theirs, outcome: mine > theirs ? "win" : mine < theirs ? "lose" : "draw", saved: false });
    const id = duelIdRef.current;
    if (demo || !id) return;
    // Give the other side's last hit a moment to arrive before saving.
    window.setTimeout(async () => {
      try {
        const { mine: m, taken: t } = score.current;
        const d = await finishDuel(id, m, t);
        const host = isHostRef.current;
        setResult({
          mine: host ? d.hostHits : d.guestHits,
          theirs: host ? d.guestHits : d.hostHits,
          outcome: d.winnerId === null ? "draw" : d.winnerId === meRef.current ? "win" : "lose",
          saved: true,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save the result.");
      }
    }, 1200);
  }, [demo]);

  // One clock for the countdown and the round; it moves countdown -> playing -> result.
  useEffect(() => {
    if (phase !== "countdown" && phase !== "playing") return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endAt) finishRound();
      else if (t >= startAt) setPhase((p) => (p === "countdown" ? "playing" : p));
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, startAt, endAt, finishRound]);

  const begin = useCallback((inMs: number, secs: number) => {
    if (started.current) return;
    started.current = true;
    setSeconds(secs);
    setStartAt(Date.now() + inMs);
    setNow(Date.now());
    setPhase("countdown");
  }, []);

  const onMessage = useCallback((m: DuelMessage) => {
    if (m.t === "hello") {
      setRival(m.name);
      // The host answers a hello by starting the round; the guest keeps saying hello until then.
      if (isHostRef.current && !started.current) {
        link.current?.send({ t: "start", from: meRef.current, at: COUNTDOWN_MS, seconds: secondsRef.current });
        begin(COUNTDOWN_MS, secondsRef.current);
      }
      if (!isHostRef.current) link.current?.send({ t: "hello", from: meRef.current, name: nameRef.current });
    } else if (m.t === "start") {
      begin(m.at, m.seconds);
    } else if (m.t === "hit") {
      setTaken((t) => Math.max(t, m.hits));
      setHitKey((k) => k + 1);
    } else if (m.t === "done") {
      setTaken((t) => Math.max(t, m.hits));
    } else if (m.t === "bye") {
      setError("The other player left.");
    }
  }, [begin]);

  // Open the line once there's a room, say hello until the round starts, close on leave.
  useEffect(() => {
    if (!duelId) return;
    const l = openDuelLink(duelId, meRef.current, onMessage, demo);
    link.current = l;
    const hello = () => { if (!started.current) l.send({ t: "hello", from: meRef.current, name: nameRef.current }); };
    hello();
    const id = window.setInterval(hello, 1500);
    return () => { window.clearInterval(id); l.send({ t: "bye", from: meRef.current }); l.close(); link.current = null; };
  }, [duelId, demo, onMessage]);

  // While waiting, the host also checks the room: a guest who joined shows up there too.
  useEffect(() => {
    if (phase !== "waiting" || demo || !duelId) return;
    const id = window.setInterval(async () => {
      const d = await fetchDuel(duelId);
      if (d?.status === "live" && !started.current) {
        link.current?.send({ t: "start", from: me, at: COUNTDOWN_MS, seconds: d.seconds });
        begin(COUNTDOWN_MS, d.seconds);
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [phase, demo, duelId, me, begin]);

  const onHit = useCallback(() => {
    setMyHits((h) => {
      const next = h + 1;
      link.current?.send({ t: "hit", from: meRef.current, hits: next });
      return next;
    });
  }, []);

  // Practice rounds don't need an account.
  const gate = (fn: () => void) => (demo ? fn() : requireAuth(fn));

  const host = () => gate(async () => {
    setError("");
    try {
      if (demo) {
        const c = newCode();
        setCode(c); setDuelId(c);
      } else {
        const d = await createDuel(me, seconds);
        setCode(d.code); setDuelId(d.id);
      }
      setIsHost(true);
      setPhase("waiting");
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't make a room."); }
  });

  const join = (e?: FormEvent) => {
    e?.preventDefault();
    const c = joinCode.trim().toUpperCase();
    if (c.length !== 6) { setError("Codes are 6 letters and numbers."); return; }
    gate(async () => {
      setError("");
      setPhase("joining");
      try {
        const id = demo ? c : await joinDuel(c);
        setCode(c); setIsHost(false); setDuelId(id);
      } catch (err) {
        setPhase("lobby");
        setError(err instanceof Error ? err.message : "Couldn't join.");
      }
    });
  };

  const again = useCallback(() => {
    started.current = false;
    setDuelId(null); setCode(""); setIsHost(false); setRival(null); setMyHits(0); setTaken(0); setResult(null); setError(""); setStartAt(0);
    setPhase("lobby");
  }, []);

  // Leaving the page closes a room nobody joined yet, so its code can't lead anyone into an
  // empty duel. This page stays mounted in the background, so it also goes back to the start.
  useEffect(() => () => {
    if (isHostRef.current && phaseRef.current === "waiting" && !demo && duelIdRef.current) cancelDuel(duelIdRef.current);
    again();
  }, [demo, again]);

  const shareUrl = typeof window !== "undefined" && code ? `${window.location.origin}/duel?join=${code}${demo ? "&demo" : ""}` : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ }
  };

  const inGame = phase === "countdown" || phase === "playing" || phase === "result";

  return (
    <div data-fullwidth className="relative flex min-h-0 flex-1 bg-black text-white">
      {inGame || phase === "waiting" ? (
        <div className="relative mx-auto h-full w-full lg:my-4 lg:max-w-[min(100%,calc((100dvh-2rem)*9/16))] lg:overflow-hidden lg:rounded-2xl">
          <LaserTagArena live={phase === "playing"} hitTakenKey={hitKey} onHit={onHit} onCamera={setCamera} onTracker={setTracker} muted={muted} />

          {/* Scoreboard */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between bg-gradient-to-b from-black/70 to-transparent px-4 pb-10 pt-[max(env(safe-area-inset-top),14px)]">
            <div>
              <p className="text-xs font-semibold text-white/70">You</p>
              <p className="text-3xl font-extrabold tabular-nums">{myHits}</p>
            </div>
            <div className="text-center">
              <p className="text-xs font-semibold text-white/70">{phase === "waiting" ? "Waiting" : "Time"}</p>
              <p className={`text-3xl font-extrabold tabular-nums ${phase === "playing" && secondsLeft <= 10 ? "text-coral" : ""}`}>
                {phase === "waiting" ? "--" : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`}
              </p>
            </div>
            <div className="text-right">
              <p className="max-w-28 truncate text-xs font-semibold text-white/70">{rival ? `@${rival}` : "Rival"}</p>
              <p className="text-3xl font-extrabold tabular-nums">{taken}</p>
            </div>
          </div>

          <div className="absolute left-3 top-[max(calc(env(safe-area-inset-top)+64px),78px)] z-20 flex gap-2">
            <button type="button" onClick={() => router.push("/")} aria-label="Leave the duel" className="grid size-11 place-items-center rounded-full bg-black/45 backdrop-blur"><XIcon width={20} height={20} /></button>
            <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Sound on" : "Sound off"} className="grid size-11 place-items-center rounded-full bg-black/45 backdrop-blur">
              {muted ? <MuteIcon width={20} height={20} /> : <VolumeIcon width={20} height={20} />}
            </button>
          </div>

          {/* Status lines: camera, tracking */}
          {(camera === "blocked" || camera === "unsupported" || tracker === "unavailable" || tracker === "loading") && (
            <p className="absolute inset-x-6 top-1/3 z-10 rounded-xl bg-black/65 px-4 py-3 text-center text-sm backdrop-blur">
              {camera === "blocked" ? "Allow the camera to play: it's how you aim."
                : camera === "unsupported" ? "This browser can't open the camera."
                : tracker === "unavailable" ? "Body tracking can't run on this device, so hits can't be detected."
                : "Loading body tracking…"}
            </p>
          )}

          {phase === "waiting" && (
            <div className="absolute inset-x-4 bottom-36 z-20 rounded-2xl bg-black/75 p-4 text-center backdrop-blur">
              <p className="text-sm text-white/75">Room code</p>
              <p className="mt-1 font-mono text-4xl font-bold tracking-[0.25em]">{code}</p>
              <p className="mt-2 text-sm text-white/75">Your rival opens Laser Tag and types this code, or opens your link.</p>
              <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25">
                {copied ? <CheckIcon width={16} height={16} /> : <LinkIcon width={16} height={16} />} {copied ? "Link copied" : "Copy invite link"}
              </button>
            </div>
          )}

          {phase === "countdown" && (
            <div aria-live="assertive" className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
              <p key={countdown} className="fade-in text-8xl font-extrabold drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]">{countdown || "GO"}</p>
            </div>
          )}

          {phase === "result" && result && (
            <div className="absolute inset-0 z-30 grid place-items-center bg-black/70 p-6 backdrop-blur-sm">
              <div className="w-full max-w-xs text-center">
                <p className={`text-5xl font-extrabold ${result.outcome === "win" ? "text-coral" : ""}`}>
                  {result.outcome === "win" ? "You win" : result.outcome === "lose" ? "You lose" : "Draw"}
                </p>
                <p className="mt-4 text-6xl font-extrabold tabular-nums">{result.mine}<span className="mx-3 text-white/40">:</span>{result.theirs}</p>
                <p className="mt-2 text-sm text-white/70">
                  {rival ? `vs @${rival}` : ""}{result.saved ? " · Saved to your duels" : demo ? " · Practice round, not saved" : " · Saving…"}
                </p>
                <button type="button" onClick={again} className="mt-6 h-12 w-full rounded-full bg-coral-fill font-bold hover:bg-coral-fill-hover">Play again</button>
                <Link href="/" className="mt-3 block text-sm font-semibold text-white/75 hover:text-white">Back to For You</Link>
              </div>
            </div>
          )}
        </div>
      ) : (
        <main className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-10">
          <h1 className="text-4xl font-extrabold">Laser Tag</h1>
          <p className="mt-2 text-white/75">
            Real-life laser tag with your camera. Aim the crosshair at your rival and fire. A shot counts when it lands on a person; most hits when time runs out wins.
          </p>

          {ready && !session && !demo && (
            <p className="mt-6 rounded-xl bg-white/10 p-3 text-sm">You need an account to play a live duel. <Link href="/duel?demo" className="font-semibold text-coral-ink underline">Try a practice round</Link> between two tabs instead.</p>
          )}

          <div className="mt-8 rounded-2xl bg-white/[0.06] p-5">
            <h2 className="font-bold">Start a duel</h2>
            <label className="mt-3 flex items-center justify-between text-sm text-white/75">
              Round length
              <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="rounded-lg bg-white/10 px-3 py-2 font-semibold text-white">
                <option value={30}>30 seconds</option>
                <option value={60}>1 minute</option>
                <option value={120}>2 minutes</option>
              </select>
            </label>
            <button type="button" onClick={host} disabled={phase === "joining"} className="mt-4 h-12 w-full rounded-full bg-coral-fill font-bold hover:bg-coral-fill-hover disabled:opacity-50">Make a room</button>
          </div>

          <form onSubmit={join} className="mt-4 rounded-2xl bg-white/[0.06] p-5">
            <h2 className="font-bold">Join a duel</h2>
            <label htmlFor="duel-code" className="mt-1 block text-sm text-white/75">Room code</label>
            <div className="mt-2 flex gap-2">
              <input id="duel-code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
                placeholder="ABC123" autoComplete="off" inputMode="text" maxLength={6}
                className="h-12 min-w-0 flex-1 rounded-xl bg-white/10 px-4 font-mono text-lg tracking-[0.2em] text-white outline-none placeholder:text-white/30 focus:ring-2 focus:ring-coral/60" />
              <button type="submit" disabled={phase === "joining"} className="h-12 shrink-0 rounded-xl bg-white px-5 font-bold text-charcoal disabled:opacity-50">{phase !== "joining" ? "Join" : duelId ? "Waiting…" : "Joining…"}</button>
            </div>
          </form>

          {phase === "joining" && duelId && (
            <div role="status" className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-white/10 p-3 text-sm">
              <p>You&apos;re in room {code}. The duel starts when the other player has Laser Tag open on their screen.</p>
              <button type="button" onClick={again} className="h-10 shrink-0 rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25">Leave room</button>
            </div>
          )}
          {error && <p role="alert" className="mt-4 text-sm font-semibold text-coral-ink">{error}</p>}
          <p className="mt-6 text-xs text-white/50">
            Play where it&apos;s safe to move around. Works best in good light with your whole body in view.{demo ? " Practice mode: open this page in a second tab to play against yourself." : ""}
          </p>
        </main>
      )}
      {error && inGame && <p role="alert" className="absolute left-1/2 top-24 z-40 -translate-x-1/2 rounded-full bg-coral-fill px-4 py-1.5 text-sm font-semibold">{error}</p>}
    </div>
  );
}
