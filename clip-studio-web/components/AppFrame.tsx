import { Suspense, type ReactNode } from "react";
import DesktopSidebar from "./DesktopSidebar";
import AuthModal from "./AuthModal";
import { AuthProvider } from "@/lib/auth";

// App shell, laid out like the big short-video sites: a left sidebar on computers and the
// page beside it. Phones get the full screen with a bottom tab bar (rendered by each page).
// Pages marked with data-fullwidth (the feeds) use the whole width; others get a centered column.
// The sidebar reads the URL for its active state, so it renders inside Suspense (Next 16).
export default function AppFrame({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      {/* First Tab stop: jump past the sidebar to the page (WCAG 2.4.1). */}
      <a href="#content" className="sr-only z-[100] rounded-lg bg-coral-fill px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <div className="flex h-dvh overflow-hidden bg-bg">
        <Suspense fallback={<div className="hidden h-dvh w-60 shrink-0 lg:block xl:w-64" />}>
          <DesktopSidebar />
        </Suspense>
        <div id="content" tabIndex={-1} className="relative flex min-w-0 flex-1 flex-col overflow-hidden outline-none">
          <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden lg:[&:not(:has([data-fullwidth]))]:mx-auto lg:[&:not(:has([data-fullwidth]))]:max-w-5xl">
            {children}
          </div>
        </div>
      </div>
      <AuthModal />
    </AuthProvider>
  );
}
