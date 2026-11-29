import type { ReactNode } from "react";
import Link from "next/link";
import { LogoMark } from "./icons";

// Phone-width app column. On wide screens it sits centered with the brand panel beside it,
// like the design boards; on phones it fills the screen.
export default function AppFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface lg:flex lg:items-center lg:justify-center lg:gap-16 lg:px-8">
      <aside className="hidden max-w-xs lg:block">
        <Link href="/" className="flex items-center gap-3">
          <LogoMark size={56} />
          <span className="text-4xl font-bold tracking-tight">Clip Studio</span>
        </Link>
        <p className="mt-3 text-sm font-medium uppercase tracking-[0.18em] text-muted">Create. Edit. Share. Go Live.</p>
        <p className="mt-6 text-sm leading-6 text-muted">
          Record, edit and publish clips up to 30 seconds, add AR effects, and go live, all in one place.
        </p>
      </aside>
      <div className="relative mx-auto flex h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-bg lg:h-[min(880px,94dvh)] lg:rounded-[2.2rem] lg:border-[6px] lg:border-charcoal lg:shadow-2xl">
        {children}
      </div>
    </div>
  );
}
