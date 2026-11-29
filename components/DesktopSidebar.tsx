"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Avatar from "./Avatar";
import ThemeToggle from "./ThemeToggle";
import {
  ChartIcon, CompassIcon, HomeIcon, InboxIcon, LogoMark, PlusIcon, RadioIcon, SettingsIcon, ShieldIcon, UserIcon,
} from "./icons";
import { me, notifications } from "@/lib/mock";

const unread = notifications.filter((n) => n.unread).length;

const main = [
  { href: "/", label: "For You", icon: HomeIcon },
  { href: "/discover", label: "Discover", icon: CompassIcon },
  { href: "/live", label: "Live", icon: RadioIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon, badge: unread },
  { href: "/profile", label: "Profile", icon: UserIcon },
];

const tools = [
  { href: "/studio", label: "Creator Studio", icon: ChartIcon },
  { href: "/moderation", label: "Moderation", icon: ShieldIcon },
  { href: "/admin", label: "Admin", icon: SettingsIcon },
];

// Left navigation on computers (hidden on phones, which use the bottom tab bar).
export default function DesktopSidebar() {
  const path = usePathname();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const item = (n: { href: string; label: string; icon: typeof HomeIcon; badge?: number }, small = false) => {
    const active = isActive(n.href);
    const Icon = n.icon;
    return (
      <Link
        key={n.href}
        href={n.href}
        className={`flex items-center gap-3 rounded-xl px-3 ${small ? "py-2 text-sm" : "py-2.5 text-[15px]"} font-semibold transition ${
          active ? "text-coral" : "text-fg hover:bg-surface"
        }`}
      >
        <Icon width={small ? 20 : 24} height={small ? 20 : 24} filled={active && n.href === "/"} />
        <span className="flex-1">{n.label}</span>
        {n.badge ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[11px] font-bold text-white">{n.badge}</span> : null}
      </Link>
    );
  };

  return (
    <aside className="hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-bg px-3 py-5 lg:flex xl:w-72">
      <Link href="/" className="flex items-center gap-2.5 px-3">
        <LogoMark size={34} />
        <span className="text-xl font-bold tracking-tight">Clip Studio</span>
      </Link>

      <Link href="/create" className="coral-gradient mx-1 mt-6 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_-8px_rgba(255,91,100,0.8)] transition hover:brightness-105">
        <PlusIcon width={18} height={18} strokeWidth={2.6} /> Upload
      </Link>

      <nav className="mt-4 space-y-0.5" aria-label="Main">{main.map((n) => item(n))}</nav>

      <p className="mt-6 px-3 text-xs font-semibold uppercase tracking-wide text-muted">Creator tools</p>
      <nav className="mt-1 space-y-0.5" aria-label="Creator tools">{tools.map((n) => item(n, true))}</nav>

      <div className="mt-auto flex items-center gap-3 rounded-2xl bg-surface p-3">
        <Link href="/profile"><Avatar user={me} size={36} /></Link>
        <Link href="/profile" className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{me.displayName}</p>
          <p className="truncate text-xs text-muted">@{me.username}</p>
        </Link>
        <ThemeToggle />
      </div>
      <p className="mt-3 px-3 text-[11px] text-muted">Create. Edit. Share. Go Live.</p>
    </aside>
  );
}
