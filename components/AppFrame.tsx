"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import DesktopSidebar from "./DesktopSidebar";

// App shell. Phones: full screen with the bottom tab bar (rendered by each page).
// Computers: left sidebar + content. The feed uses the full width; other pages get a centered column.
export default function AppFrame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const fullWidth = path === "/";
  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      <DesktopSidebar />
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden ${fullWidth ? "" : "lg:mx-auto lg:max-w-5xl lg:border-x lg:border-line"}`}>
          {children}
        </div>
      </div>
    </div>
  );
}
