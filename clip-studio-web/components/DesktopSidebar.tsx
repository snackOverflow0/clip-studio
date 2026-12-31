"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Avatar from "./Avatar";
import ThemeToggle from "./ThemeToggle";
import UnreadBadge from "./UnreadBadge";
import {
  ChartIcon, CompassIcon, HomeIcon, InboxIcon, LogOutIcon, LogoMark, MoreIcon, PanelIcon, PlusIcon, RadioIcon,
  SearchIcon, TargetIcon, UserIcon, UsersIcon,
} from "./icons";
import { useAuth } from "@/lib/auth";
import { fetchFollowingProfiles } from "@/lib/data";
import { creators, type Creator } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";
import { useStoredFlag } from "@/lib/useStoredFlag";
import { useUnread } from "@/lib/useUnread";

type Item = { href: string; label: string; icon: typeof HomeIcon; auth?: boolean };

// Same order as the big short-video sites: watch first, then make, then you.
// Labels match the phone tab bar (Explore, Inbox) so the app reads the same everywhere.
const main: Item[] = [
  { href: "/", label: "For You", icon: HomeIcon },
  { href: "/discover", label: "Explore", icon: CompassIcon },
  { href: "/following", label: "Following", icon: UsersIcon },
  { href: "/live", label: "LIVE", icon: RadioIcon },
  { href: "/duel", label: "Laser Tag", icon: TargetIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon, auth: true },
  { href: "/create", label: "Upload", icon: PlusIcon, auth: true },
  { href: "/profile", label: "Profile", icon: UserIcon, auth: true },
];

// Left navigation on computers (phones use the bottom tab bar). It folds into an icon rail,
// and remembers that choice, so the player can take the whole width.
export default function DesktopSidebar() {
  const path = usePathname();
  const router = useRouter();
  const { session, user, openLogin, signOut } = useAuth();
  const unread = useUnread(session?.user.id);
  const [q, setQ] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useStoredFlag("cs-sidebar");
  const [following, setFollowing] = useState<Creator[]>([]);
  const moreRef = useRef<HTMLDivElement>(null);

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const toggleCollapsed = () => setCollapsed(!collapsed);

  // Accounts you follow, only once you're signed in (signed-out visitors get the footer links).
  useEffect(() => {
    if (!session) return;
    (hasSupabase ? fetchFollowingProfiles(session.user.id, 8) : Promise.resolve(creators.slice(1, 6))).then(setFollowing);
  }, [session]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpen(false);
    document.addEventListener("click", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", esc); };
  }, []);

  const search = (e: FormEvent) => {
    e.preventDefault();
    router.push(q.trim() ? `/discover?q=${encodeURIComponent(q.trim())}` : "/discover");
  };

  const rowCls = (active: boolean) =>
    `relative flex h-11 w-full items-center gap-3 rounded-lg text-[17px] font-semibold transition-colors ${collapsed ? "justify-center px-0" : "px-3"} ${
      active ? "text-coral-ink" : "text-fg hover:bg-surface"
    }`;

  const link = (n: Item) => {
    const active = isActive(n.href);
    const Icon = n.icon;
    const inner = (
      <>
        {n.href === "/profile" && user ? <Avatar user={user} size={26} /> : <Icon width={26} height={26} filled={active && n.href === "/"} strokeWidth={active ? 2.4 : 2} />}
        <span className={collapsed ? "sr-only" : ""}>{n.label}</span>
        {n.href === "/inbox" && <UnreadBadge count={unread} className={collapsed ? "absolute left-1/2 top-0 ml-1" : "ml-auto"} />}
      </>
    );
    // Activity, Upload and Profile need an account: open the login window instead.
    if (n.auth && !session) {
      return <button key={n.href} onClick={() => openLogin()} className={rowCls(false)} title={collapsed ? n.label : undefined}>{inner}</button>;
    }
    return <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={rowCls(active)} title={collapsed ? n.label : undefined}>{inner}</Link>;
  };

  return (
    <aside
      className={`no-scrollbar hidden h-dvh shrink-0 flex-col overflow-y-auto bg-bg py-4 transition-[width] duration-200 lg:flex ${collapsed ? "w-[72px] px-2" : "w-60 px-3"}`}
      aria-label="Sidebar"
    >
      <div className={`flex items-center ${collapsed ? "flex-col gap-3" : "justify-between pl-2"}`}>
        <Link href="/" className="flex items-center gap-2" aria-label="Clip Studio, For You">
          <LogoMark size={32} />
          {!collapsed && <span className="text-[21px] font-extrabold tracking-[-0.02em]">Clip Studio</span>}
        </Link>
        <button onClick={toggleCollapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}
          className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface hover:text-fg">
          <PanelIcon width={20} height={20} />
        </button>
      </div>

      {collapsed ? (
        <Link href="/discover" aria-label="Search" className="mx-auto mt-4 grid size-11 place-items-center rounded-full bg-surface text-muted hover:text-fg">
          <SearchIcon width={20} height={20} />
        </Link>
      ) : (
        <form onSubmit={search} role="search" className="mt-4 flex h-10 items-center gap-2 rounded-full bg-surface px-3.5 focus-within:ring-2 focus-within:ring-coral/50">
          <SearchIcon width={18} height={18} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search clips, people and hashtags"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
        </form>
      )}

      <nav className="mt-3 space-y-0.5" aria-label="Main">
        {main.map(link)}
        <div ref={moreRef} className="relative">
          <button onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-haspopup="menu" className={rowCls(false)} title={collapsed ? "More" : undefined}>
            <MoreIcon width={26} height={26} /> <span className={collapsed ? "sr-only" : ""}>More</span>
          </button>
          {moreOpen && (
            <div role="menu" className="fade-in absolute left-full top-0 z-50 ml-2 w-64 rounded-2xl border border-line bg-bg p-2 shadow-2xl">
              <Link role="menuitem" href="/studio" onClick={() => setMoreOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-surface">
                <ChartIcon width={20} height={20} /> Creator Studio
              </Link>
              {session && (
                <button role="menuitem" onClick={() => { setMoreOpen(false); signOut(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-surface">
                  <LogOutIcon width={20} height={20} /> Log out
                </button>
              )}
            </div>
          )}
        </div>
      </nav>

      {!session && (
        <div className={`mt-4 ${collapsed ? "px-0" : "px-1"}`}>
          {collapsed ? (
            <button onClick={() => openLogin()} aria-label="Log in" className="mx-auto grid size-11 place-items-center rounded-full bg-coral-fill text-white hover:bg-coral-fill-hover">
              <UserIcon width={20} height={20} />
            </button>
          ) : (
            <button onClick={() => openLogin()} className="h-11 w-full rounded-lg bg-coral-fill text-[15px] font-bold text-white transition-colors hover:bg-coral-fill-hover">Log in</button>
          )}
        </div>
      )}

      {!collapsed && session && following.length > 0 && (
        <section className="mt-4 border-t border-line pt-4" aria-labelledby="following-accounts">
          <h2 id="following-accounts" className="px-2 text-[13px] font-semibold text-muted">Following accounts</h2>
          <ul className="mt-2">
            {following.map((c) => (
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
        </section>
      )}

      <div className={`mt-auto pt-4 ${collapsed ? "flex justify-center" : ""}`}>
        <ThemeToggle withLabel={!collapsed} />
      </div>

      {!collapsed && (
        <footer className="mt-3 space-y-1.5 border-t border-line px-2 pt-4 text-[13px] font-semibold text-muted">
          <p><Link href="/discover" className="hover:underline">About</Link></p>
          <p><Link href="/studio" className="hover:underline">Creators</Link></p>
          <p><Link href="/discover" className="hover:underline">Terms and privacy</Link></p>
          <p className="pt-1 text-[11px] font-normal">© 2026 Clip Studio</p>
        </footer>
      )}
    </aside>
  );
}
