"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import BottomNav from "@/components/BottomNav";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/lib/auth";
import { ago } from "@/lib/data";
import { fetchConversations, watchMessages, type Conversation } from "@/lib/messages";
import { hasSupabase } from "@/lib/supabase";

// Everyone you have messages with, latest first.
export default function MessagesPage() {
  const { session, ready, openLogin } = useAuth();
  const me = session?.user.id ?? null;
  const [state, setState] = useState<{ me: string; list: Conversation[] } | null>(null);
  const [error, setError] = useState("");
  const list = !hasSupabase ? [] : state && state.me === me ? state.list : null;

  useEffect(() => {
    if (!me) return;
    let stopped = false;
    const load = () => fetchConversations()
      .then((l) => { if (!stopped) { setState({ me, list: l }); setError(""); } })
      .catch((e: Error) => { if (!stopped) setError(e.message); });
    load();
    const stop = watchMessages(me, load);
    return () => { stopped = true; stop(); };
  }, [me]);

  return (
    <>
      <PageHeader title="Messages" back />
      {hasSupabase && ready && !session ? (
        <main className="grid flex-1 place-items-center px-8 text-center">
          <div>
            <h2 className="text-lg font-bold">Log in to see your messages</h2>
            <button onClick={() => openLogin()} className="mt-5 rounded-lg bg-coral-fill px-8 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Log in</button>
          </div>
        </main>
      ) : error && !list ? (
        <main className="grid flex-1 place-items-center px-8 text-center text-sm text-muted">{error}</main>
      ) : list === null ? <Loading /> : (
        <main className="no-scrollbar flex-1 overflow-y-auto lg:mx-auto lg:w-full lg:max-w-2xl">
          {list.length === 0 && (
            <div className="px-8 py-16 text-center">
              <p className="font-semibold">No messages yet</p>
              <p className="mt-1 text-sm text-muted">Open someone&apos;s profile and tap Message to start.</p>
              <Link href="/discover" className="mt-4 inline-block rounded-lg bg-coral-fill px-6 py-2.5 text-sm font-semibold text-white hover:bg-coral-fill-hover">Find people</Link>
            </div>
          )}
          <ul>
            {list.map((c) => (
              <li key={c.user.id}>
                <Link href={`/messages/${c.user.username}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface">
                  <Avatar user={c.user} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{c.user.displayName || c.user.username}</span>
                    <span className={`block truncate text-sm ${c.unread ? "font-semibold" : "text-muted"}`}>{c.fromMe && "You: "}{c.body}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
                    {ago(c.createdAt)}
                    {c.unread > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-coral-fill px-1.5 text-[11px] font-bold text-white">
                        {c.unread > 99 ? "99+" : c.unread}<span className="sr-only"> unread</span>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </main>
      )}
      <BottomNav />
    </>
  );
}
