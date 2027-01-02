"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import Loading from "@/components/Loading";
import LoadError from "@/components/LoadError";
import Sheet from "@/components/Sheet";
import { ArrowLeftIcon, MoreIcon } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { fetchProfile } from "@/lib/data";
import {
  deleteMessage, fetchMessages, isBlocked, markMessagesRead, MAX_LENGTH, PAGE, sendMessage, setBlocked, watchMessages, type Message,
} from "@/lib/messages";
import type { Creator } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";
import { refreshUnread } from "@/lib/useUnread";

// One conversation. It starts fresh for each person and each account you're signed in with.
export default function ChatView() {
  const { username } = useParams<{ username: string }>();
  const { session, ready, openLogin } = useAuth();
  const name = decodeURIComponent(username ?? "");
  const me = session?.user.id;

  if (!hasSupabase) return <Notice text="Messages need the Supabase connection." />;
  if (!ready) return <Loading />;
  if (!me) return <Notice text="Log in to send messages" action={{ label: "Log in", run: () => openLogin() }} />;
  return <Chat key={`${me}:${name}`} me={me} name={name} />;
}

function Notice({ text, action }: { text: string; action?: { label: string; run: () => void } }) {
  return (
    <>
      <Top />
      <main className="grid flex-1 place-items-center px-8 text-center">
        <div>
          <p className="font-semibold">{text}</p>
          {action && <button onClick={action.run} className="mt-4 rounded-lg bg-coral-fill px-8 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">{action.label}</button>}
        </div>
      </main>
    </>
  );
}

function Top({ user, onMore }: { user?: Creator; onMore?: () => void }) {
  const router = useRouter();
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
      <button onClick={() => router.back()} aria-label="Back" className="rounded-full p-1.5 hover:bg-surface"><ArrowLeftIcon width={22} height={22} /></button>
      {user && (
        <h1 className="min-w-0 flex-1">
          <Link href={`/u/${user.username}`} className="flex items-center gap-2.5">
            <Avatar user={user} size={34} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-tight">{user.displayName || user.username}</span>
              <span className="block truncate text-xs font-normal text-muted">@{user.username}</span>
            </span>
          </Link>
        </h1>
      )}
      {onMore && <button onClick={onMore} aria-label="Conversation options" className="rounded-full p-1.5 hover:bg-surface"><MoreIcon width={22} height={22} /></button>}
    </header>
  );
}

const HOUR = 3_600_000;
const when = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
};
const failure = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

function Chat({ me, name }: { me: string; name: string }) {
  const [other, setOther] = useState<Creator | null | undefined>(undefined);
  const [list, setList] = useState<Message[] | null>(null);
  const [more, setMore] = useState(false);          // older messages are left to load
  const [blocked, setBlockedState] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [options, setOptions] = useState(false);
  const [picked, setPicked] = useState<Message | null>(null); // the message being deleted
  const scroller = useRef<HTMLElement>(null);
  const atEnd = useRef(true);
  const heightBefore = useRef<number | null>(null);  // set while older messages are added on top

  useEffect(() => {
    let stopped = false;
    let stopWatching = () => {};
    (async () => {
      const user = await fetchProfile({ username: name }).catch(() => undefined);
      if (stopped) return;
      setFailed(user === undefined);
      setOther(user);
      if (!user || user.id === me) return;
      // Newer messages are added to the ones on screen, so older pages stay loaded.
      const load = async (first = false) => {
        try {
          const latest = await fetchMessages(me, user.id);
          if (stopped) return;
          setList((old) => {
            const start = latest[0]?.createdAt ?? "";
            return [...(old ?? []).filter((m) => m.createdAt < start), ...latest];
          });
          if (first) setMore(latest.length === PAGE);
          if (!document.hidden && latest.some((m) => m.recipientId === me && !m.readAt)) markMessagesRead(user.id).then(() => refreshUnread(me)).catch(() => {});
        } catch (e) { if (!stopped) setError(failure(e)); }
      };
      isBlocked(me, user.id).then((b) => { if (!stopped) setBlockedState(b); }).catch(() => {});
      await load(true);
      if (!stopped) stopWatching = watchMessages(me, () => { load(); });
    })();
    return () => { stopped = true; stopWatching(); };
  }, [me, name, attempt]);

  // Stay at the newest message, unless you scrolled up to read. Older pages don't move the view.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (heightBefore.current !== null) {
      el.scrollTop += el.scrollHeight - heightBefore.current;
      heightBefore.current = null;
    } else if (atEnd.current) el.scrollTop = el.scrollHeight;
  }, [list]);

  const closeOptions = useCallback(() => setOptions(false), []);
  const closePicked = useCallback(() => setPicked(null), []);

  if (failed) return <><Top /><LoadError what="this conversation" onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} /></>;
  if (other === undefined) return <Loading />;
  if (other === null) return <Notice text="This account doesn't exist" />;
  if (other.id === me) return <Notice text="You can't message yourself" />;

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setError("");
    try {
      const sent = await sendMessage(me, other.id, body);
      atEnd.current = true;
      setList((l) => [...(l ?? []).filter((m) => m.id !== sent.id), sent]);
      setText("");
    } catch (e) { setError(failure(e)); } finally { setBusy(false); }
  };

  const loadOlder = async () => {
    if (!list?.length) return;
    try {
      const older = await fetchMessages(me, other.id, list[0].createdAt);
      heightBefore.current = scroller.current?.scrollHeight ?? null;
      setList([...older, ...list]);
      setMore(older.length === PAGE);
    } catch (e) { setError(failure(e)); }
  };

  const toggleBlock = async () => {
    setOptions(false); setError("");
    try { await setBlocked(me, other.id, !blocked); setBlockedState(!blocked); } catch (e) { setError(failure(e)); }
  };

  const remove = async (m: Message) => {
    setPicked(null); setError("");
    try { await deleteMessage(m.id); setList((l) => (l ?? []).filter((x) => x.id !== m.id)); } catch (e) { setError(failure(e)); }
  };

  const lastMine = list?.findLast((m) => m.senderId === me);
  const last = list?.at(-1);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col lg:mx-auto lg:w-full lg:max-w-2xl lg:border-x lg:border-line">
      <Top user={other} onMore={() => setOptions(true)} />

      <main ref={scroller} className="no-scrollbar flex-1 overflow-y-auto px-4 py-4"
        onScroll={(e) => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
        {list === null && !error && <div className="grid h-full place-items-center"><span role="status" aria-label="Loading" className="size-7 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>}
        {list?.length === 0 && (
          <div className="flex flex-col items-center py-14 text-center">
            <Avatar user={other} size={72} />
            <p className="mt-3 font-semibold">Say hello to {other.displayName || other.username}</p>
            <p className="mt-1 max-w-60 text-sm text-muted">You can send 3 messages until they reply or follow you.</p>
          </div>
        )}
        {more && <button onClick={loadOlder} className="mx-auto mb-3 block rounded-full bg-surface px-4 py-2 text-xs font-semibold">Load older messages</button>}
        <ol aria-label="Messages">
          {list?.map((m, i) => {
            const mine = m.senderId === me;
            const before = list[i - 1];
            const gap = !before || new Date(m.createdAt).getTime() - new Date(before.createdAt).getTime() > HOUR;
            const cls = `block w-fit max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-left text-[15px] leading-snug ${
              mine ? "ml-auto rounded-br-md bg-coral-fill text-white" : "rounded-bl-md bg-surface"}`;
            return (
              <Fragment key={m.id}>
                {gap && <li className="py-3 text-center text-xs text-muted">{when(m.createdAt)}</li>}
                <li className={before?.senderId === m.senderId && !gap ? "mt-1" : "mt-3"}>
                  <span className="sr-only">{mine ? "You" : other.username}: </span>
                  {mine ? <button onClick={() => setPicked(m)} className={cls}>{m.body}</button> : <p className={cls}>{m.body}</p>}
                </li>
              </Fragment>
            );
          })}
        </ol>
        {lastMine && lastMine === last && <p className="mt-1 text-right text-xs text-muted">{lastMine.readAt ? "Seen" : "Sent"}</p>}
      </main>

      {error && <p role="alert" className="px-4 pb-2 text-center text-sm text-coral-ink">{error}</p>}
      {blocked ? (
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)] text-sm">
          <span className="min-w-0 truncate text-muted">You blocked {other.username}.</span>
          <button onClick={toggleBlock} className="px-2 py-1.5 font-semibold text-coral-ink">Unblock</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-line px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)]">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={MAX_LENGTH} placeholder="Write a message..." aria-label="Message"
            onKeyDown={(e) => {
              // Enter sends on computers. On phones it adds a line, and Send is right there.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); }
            }}
            className="field-sizing-content max-h-32 min-h-11 flex-1 resize-none rounded-3xl bg-surface px-4 py-2.5 text-base outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-coral/50 lg:text-[15px]" />
          <button type="submit" disabled={!text.trim() || busy} className="h-11 px-2 text-sm font-bold text-coral-ink disabled:opacity-40">Send</button>
        </form>
      )}

      <Sheet open={options} onClose={closeOptions} title={other.displayName || other.username}>
        <div className="px-5 pb-6">
          <button onClick={toggleBlock} className="w-full rounded-xl bg-surface px-4 py-3 text-left text-sm font-semibold text-coral-ink">{blocked ? "Unblock" : "Block"} {other.username}</button>
          <p className="mt-2 text-xs text-muted">{blocked ? "You'll both be able to send messages again." : "You won't be able to message each other. They aren't told."}</p>
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={closePicked} title="Delete this message?">
        <div className="px-5 pb-6">
          <p className="line-clamp-3 break-words text-sm text-muted">{picked?.body}</p>
          <button onClick={() => picked && remove(picked)} className="mt-4 w-full rounded-xl bg-coral-fill px-4 py-3 text-sm font-semibold text-white hover:bg-coral-fill-hover">Delete for both of you</button>
        </div>
      </Sheet>
    </div>
  );
}
