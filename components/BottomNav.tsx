"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompassIcon, HomeIcon, InboxIcon, PlusIcon, UserIcon } from "./icons";
import { notifications } from "@/lib/mock";

const unread = notifications.filter((n) => n.unread).length;

// Bottom tab bar from the design: Home, Discover, coral "+", Inbox (with badge), Profile.
// `overlay` makes it transparent-on-video for the feed. Hidden on computers (they use the sidebar).
export default function BottomNav({ overlay = false }: { overlay?: boolean }) {
  const path = usePathname();
  const item = (href: string, label: string, Icon: typeof HomeIcon, badge?: number) => {
    const active = href === "/" ? path === "/" : path.startsWith(href);
    return (
      <Link
        href={href}
        className={`relative flex flex-1 flex-col items-center gap-0.5 pt-2 text-[10px] font-medium transition ${
          active ? (overlay ? "text-white" : "text-coral") : overlay ? "text-white/65" : "text-muted"
        }`}
      >
        <Icon width={24} height={24} filled={active && Icon === HomeIcon} />
        {label}
        {badge ? (
          <span className="absolute right-[calc(50%-20px)] top-1 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[9px] font-bold text-white">
            {badge}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <nav
      className={`flex items-start pb-[max(env(safe-area-inset-bottom),8px)] lg:hidden ${
        overlay ? "bg-gradient-to-t from-black/70 to-transparent" : "border-t border-line bg-bg"
      }`}
      aria-label="Main"
    >
      {item("/", "Home", HomeIcon)}
      {item("/discover", "Discover", CompassIcon)}
      <Link href="/create" aria-label="Create" className="flex flex-1 justify-center pt-1.5">
        <span className="coral-gradient grid h-9 w-12 place-items-center rounded-xl text-white shadow-[0_6px_18px_-6px_rgba(255,91,100,0.8)] transition active:scale-95">
          <PlusIcon width={22} height={22} strokeWidth={2.6} />
        </span>
      </Link>
      {item("/inbox", "Inbox", InboxIcon, unread)}
      {item("/profile", "Profile", UserIcon)}
    </nav>
  );
}
