import { Suspense, type ReactNode } from "react";
import DesktopSidebar from "./DesktopSidebar";

// App shell. Phones: full screen with the bottom tab bar (rendered by each page).
// Computers: left sidebar + content. Pages get a centered column, except pages that mark
// themselves with data-fullwidth (the feed), which use the whole width.
// The sidebar reads the URL for its active state, so it renders inside Suspense (Next 16).
export default function AppFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      <Suspense fallback={<div className="hidden h-dvh w-64 shrink-0 border-r border-line lg:block xl:w-72" />}>
        <DesktopSidebar />
      </Suspense>
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden lg:[&:not(:has([data-fullwidth]))]:mx-auto lg:[&:not(:has([data-fullwidth]))]:max-w-5xl lg:[&:not(:has([data-fullwidth]))]:border-x lg:[&:not(:has([data-fullwidth]))]:border-line">
          {children}
        </div>
      </div>
    </div>
  );
}
