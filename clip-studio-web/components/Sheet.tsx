"use client";

import { useEffect, type ReactNode } from "react";
import { XIcon } from "./icons";
import { useDialogFocus } from "@/lib/useDialogFocus";

// Bottom sheet that slides up over the current screen (comments, share, report...).
export default function Sheet({
  open, onClose, title, children, height = "70%",
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; height?: string }) {
  const dialog = useDialogFocus<HTMLDivElement>(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <button aria-label="Close" onClick={onClose} className="fade-in absolute inset-0 bg-black/45" />
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet-up relative flex flex-col outline-none rounded-t-3xl bg-bg text-fg shadow-2xl"
        style={{ maxHeight: height }}
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-light-gray/60" />
        <div className="flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 text-muted hover:bg-surface">
            <XIcon width={20} height={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
