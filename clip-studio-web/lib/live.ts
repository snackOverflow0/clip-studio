// Real LIVE: the host's camera goes straight to each viewer's browser over WebRTC (no media
// server). Supabase Realtime carries the set-up messages (offer / answer / ICE), presence
// (who is watching), chat and hearts on a channel per stream; the live_streams table
// (migration 0012) lists who is live and keeps the final numbers.
//
// Peer-to-peer suits a class-sized audience: the host uploads one copy per viewer. Networks
// that block direct connections would need a TURN relay (set NEXT_PUBLIC_TURN_* to add one).

import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { creatorFromProfile, refusal, type ProfileRow } from "./data";
import type { Creator } from "./mock";

export interface LiveStream {
  id: string;
  hostId: string;
  host?: Creator;
  title: string;
  status: "live" | "ended";
  viewers: number;
  peakViewers: number;
  hearts: number;
  comments: number;
  startedAt: string;
  endedAt: string | null;
}

type Row = {
  id: string; host_id: string; title: string; status: "live" | "ended"; viewers: number; peak_viewers: number;
  hearts: number; comments: number; started_at: string; ended_at: string | null; host?: ProfileRow | null;
};
const toStream = (r: Row): LiveStream => ({
  id: r.id, hostId: r.host_id, host: r.host ? creatorFromProfile(r.host) : undefined, title: r.title, status: r.status,
  viewers: r.viewers, peakViewers: r.peak_viewers, hearts: r.hearts, comments: r.comments, startedAt: r.started_at, endedAt: r.ended_at,
});
const SELECT = "id, host_id, title, status, viewers, peak_viewers, hearts, comments, started_at, ended_at, host:profiles!live_streams_host_id_fkey(id, username, display_name, bio, avatar_url)";

/** A stream counts as live while its host has checked in within this window. */
const FRESH_MS = 30_000;

export async function fetchLiveNow(): Promise<LiveStream[]> {
  if (!supabase) return [];
  const since = new Date(Date.now() - FRESH_MS).toISOString();
  const { data } = await supabase.from("live_streams").select(SELECT).eq("status", "live").gte("last_seen_at", since).order("viewers", { ascending: false }).limit(48);
  return ((data ?? []) as unknown as Row[]).map(toStream);
}

export async function fetchLive(id: string): Promise<LiveStream | null> {
  if (!supabase) return null;
  const { data } = await supabase.from("live_streams").select(SELECT).eq("id", id).maybeSingle();
  return data ? toStream(data as unknown as Row) : null;
}

/** Is this LIVE over? Also true when its host disappeared (closed the browser, lost power) without ending it. */
export async function isOver(id: string): Promise<boolean> {
  const { data } = (await supabase?.from("live_streams").select("status, last_seen_at").eq("id", id).maybeSingle()) ?? {};
  return !!data && (data.status === "ended" || Date.now() - new Date(data.last_seen_at).getTime() > FRESH_MS);
}

export async function startLive(hostId: string, title: string): Promise<LiveStream> {
  if (!supabase) throw new Error("LIVE needs the Supabase connection.");
  // Close anything left open from an earlier tab (one live at a time).
  await supabase.from("live_streams").update({ status: "ended", ended_at: new Date().toISOString() }).eq("host_id", hostId).eq("status", "live");
  const { data, error } = await supabase.from("live_streams").insert({ host_id: hostId, title: title.trim().slice(0, 80) }).select(SELECT).single();
  if (error) throw await refusal(error, hostId);
  return toStream(data as unknown as Row);
}

export async function heartbeat(id: string, s: { viewers: number; peak: number; hearts: number; comments: number }) {
  await supabase?.from("live_streams").update({
    viewers: s.viewers, peak_viewers: s.peak, hearts: s.hearts, comments: s.comments, last_seen_at: new Date().toISOString(),
  }).eq("id", id);
}

export async function endLive(id: string, s: { peak: number; hearts: number; comments: number }) {
  await supabase?.from("live_streams").update({
    status: "ended", ended_at: new Date().toISOString(), viewers: 0, peak_viewers: s.peak, hearts: s.hearts, comments: s.comments,
  }).eq("id", id);
}

// ---------------------------------------------------------------- the room (Realtime)

export type LiveMessage =
  | { t: "join"; from: string }
  | { t: "offer"; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { t: "answer"; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { t: "ice"; from: string; to: string; candidate: RTCIceCandidateInit }
  | { t: "chat"; from: string; id: string; name: string; avatar: string | null; body: string }
  | { t: "heart"; from: string; hue: number }
  | { t: "end"; from: string };

export interface Watcher { key: string; name: string; host: boolean }

export interface LiveRoom {
  send(m: LiveMessage): void;
  close(): void;
}

export function openLiveRoom(
  streamId: string,
  me: { key: string; name: string; host: boolean },
  onMessage: (m: LiveMessage) => void,
  onPresence: (people: Watcher[]) => void,
  onReady?: () => void,
): LiveRoom {
  if (!supabase) throw new Error("LIVE needs the Supabase connection.");
  const client = supabase;
  const channel: RealtimeChannel = client.channel(`live:${streamId}`, {
    config: { broadcast: { self: false }, presence: { key: me.key } },
  });
  let ready = false;
  const queue: LiveMessage[] = [];
  const push = (m: LiveMessage) => channel.send({ type: "broadcast", event: "live", payload: m });

  channel.on("broadcast", { event: "live" }, ({ payload }) => {
    const m = payload as LiveMessage;
    if ("to" in m && m.to !== me.key) return;
    onMessage(m);
  });
  channel.on("presence", { event: "sync" }, () => {
    const state = channel.presenceState<{ name: string; host: boolean }>();
    onPresence(Object.entries(state).map(([key, metas]) => ({ key, name: metas[0]?.name ?? "", host: !!metas[0]?.host })));
  });
  channel.subscribe(async (status) => {
    if (status !== "SUBSCRIBED") return;
    ready = true;
    await channel.track({ name: me.name, host: me.host });
    queue.splice(0).forEach(push);
    onReady?.();
  });

  return {
    send: (m) => (ready ? push(m) : queue.push(m)),
    close: () => { channel.untrack().catch(() => {}); client.removeChannel(channel); },
  };
}

// ---------------------------------------------------------------- WebRTC

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  const turn = process.env.NEXT_PUBLIC_TURN_URL;
  if (turn) servers.push({ urls: turn, username: process.env.NEXT_PUBLIC_TURN_USERNAME, credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL });
  return servers;
}

/**
 * The host side: one peer connection per viewer. Call `handle` with every room message and
 * `dropMissing` with the current presence so connections to people who left are closed.
 */
export class LiveBroadcaster {
  private peers = new Map<string, RTCPeerConnection>();
  constructor(private hostKey: string, private stream: MediaStream, private room: LiveRoom) {}

  async handle(m: LiveMessage) {
    if (m.t === "join") await this.offerTo(m.from);
    else if (m.t === "answer") await this.peers.get(m.from)?.setRemoteDescription(m.sdp).catch(() => {});
    else if (m.t === "ice") await this.peers.get(m.from)?.addIceCandidate(m.candidate).catch(() => {});
  }

  /** Swap the camera (front/back) without reconnecting anyone. */
  replaceStream(stream: MediaStream) {
    this.stream = stream;
    for (const pc of this.peers.values()) {
      for (const sender of pc.getSenders()) {
        const next = stream.getTracks().find((t) => t.kind === sender.track?.kind);
        if (next) sender.replaceTrack(next).catch(() => {});
      }
    }
  }

  dropMissing(present: Set<string>) {
    for (const [key, pc] of this.peers) if (!present.has(key)) { pc.close(); this.peers.delete(key); }
  }

  close() {
    for (const pc of this.peers.values()) pc.close();
    this.peers.clear();
  }

  private async offerTo(viewer: string) {
    this.peers.get(viewer)?.close();   // a viewer re-asking gets a fresh connection
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    this.peers.set(viewer, pc);
    this.stream.getTracks().forEach((t) => pc.addTrack(t, this.stream));
    pc.onicecandidate = (e) => { if (e.candidate) this.room.send({ t: "ice", from: this.hostKey, to: viewer, candidate: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") { pc.close(); if (this.peers.get(viewer) === pc) this.peers.delete(viewer); }
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.room.send({ t: "offer", from: this.hostKey, to: viewer, sdp: offer });
  }
}

/** The viewer side: answers the host's offer and hands the incoming stream to `onStream`. */
export class LiveReceiver {
  private pc: RTCPeerConnection | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  constructor(private myKey: string, private hostKey: string, private room: LiveRoom, private onStream: (s: MediaStream) => void, private onState: (s: RTCPeerConnectionState) => void) {}

  get connected() { return this.pc?.connectionState === "connected"; }

  async handle(m: LiveMessage) {
    if (m.from !== this.hostKey) return;   // only the host sends video
    if (m.t === "offer") {
      this.pc?.close();
      const pc = new RTCPeerConnection({ iceServers: iceServers() });
      this.pc = pc;
      pc.ontrack = (e) => this.onStream(e.streams[0] ?? new MediaStream([e.track]));
      pc.onicecandidate = (e) => { if (e.candidate) this.room.send({ t: "ice", from: this.myKey, to: this.hostKey, candidate: e.candidate.toJSON() }); };
      pc.onconnectionstatechange = () => this.onState(pc.connectionState);
      await pc.setRemoteDescription(m.sdp);
      for (const c of this.pendingIce.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.room.send({ t: "answer", from: this.myKey, to: this.hostKey, sdp: answer });
    } else if (m.t === "ice") {
      if (this.pc?.remoteDescription) await this.pc.addIceCandidate(m.candidate).catch(() => {});
      else this.pendingIce.push(m.candidate);
    }
  }

  close() { this.pc?.close(); this.pc = null; }
}
