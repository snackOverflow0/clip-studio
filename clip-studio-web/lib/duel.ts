// Laser Tag duels: the room lives in the `duels` table (migration 0010), the game itself runs
// over a Supabase Realtime broadcast channel named after the duel. Without Supabase (or with
// ?demo in the address) the same game runs between two tabs of one browser through a
// BroadcastChannel, which is handy for trying it out and for tests.

import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { refusal } from "./data";

export interface Duel {
  id: string;
  code: string;
  hostId: string;
  guestId: string | null;
  status: "waiting" | "live" | "finished" | "cancelled";
  seconds: number;
  hostHits: number;
  guestHits: number;
  winnerId: string | null;
}

/** Everything the two players send each other during a duel. */
export type DuelMessage =
  | { t: "hello"; from: string; name: string }
  | { t: "start"; from: string; at: number; seconds: number }
  | { t: "hit"; from: string; hits: number }
  | { t: "done"; from: string; hits: number; taken: number }
  | { t: "bye"; from: string };

export interface DuelLink {
  send(msg: DuelMessage): void;
  close(): void;
}

// No 0/O or 1/I, so a code read out loud or off a screen can't be mistyped.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

type Row = {
  id: string; code: string; host_id: string; guest_id: string | null; status: Duel["status"];
  seconds: number; host_hits: number; guest_hits: number; winner_id: string | null;
};
const toDuel = (r: Row): Duel => ({
  id: r.id, code: r.code, hostId: r.host_id, guestId: r.guest_id, status: r.status, seconds: r.seconds,
  hostHits: r.host_hits, guestHits: r.guest_hits, winnerId: r.winner_id,
});

export async function createDuel(hostId: string, seconds = 60): Promise<Duel> {
  if (!supabase) throw new Error("Live duels need the Supabase connection.");
  // A clash on the random code is very unlikely; try a few times anyway.
  for (let i = 0; i < 4; i++) {
    const { data, error } = await supabase.from("duels").insert({ code: newCode(), host_id: hostId, seconds }).select().single();
    if (!error) return toDuel(data as Row);
    if (error.code !== "23505") throw await refusal(error, hostId);
  }
  throw new Error("Couldn't make a room code. Try again.");
}

export async function joinDuel(code: string): Promise<string> {
  if (!supabase) throw new Error("Live duels need the Supabase connection.");
  const { data, error } = await supabase.rpc("join_duel", { p_code: code });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function fetchDuel(id: string): Promise<Duel | null> {
  if (!supabase) return null;
  const { data } = await supabase.from("duels").select().eq("id", id).maybeSingle();
  return data ? toDuel(data as Row) : null;
}

export async function finishDuel(id: string, myHits: number, theirHits: number): Promise<Duel> {
  if (!supabase) throw new Error("Live duels need the Supabase connection.");
  const { data, error } = await supabase.rpc("finish_duel", { p_duel: id, p_my_hits: myHits, p_their_hits: theirHits });
  if (error) throw new Error(error.message);
  return toDuel(data as Row);
}

export async function cancelDuel(id: string) {
  await supabase?.from("duels").update({ status: "cancelled" }).eq("id", id);
}

/** Opens the duel's message line. `onMessage` never sees your own messages. */
export function openDuelLink(duelId: string, me: string, onMessage: (m: DuelMessage) => void, demo = false): DuelLink {
  if (demo || !supabase) {
    const bc = new BroadcastChannel(`clip-studio-duel-${duelId}`);
    bc.onmessage = (e) => { const m = e.data as DuelMessage; if (m.from !== me) onMessage(m); };
    return { send: (m) => bc.postMessage(m), close: () => bc.close() };
  }
  const client = supabase;
  const channel: RealtimeChannel = client.channel(`duel:${duelId}`, { config: { broadcast: { self: false } } });
  const queue: DuelMessage[] = [];
  let ready = false;
  channel.on("broadcast", { event: "duel" }, ({ payload }) => onMessage(payload as DuelMessage));
  channel.subscribe((status) => {
    if (status !== "SUBSCRIBED") return;
    ready = true;
    queue.splice(0).forEach((m) => channel.send({ type: "broadcast", event: "duel", payload: m }));
  });
  return {
    send: (m) => { if (ready) channel.send({ type: "broadcast", event: "duel", payload: m }); else queue.push(m); },
    close: () => { client.removeChannel(channel); },
  };
}
