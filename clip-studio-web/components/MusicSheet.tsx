"use client";

import Sheet from "./Sheet";
import { CheckIcon, MusicIcon } from "./icons";
import { TRACKS } from "@/lib/music";

// The list of music tracks, used on the camera page and in the editor.
export default function MusicSheet({
  open, title, none, note, selected, onPick, onClose,
}: { open: boolean; title: string; none: string; note?: string; selected: string | null; onPick: (name: string | null) => void; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {note && <p className="px-5 pb-2 text-xs text-muted">{note}</p>}
      <ul className="no-scrollbar overflow-y-auto px-3 pb-6">
        {[null, ...TRACKS.map((t) => t.name)].map((s) => (
          <li key={s ?? "none"}>
            <button onClick={() => onPick(s)} aria-pressed={selected === s} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-surface">
              <span className="coral-gradient grid size-10 place-items-center rounded-lg text-white"><MusicIcon width={18} height={18} /></span>
              <span className="flex-1">{s ?? none}</span>
              {selected === s && <CheckIcon width={18} height={18} className="text-coral-ink" />}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
