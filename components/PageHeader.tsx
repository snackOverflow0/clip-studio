"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeftIcon } from "./icons";

// Simple top bar: optional back button, centered title, optional right-side action.
export default function PageHeader({ title, back = false, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const router = useRouter();
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-3 pt-[env(safe-area-inset-top)]">
      <div className="w-10">
        {back && (
          <button onClick={() => router.back()} aria-label="Back" className="rounded-full p-1.5 hover:bg-surface">
            <ArrowLeftIcon width={22} height={22} />
          </button>
        )}
      </div>
      <h1 className="text-[16px] font-semibold">{title}</h1>
      <div className="flex w-10 justify-end">{right}</div>
    </header>
  );
}
