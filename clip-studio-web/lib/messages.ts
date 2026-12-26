// Direct messages (migration 0018). The database decides who may read and write what;
// this file only asks. Messages arrive live through Supabase Realtime, and screens also
// check again now and then in case the connection was lost.

import { supabase } from "./supabase";
import { creatorFromProfile, refusal, type ProfileRow } from "./data";
import type { Creator } from "./mock";

export interface Message {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface Conversation {
  user: Creator;
  body: string;
  fromMe: boolean;
  createdAt: string;
  unread: number;
}

type Row = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null };
const toMessage = (r: Row): Message => ({
  id: r.id, senderId: r.sender_id, recipientId: r.recipient_id, body: r.body, createdAt: r.created_at, readAt: r.read_at,
});

export const PAGE = 50;
export const MAX_LENGTH = 1000;

function problem(error: { message: string; code?: string }): Error {
  // The table or function isn't in the database yet.
  if (["42P01", "PGRST205", "PGRST202"].includes(error.code ?? "")) return new Error("Messages aren't available yet.");
  return new Error(error.message.endsWith(".") ? error.message : `${error.message}.`);
}

/** Everyone you have messages with, latest first. */
export async function fetchConversations(): Promise<Conversation[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("my_conversations").order("created_at", { ascending: false }).limit(100);
  if (error) throw problem(error);
  const rows = (data ?? []) as { other_id: string; body: string; from_me: boolean; created_at: string; unread: number }[];
  if (rows.length === 0) return [];
  const { data: people } = await supabase.from("profiles").select("id, username, display_name, bio, avatar_url").in("id", rows.map((r) => r.other_id));
  const byId = new Map(((people ?? []) as ProfileRow[]).map((p) => [p.id, creatorFromProfile(p)]));
  return rows.flatMap((r) => {
    const user = byId.get(r.other_id);
    return user ? [{ user, body: r.body, fromMe: r.from_me, createdAt: r.created_at, unread: Number(r.unread) }] : [];
  });
}

export async function countUnread(me: string): Promise<number> {
  if (!supabase) return 0;
  const { count } = await supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", me).is("read_at", null);
  return count ?? 0;
}

/** Up to PAGE messages with one person, oldest first: the latest ones, or those sent before `before`. */
export async function fetchMessages(me: string, other: string, before?: string): Promise<Message[]> {
  if (!supabase) return [];
  let q = supabase.from("messages").select("id, sender_id, recipient_id, body, created_at, read_at")
    .or(`and(sender_id.eq.${me},recipient_id.eq.${other}),and(sender_id.eq.${other},recipient_id.eq.${me})`);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(PAGE);
  if (error) throw problem(error);
  return ((data ?? []) as Row[]).map(toMessage).reverse();
}

export async function sendMessage(me: string, other: string, body: string): Promise<Message> {
  if (!supabase) throw new Error("Messages need the Supabase connection.");
  const { data, error } = await supabase.from("messages").insert({ sender_id: me, recipient_id: other, body })
    .select("id, sender_id, recipient_id, body, created_at, read_at").single();
  if (error) throw error.message.includes("row-level") ? await refusal(error, me) : problem(error);
  return toMessage(data as Row);
}

export async function deleteMessage(id: string) {
  const { error } = (await supabase?.from("messages").delete().eq("id", id)) ?? {};
  if (error) throw problem(error);
}

export async function markMessagesRead(other: string) {
  await supabase?.rpc("mark_messages_read", { p_from: other });
}

export async function isBlocked(me: string, other: string): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.from("blocks").select("blocked_id").eq("blocker_id", me).eq("blocked_id", other).maybeSingle();
  return !!data;
}

export async function setBlocked(me: string, other: string, on: boolean) {
  if (!supabase) return;
  const { error } = on
    ? await supabase.from("blocks").insert({ blocker_id: me, blocked_id: other })
    : await supabase.from("blocks").delete().eq("blocker_id", me).eq("blocked_id", other);
  if (error && error.code !== "23505") throw problem(error);
}

const CHECK_EVERY = 20_000;

/**
 * Calls `onChange` when a message to you arrives, when one you sent is read, and every so often
 * while the page is visible. Returns a function that stops it.
 */
export function watchMessages(me: string, onChange: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client.channel(`messages:${me}:${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${me}` }, onChange)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `sender_id=eq.${me}` }, onChange)
    .subscribe();
  const check = () => { if (!document.hidden) onChange(); };
  const timer = window.setInterval(check, CHECK_EVERY);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
    client.removeChannel(channel);
  };
}
