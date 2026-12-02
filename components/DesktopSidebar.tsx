"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Avatar from "./Avatar";
import ThemeToggle from "./ThemeToggle";
import {
  ChartIcon, CompassIcon, HomeIcon, InboxIcon, LogOutIcon, LogoMark, MoreIcon, PlusIcon, RadioIcon,
  SearchIcon, SettingsIcon, ShieldIcon, UserIcon, UsersIcon,
} from "./icons";
import { useAuth } from "@/lib/auth";
import { suggestedCreators } from "@/lib/data";
import { creators, type Creator } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";

type Item = { href: string; label: string; icon: typeof HomeIcon; auth?: boolean };

const main: Item[] = [
  { href: "/", label: "For You", icon: HomeIcon },
  { href: "/discover", label: "Explore", icon: CompassIcon },
  { href: "/following", label: "Following", icon: UsersIcon },
  { href: "/live", label: "LIVE", icon: RadioIcon },
  { href: "/create", label: "Upload", icon: PlusIcon, auth: true },
  { href: "/inbox", label: "Activity", icon: InboxIcon, auth: true },
  { href: "/profile", label: "Profile", icon: UserIcon, auth: true },
];

const more: Item[] = [
  { href: "/studio", label: "Creator Studio", icon: ChartIcon },
  { href: "/moderation", label: "Moderation", icon: ShieldIcon },
  { href: "/admin", label: "Admin", icon: SettingsIcon },
];

// Left navigation on computers (phones use the bottom tab bar).
export default function DesktopSidebar() {
  const path = usePathname();
  const router = useRouter();
  const { session, user, openLogin, signOut } = useAuth();
  const [q, setQ] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [suggested, setSuggested] = useState<Creator[]>([]);
  const moreRef = useRef<HTMLDivElement>(null);

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  useEffect(() => {
    if (hasSupabase) suggestedCreators(user?.id, 5).then(setSuggested);
    else setSuggested(creators.slice(1, 5));
  }, [user?.id]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const search = (e: FormEvent) => {
    e.preventDefault();
    router.push(q.trim() ? `/discover?q=${encodeURIComponent(q.trim())}` : "/discover");
  };

  const link = (n: Item) => {
    const active = isActive(n.href);
    const Icon = n.icon;
    const cls = `flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[17px] font-bold transition ${active ? "text-coral" : "text-fg hover:bg-surface"}`;
    const inner = (
      <>
        {n.href === "/profile" && user ? <Avatar user={user} size={26} /> : <Icon width={26} height={26} filled={active && n.href === "/"} />}
        <span>{n.label}</span>
      </>
    );
    // Upload, Activity and Profile need an account: open the login modal instead.
    if (n.auth && !session) {
      return <button key={n.href} onClick={() => openLogin()} className={cls}>{inner}</button>;
    }
    return <Link key={n.href} href={n.href} className={cls}>{inner}</Link>;
  };

  return (
    <aside className="no-scrollbar hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto bg-bg px-3 py-4 lg:flex xl:w-64">
      <Link href="/" className="flex items-center gap-2 px-2">
        <LogoMark size={34} />
        <span className="text-[22px] font-extrabold tracking-tight">Clip Studio</span>
      </Link>

      <form onSubmit={search} className="mt-4 flex h-10 items-center gap-2 rounded-full bg-surface px-3.5 focus-within:ring-2 focus-within:ring-coral/40">
        <SearchIcon width={18} height={18} className="text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
      </form>

      <nav className="mt-3" aria-label="Main">
        {main.map(link)}
        <div ref={moreRef} className="relative">
          <button onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[17px] font-bold hover:bg-surface">
            <MoreIcon width={26} height={26} /> More
          </button>
          {moreOpen && (
            <div className="fade-in absolute left-2 top-12 z-50 w-60 rounded-2xl border border-line bg-bg p-2 shadow-2xl">
              {more.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setMoreOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-surface">
                  <n.icon width={20} height={20} /> {n.label}
                </Link>
              ))}
              <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold">Dark mode <ThemeToggle /></div>
              {session && (
                <button onClick={() => { setMoreOpen(false); signOut(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-surface">
                  <LogOutIcon width={20} height={20} /> Log out
                </button>
              )}
            </div>
          )}
        </div>
      </nav>

      {!session ? (
        <div className="mt-3 border-t border-line pt-4">
          <button onClick={() => openLogin()} className="coral-gradient h-11 w-full rounded-lg text-[15px] font-bold text-white transition hover:brightness-105">Log in</button>
          <p className="mt-3 px-1 text-xs leading-5 text-muted">Log in to follow creators, like clips and view comments.</p>
        </div>
      ) : null}

      {suggested.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="px-2 text-xs font-semibold text-muted">{session ? "Suggested accounts" : "Popular creators"}</p>
          <ul className="mt-2">
            {suggested.map((c) => (
              <li key={c.id}>
                <Link href={`/u/${c.username}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface">
                  <Avatar user={c} size={32} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{c.username}</span>
                    <span className="block truncate text-xs text-muted">{c.displayName}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto border-t border-line px-2 pt-4 text-[11px] leading-5 text-muted">
        <p>About · Newsroom · Contact · Careers</p>
        <p>Help · Safety · Terms · Privacy · Creator guidelines</p>
        <p className="mt-2">© 2026 Clip Studio</p>
      </div>
    </aside>
  );
}
