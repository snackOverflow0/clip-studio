"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Timeline from "@/components/editor/Timeline";
import MusicSheet from "@/components/MusicSheet";
import {
  ArrowLeftIcon, ChevronRightIcon, ExpandIcon, FilterIcon, MinusIcon, MusicIcon, PauseIcon, PlayIcon, PlusIcon,
  RedoIcon, ScissorsIcon, SparklesIcon, StickerIcon, TextIcon, UndoIcon, XIcon,
} from "@/components/icons";
import { useMounted } from "@/lib/useMounted";
import { draftNumber, getDraft, onDraftChange, setDraft, updateDraft, MAX_SECONDS, type Draft, type StickerLayer, type TextLayer } from "@/lib/draft";
import { FILTERS, OVERLAYS, filterCss, overlayStyle } from "@/lib/filters";
import { TEXT_LINE_HEIGHT, stageSize, wrapText } from "@/lib/compose";
import { exportDraft } from "@/lib/exportClip";
import { MusicPreview } from "@/lib/music";
import { clock } from "@/lib/format";

type Tool = "trim" | "text" | "stickers" | "effects" | "filters" | null;
interface Layers { texts: TextLayer[]; stickers: StickerLayer[]; filter: string; overlay: string }

// A new sticker lands somewhere near the middle so several don't stack exactly.
const scatter = () => ({ x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.3 });
const TEXT_SIZE = 26;
const SIZES = { text: { min: 14, max: 72 }, sticker: { min: 28, max: 180 } };
const layerId = (prefix: string) => `${prefix}${Date.now()}`;

const STICKERS = ["😍", "🔥", "✨", "💖", "😂", "🎉", "👑", "🌸", "😎", "💯", "🌊", "🍜"];
const TEXT_COLORS = ["#ffffff", "#17191f", "#ff5b64", "#ff8b91", "#fde047", "#38bdf8"];

// Edit Video: preview, trim, text, stickers, effects, filters and music, then Export.
export default function EditPage() {
  return <Editor key={useSyncExternalStore(onDraftChange, draftNumber, () => 0)} />;
}

function Editor() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // The draft lives in memory on the client (lib/draft); read it once, after hydration.
  const [draft, setLocal] = useState<Draft | null>(getDraft);
  const ready = useMounted();
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [tool, setTool] = useState<Tool>(null);
  const [layers, setLayers] = useState<Layers>(() => {
    const d = getDraft();
    return d ? { texts: d.texts, stickers: d.stickers, filter: d.filter, overlay: d.overlay } : { texts: [], stickers: [], filter: "none", overlay: "none" };
  });
  const [past, setPast] = useState<Layers[]>([]);
  const [future, setFuture] = useState<Layers[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [textInput, setTextInput] = useState("");
  const [textColor, setTextColor] = useState(TEXT_COLORS[0]);
  const [musicOpen, setMusicOpen] = useState(false);
  const [big, setBig] = useState(false);
  // What is being dragged, where the pointer started, and the layers to go back to on Undo.
  const dragging = useRef<{ id: string; kind: "text" | "sticker"; x: number; y: number; before: Layers; moved: boolean } | null>(null);

  const music = useRef<MusicPreview | null>(null);
  useEffect(() => () => { music.current?.close(); music.current = null; }, []);

  // Music follows the preview: it starts with the clip and restarts when the clip loops.
  const syncMusic = (sound: string | null | undefined = draft?.sound) => {
    const v = video.current;
    if (!v || !draft) return;
    music.current ??= new MusicPreview();
    if (v.paused) music.current.stop();
    else music.current.play(sound ?? null, v.currentTime - draft.trimStart).catch(() => {});
  };

  // Keep playback inside the trimmed range.
  const onTimeUpdate = () => {
    const v = video.current;
    if (!v || !draft) return;
    if (v.currentTime >= draft.trimEnd || v.currentTime < draft.trimStart - 0.05) v.currentTime = draft.trimStart;
    setTime(v.currentTime);
  };

  const togglePlay = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); setPlaying(true); } else { v.pause(); setPlaying(false); }
  };

  const commit = (next: Layers) => {
    setPast((p) => [...p.slice(-30), layers]);
    setFuture([]);
    setLayers(next);
  };
  const undo = () => { const prev = past.at(-1); if (!prev) return; setFuture((f) => [layers, ...f]); setPast((p) => p.slice(0, -1)); setLayers(prev); };
  const redo = () => { const nxt = future[0]; if (!nxt) return; setPast((p) => [...p, layers]); setFuture((f) => f.slice(1)); setLayers(nxt); };

  const setTrim = (trimStart: number, trimEnd: number) => {
    if (!draft) return;
    const d = { ...draft, trimStart, trimEnd };
    setLocal(d);
    updateDraft({ trimStart, trimEnd });
    if (video.current && (video.current.currentTime < trimStart || video.current.currentTime > trimEnd)) video.current.currentTime = trimStart;
  };

  const addText = () => {
    const text = textInput.trim();
    if (!text) return;
    commit({ ...layers, texts: [...layers.texts, { id: layerId("t"), text: wrapText(text, TEXT_SIZE), x: 0.5, y: 0.45, color: textColor, size: TEXT_SIZE }] });
    setTextInput("");
    setTool(null);
  };

  const addSticker = (emoji: string) => {
    commit({ ...layers, stickers: [...layers.stickers, { id: layerId("s"), emoji, ...scatter(), size: 56 }] });
    setTool(null);
  };

  const removeLayer = (id: string) => {
    commit({ ...layers, texts: layers.texts.filter((t) => t.id !== id), stickers: layers.stickers.filter((s) => s.id !== id) });
    setSelected(null);
  };

  // Each tap makes the selected text or sticker a fifth bigger or smaller. Text wraps again to fit.
  const resized = (size: number, { min, max }: { min: number; max: number }, dir: 1 | -1) =>
    Math.min(max, Math.max(min, Math.round(dir > 0 ? size * 1.2 : size / 1.2)));
  const resize = (dir: 1 | -1) => commit({
    ...layers,
    texts: layers.texts.map((t) => {
      if (t.id !== selected) return t;
      const size = resized(t.size, SIZES.text, dir);
      return { ...t, size, text: wrapText(t.text, size) };
    }),
    stickers: layers.stickers.map((s) => (s.id === selected ? { ...s, size: resized(s.size, SIZES.sticker, dir) } : s)),
  });
  const chosenText = layers.texts.find((t) => t.id === selected);
  const chosen = chosenText ?? layers.stickers.find((s) => s.id === selected);
  const limits = chosenText ? SIZES.text : SIZES.sticker;

  // Drag text and stickers around the preview.
  const onStageMove = (e: React.PointerEvent) => {
    const d = dragging.current;
    const r = stage.current?.getBoundingClientRect();
    if (!d || !r) return;
    // A tap that wobbles a little only selects.
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.moved = true;
    const x = Math.min(Math.max((e.clientX - r.left) / r.width, 0.05), 0.95);
    const y = Math.min(Math.max((e.clientY - r.top) / r.height, 0.05), 0.95);
    setLayers((l) => d.kind === "text"
      ? { ...l, texts: l.texts.map((t) => (t.id === d.id ? { ...t, x, y } : t)) }
      : { ...l, stickers: l.stickers.map((s) => (s.id === d.id ? { ...s, x, y } : s)) });
  };

  const startDrag = (e: React.PointerEvent, id: string, kind: "text" | "sticker") => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    dragging.current = { id, kind, x: e.clientX, y: e.clientY, before: layers, moved: false };
    setSelected(id);
  };
  const endDrag = () => {
    const d = dragging.current;
    dragging.current = null;
    if (!d?.moved) return;
    setPast((p) => [...p.slice(-30), d.before]);
    setFuture([]);
  };

  const exportClip = () => {
    if (!draft) return;
    updateDraft({ ...layers });
    const edited = getDraft();
    // Start saving the edits now; the Post page shows the progress and any problem.
    if (edited) exportDraft(edited).catch(() => {});
    router.push("/create/publish");
  };

  const useSample = () => {
    const d: Draft = {
      url: "/samples/clip2.mp4", mimeType: "video/mp4", duration: 10, trimStart: 0, trimEnd: 10,
      effect: "none", filter: "none", overlay: "none", texts: [], stickers: [], sound: null, source: "upload",
    };
    setDraft(d);
    setLocal(d);
  };

  if (!ready) return null;

  if (!draft) {
    return (
      <main className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <p className="font-semibold">No clip to edit yet</p>
          <p className="mt-1 text-sm text-muted">Record or upload a clip first, or try the editor with a sample.</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href="/create" className="coral-gradient rounded-full px-5 py-2.5 text-sm font-semibold text-white">Record</Link>
            <button onClick={useSample} className="rounded-full bg-surface px-5 py-2.5 text-sm font-semibold">Use a sample</button>
          </div>
        </div>
      </main>
    );
  }

  const overlay = overlayStyle(layers.overlay);
  const length = draft.trimEnd - draft.trimStart;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between px-3 pt-[env(safe-area-inset-top)]">
        <button onClick={() => router.back()} aria-label="Back" className="rounded-full p-1.5 hover:bg-surface"><ArrowLeftIcon width={22} height={22} /></button>
        <h1 className="text-[16px] font-semibold">Edit Video</h1>
        <button onClick={exportClip} disabled={length > MAX_SECONDS + 0.05} className="coral-gradient rounded-lg px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-40">Export</button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:items-start lg:gap-8 lg:px-8 lg:py-4">
      <div className="max-lg:contents lg:flex lg:w-[min(400px,38vw)] lg:shrink-0 lg:flex-col">
      {/* Preview */}
      <div className={`relative mx-4 shrink-0 overflow-hidden rounded-2xl bg-black lg:mx-0 lg:aspect-[9/16] lg:h-auto lg:max-h-[calc(100dvh-11rem)] lg:min-h-0 lg:w-full ${big ? "flex-1 lg:flex-none" : "h-[42%] min-h-56"}`}>
        <div
          ref={stage}
          className="absolute inset-y-0 left-1/2 aspect-[9/16] h-full -translate-x-1/2 overflow-hidden [container-type:size]"
          onPointerMove={onStageMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={(e) => { if (e.target === e.currentTarget) { setSelected(null); togglePlay(); } }}
        >
          <video
            ref={video}
            src={draft.url}
            playsInline
            loop={false}
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = draft.trimStart; }}
            onTimeUpdate={onTimeUpdate}
            onPlay={() => syncMusic()}
            onPause={() => syncMusic()}
            onSeeked={() => syncMusic()}
            onEnded={() => { if (video.current) { video.current.currentTime = draft.trimStart; video.current.play().catch(() => {}); } }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ filter: filterCss(layers.filter) }}
          />
          {overlay && <div className="pointer-events-none absolute inset-0" style={overlay} />}
          {layers.texts.map((t) => (
            <span
              key={t.id}
              onPointerDown={(e) => startDrag(e, t.id, "text")}
              className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none select-none whitespace-pre rounded-md text-center font-bold ${selected === t.id ? "outline outline-2 outline-dashed outline-white" : ""}`}
              style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%`, color: t.color, fontSize: stageSize(t.size), lineHeight: TEXT_LINE_HEIGHT, textShadow: "0 0.55cqw 2.2cqw rgba(0,0,0,0.45)" }}
            >
              {t.text}
            </span>
          ))}
          {layers.stickers.map((s) => (
            <span
              key={s.id}
              onPointerDown={(e) => startDrag(e, s.id, "sticker")}
              className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none select-none ${selected === s.id ? "rounded-lg outline outline-2 outline-dashed outline-white" : ""}`}
              style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, fontSize: stageSize(s.size), lineHeight: TEXT_LINE_HEIGHT }}
            >
              {s.emoji}
            </span>
          ))}
          {!playing && (
            <span className="pointer-events-none absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm">
              <PlayIcon width={28} height={28} />
            </span>
          )}
        </div>
        {chosen && (
          <div className="absolute right-2 top-2 flex gap-1.5 text-xs font-semibold text-white">
            <button onClick={() => resize(-1)} disabled={chosen.size <= limits.min} aria-label="Make it smaller" className="grid size-9 place-items-center rounded-full bg-black/60 disabled:opacity-40"><MinusIcon width={16} height={16} /></button>
            <button onClick={() => resize(1)} disabled={chosen.size >= limits.max} aria-label="Make it bigger" className="grid size-9 place-items-center rounded-full bg-black/60 disabled:opacity-40"><PlusIcon width={16} height={16} /></button>
            <button onClick={() => removeLayer(chosen.id)} className="inline-flex h-9 items-center gap-1 rounded-full bg-black/60 px-3"><XIcon width={14} height={14} /> Delete</button>
          </div>
        )}
      </div>

      {/* Transport */}
      <div className="flex items-center gap-3 px-5 py-3 lg:px-1">
        <button onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>{playing ? <PauseIcon width={20} height={20} /> : <PlayIcon width={20} height={20} />}</button>
        <span className="text-xs tabular-nums text-muted">{clock(Math.max(0, time - draft.trimStart))} / {clock(length)}</span>
        <div className="ml-auto flex items-center gap-4 text-muted">
          <button onClick={undo} disabled={!past.length} aria-label="Undo" className="disabled:opacity-30"><UndoIcon width={20} height={20} /></button>
          <button onClick={redo} disabled={!future.length} aria-label="Redo" className="disabled:opacity-30"><RedoIcon width={20} height={20} /></button>
          <button onClick={() => setBig((b) => !b)} aria-label="Toggle large preview"><ExpandIcon width={20} height={20} /></button>
        </div>
      </div>

      </div>

      <div className="no-scrollbar flex-1 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),16px)] lg:max-h-[calc(100dvh-7rem)] lg:px-0">
        <h2 className="mb-3 hidden text-sm font-semibold lg:block">Timeline</h2>
        <Timeline url={draft.url} duration={draft.duration} start={draft.trimStart} end={draft.trimEnd} current={time} onChange={setTrim}
          onSeek={(t) => { if (video.current) video.current.currentTime = t; }} />

        {/* Tools */}
        <div className="mt-3 grid grid-cols-5 gap-2">
          {([
            ["trim", ScissorsIcon, "Trim"], ["text", TextIcon, "Text"], ["stickers", StickerIcon, "Stickers"],
            ["effects", SparklesIcon, "Effects"], ["filters", FilterIcon, "Filters"],
          ] as const).map(([id, Icon, label]) => (
            <button key={id} onClick={() => setTool(tool === id ? null : id)}
              className={`flex flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-medium ${tool === id ? "bg-coral/10 text-coral-ink" : "bg-surface"}`}>
              <Icon width={20} height={20} /> {label}
            </button>
          ))}
        </div>

        {tool === "trim" && (
          <p className="mt-3 rounded-xl bg-surface p-3 text-xs text-muted">Drag the coral handles on the filmstrip. Clips can be up to {MAX_SECONDS} seconds; tap the strip to jump.</p>
        )}
        {tool === "text" && (
          <div className="mt-3 rounded-xl bg-surface p-3">
            <div className="flex gap-2">
              <input value={textInput} onChange={(e) => setTextInput(e.target.value)} maxLength={60} placeholder="Type something"
                className="h-10 flex-1 rounded-lg bg-bg px-3 text-sm outline-none" onKeyDown={(e) => e.key === "Enter" && addText()} />
              <button onClick={addText} disabled={!textInput.trim()} className="rounded-lg bg-coral-fill px-4 text-sm font-semibold text-white disabled:opacity-40">Add</button>
            </div>
            <div className="mt-2 flex gap-2">
              {TEXT_COLORS.map((c) => (
                <button key={c} onClick={() => setTextColor(c)} aria-label={`Color ${c}`}
                  className={`size-7 rounded-full border-2 ${textColor === c ? "border-coral" : "border-line"}`} style={{ background: c }} />
              ))}
            </div>
          </div>
        )}
        {tool === "stickers" && (
          <div className="mt-3 grid grid-cols-6 gap-2 rounded-xl bg-surface p-3">
            {STICKERS.map((s) => <button key={s} onClick={() => addSticker(s)} className="rounded-lg py-1.5 text-2xl hover:bg-bg">{s}</button>)}
          </div>
        )}
        {tool === "effects" && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {OVERLAYS.map((o) => (
              <button key={o.slug} onClick={() => commit({ ...layers, overlay: o.slug })}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm ${layers.overlay === o.slug ? "bg-coral-fill text-white" : "bg-surface"}`}>{o.name}</button>
            ))}
          </div>
        )}
        {tool === "filters" && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {FILTERS.map((f) => (
              <button key={f.slug} onClick={() => commit({ ...layers, filter: f.slug })} className="flex w-16 shrink-0 flex-col items-center gap-1 text-[11px]">
                <span className={`block h-20 w-16 overflow-hidden rounded-lg ${layers.filter === f.slug ? "ring-2 ring-coral" : ""}`}
                  style={{ background: "linear-gradient(160deg,#ff8b91,#7c3aed 60%,#17191f)", filter: f.css }} />
                {f.name}
              </button>
            ))}
          </div>
        )}

        <button onClick={() => setMusicOpen(true)} className="mt-3 flex w-full items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm font-medium">
          <MusicIcon width={18} height={18} /> {draft.sound ?? "Add Music"}
          <ChevronRightIcon width={18} height={18} className="ml-auto text-muted" />
        </button>
      </div>

      </div>

      <MusicSheet open={musicOpen} title="Add music" none="No music (original sound)" selected={draft.sound} onClose={() => setMusicOpen(false)}
        onPick={(s) => { const d = { ...draft, sound: s }; setLocal(d); updateDraft({ sound: s }); syncMusic(s); setMusicOpen(false); }} />
    </div>
  );
}
