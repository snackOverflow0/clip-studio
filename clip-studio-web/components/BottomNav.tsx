"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Avatar from "./Avatar";
import { CompassIcon, HomeIcon, InboxIcon, PlusIcon, UserIcon } from "./icons";
import UnreadBadge from "./UnreadBadge";
import { useAuth } from "@/lib/auth";
import { useUnread } from "@/lib/useUnread";

// Bottom tab bar on phones: Home, Explore, coral "+", Inbox, Profile.
// Create, Inbox and Profile need an account, so signed-out taps open the login modal.
// `overlay` makes it transparent over the video in the feed. Hidden on computers (they use the sidebar).
export default function BottomNav({ overlay = false }: { overlay?: boolean }) {
  const path = usePathname();
  const { session, user, openLogin } = useAuth();
  const unread = useUnread(session?.user.id);

  const item = (href: string, label: string, Icon: typeof HomeIcon, needsAuth = false) => {
    const active = href === "/" ? path === "/" : path.startsWith(href);
    const cls = `relative flex flex-1 flex-col items-center gap-0.5 pt-2 text-[10px] font-medium transition ${
      active ? (overlay ? "text-white" : "text-coral-ink") : overlay ? "text-white/65" : "text-muted"
    }`;
    const inner = (
      <>
        {href === "/profile" && user ? <Avatar user={user} size={24} /> : <Icon width={24} height={24} filled={active && Icon === HomeIcon} />}
        {label}
        {href === "/inbox" && <UnreadBadge count={unread} className="absolute left-1/2 top-0.5 ml-1" />}
      </>
    );
    if (needsAuth && !session) return <button key={href} onClick={() => openLogin()} className={cls}>{inner}</button>;
    return <Link key={href} href={href} className={cls}>{inner}</Link>;
  };

  const plus = (
    <span className="coral-gradient grid h-9 w-12 place-items-center rounded-xl text-white shadow-[0_6px_18px_-6px_rgba(255,91,100,0.8)] transition active:scale-95">
      <PlusIcon width={22} height={22} strokeWidth={2.6} />
    </span>
  );

  return (
    <nav
      className={`flex items-start pb-[max(env(safe-area-inset-bottom),8px)] lg:hidden ${
        overlay ? "bg-gradient-to-t from-black/70 to-transparent" : "border-t border-line bg-bg"
      }`}
      aria-label="Main"
    >
      {item("/", "Home", HomeIcon)}
      {item("/discover", "Explore", CompassIcon)}
      {session ? (
        <Link href="/create" aria-label="Create" className="flex flex-1 justify-center pt-1.5">{plus}</Link>
      ) : (
        <button onClick={() => openLogin()} aria-label="Create" className="flex flex-1 justify-center pt-1.5">{plus}</button>
      )}
      {item("/inbox", "Inbox", InboxIcon, true)}
      {item(session ? "/profile" : "/profile", session ? "Profile" : "Log in", UserIcon, true)}
    </nav>
  );
}
