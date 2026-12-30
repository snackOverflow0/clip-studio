"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeftIcon } from "./icons";

// Simple top bar: optional back button, centered title, optional right-side action.
export default function PageHeader({ title, back = false, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const router = useRouter();
  return (
    <header className="grid h-14 shrink-0 grid-cols-[minmax(2.5rem,1fr)_minmax(0,auto)_minmax(2.5rem,1fr)] items-center gap-2 border-b border-line px-3 pt-[env(safe-area-inset-top)]">
      <div>
        {back && (
          <button onClick={() => router.back()} aria-label="Back" className="rounded-full p-1.5 hover:bg-surface">
            <ArrowLeftIcon width={22} height={22} />
          </button>
        )}
      </div>
      <h1 className="truncate text-[16px] font-semibold">{title}</h1>
      <div className="flex justify-end whitespace-nowrap">{right}</div>
    </header>
  );
}
