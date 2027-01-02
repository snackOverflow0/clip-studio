"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import PageHeader from "@/components/PageHeader";
import { CheckIcon, CommentIcon, MapPinIcon, SparklesIcon } from "@/components/icons";
import { clearDraft, draftNumber, getDraft, onDraftChange } from "@/lib/draft";
import { useMounted } from "@/lib/useMounted";
import { createCompositor } from "@/lib/compose";
import { exportDraft, exportState, idleExportState, onExportState } from "@/lib/exportClip";
import { forRecognition } from "@/lib/recognise";
import { suggestCaption, type Suggestions } from "@/lib/suggest";
import { clips, me } from "@/lib/mock";
import { useAuth } from "@/lib/auth";
import { publishClip } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";

const THUMBS = 6;

// Publish: thumbnail, caption with AI suggestions, optional location, comments setting, Post.
export default function PublishPage() {
  return <Publish key={useSyncExternalStore(onDraftChange, draftNumber, () => 0)} />;
}

function Publish() {
  const router = useRouter();
  const { session, user, requireAuth } = useAuth();
  const [postError, setPostError] = useState("");
  const draft = useSyncExternalStore(onDraftChange, getDraft, () => null);
  const ready = useMounted();
  const saving = useSyncExternalStore(onExportState, exportState, idleExportState);
  const [frames, setFrames] = useState<string[]>([]);
  const [thumb, setThumb] = useState(0);
  const [caption, setCaption] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [ideas, setIdeas] = useState<Suggestions | null>(null);
  const looks = useRef<Float32Array[]>([]); // the same moments without edits, for the AI to look at
  const [locOn, setLocOn] = useState(false);
  const [location, setLocation] = useState("");
  const [locStatus, setLocStatus] = useState<"idle" | "finding" | "found" | "denied">("idle");
  const [allowComments, setAllowComments] = useState(true);
  const [posting, setPosting] = useState(0); // 0 = not posting, 1..100 = progress
  const [done, setDone] = useState<string | null>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);

  // Thumbnail options: frames spread across the trimmed range, with the edits drawn in.
  useEffect(() => {
    if (!draft) return;
    let cancelled = false;
    const v = document.createElement("video");
    v.src = draft.url; v.muted = true; v.playsInline = true;
    const c = document.createElement("canvas"); c.width = 360; c.height = 640;
    const compositor = createCompositor(c, draft);
    const out: string[] = [];
    looks.current = [];
    const len = draft.trimEnd - draft.trimStart;
    const grab = (i: number, draw: (v: HTMLVideoElement) => void) => {
      if (cancelled || i >= THUMBS) return;
      v.currentTime = draft.trimStart + (len / THUMBS) * (i + 0.5);
      v.onseeked = () => {
        const look = forRecognition(v);
        if (look) looks.current.push(look);
        draw(v);
        try { out.push(c.toDataURL("image/jpeg", 0.75)); } catch { out.push(""); }
        setFrames([...out]);
        grab(i + 1, draw);
      };
    };
    v.onloadeddata = () => { compositor.then((draw) => grab(0, draw)).catch(() => {}); };
    return () => { cancelled = true; };
  }, [draft]);

  const suggest = async () => {
    if (!draft) return;
    setSuggesting(true);
    // The cover frames load right after the page opens; give them a moment if Suggest was quicker.
    for (let i = 0; i < 30 && looks.current.length < THUMBS; i++) await new Promise((r) => setTimeout(r, 100));
    setIdeas(await suggestCaption({ caption, location: locOn ? location : null, frames: looks.current, round: ideas ? ideas.round + 1 : 0 }));
    setSuggesting(false);
  };

  const addTag = (tag: string) => {
    setCaption((c) => `${c.trimEnd()} #${tag}`.trimStart().slice(0, 300));
    setIdeas((i) => (i ? { ...i, hashtags: i.hashtags.filter((t) => t !== tag) } : i));
  };

  // One decimal is an area of about 11 km. The tag is public, so it must not point at someone's home.
  const findLocation = () => {
    setLocOn(true);
    if (!navigator.geolocation) { setLocStatus("denied"); return; }
    setLocStatus("finding");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocStatus("found"); setLocation((l) => l || `${p.coords.latitude.toFixed(1)}, ${p.coords.longitude.toFixed(1)}`); },
      () => setLocStatus("denied"),
      { timeout: 8000 }
    );
  };

  // With Supabase: wait for the edited video, upload it and the cover to Storage, then save the clip row.
  const postReal = () => requireAuth(() => askBeforeClosing(async () => {
    if (!draft || posting || !session) return;
    setPostError(""); setPosting(1);
    try {
      const clip = await exportDraft(draft);
      setPosting(3);
      const cover = frames[thumb] ? await (await fetch(frames[thumb])).blob() : null;
      const id = await publishClip({
        userId: session.user.id,
        video: clip.blob,
        mimeType: clip.mimeType,
        cover,
        caption: caption.trim(),
        sound: draft.sound ?? `original sound - ${user?.username ?? "creator"}`,
        durationSeconds: Math.min(30, clip.duration),
        trimStart: 0, // the uploaded file is already trimmed
        location: locOn && location.trim() ? location.trim() : null,
        allowComments,
        onProgress: (p) => setPosting(Math.max(3, p)),
      });
      setDone(id);
    } catch (e) {
      setPosting(0);
      setPostError(e instanceof Error ? e.message : "Upload failed. Try again.");
    }
  }));

  const post = async () => {
    if (hasSupabase) { postReal(); return; }
    if (!draft || posting) return;
    setPostError(""); setPosting(1);
    let videoUrl: string;
    try { videoUrl = URL.createObjectURL((await exportDraft(draft)).blob); }
    catch (e) { setPosting(0); setPostError(e instanceof Error ? e.message : "Couldn't save your edits. Try again."); return; }
    let p = 1;
    const id = window.setInterval(() => {
      p = Math.min(100, p + 7 + Math.random() * 12);
      setPosting(Math.round(p));
      if (p >= 100) {
        window.clearInterval(id);
        const newId = `local-${Date.now()}`;
        // Demo mode: the new clip joins the sample feed for this session.
        clips.unshift({
          id: newId, creatorId: me.id, videoUrl, caption: caption.trim() || "New clip ✨",
          sound: draft.sound ?? `original sound - ${me.username}`, durationSeconds: Math.round(draft.trimEnd - draft.trimStart),
          likes: 0, comments: 0, saves: 0, shares: 0, views: 0,
          location: locOn && location.trim() ? location.trim() : undefined,
          effect: draft.effect !== "none" ? draft.effect : undefined,
          createdAt: new Date().toISOString().slice(0, 10), hue: 356,
        });
        setDone(newId);
      }
    }, 180);
  };

  if (!ready) return null;
  if (!draft) {
    return (
      <>
        <PageHeader title="Post" back />
        <main className="grid flex-1 place-items-center p-8 text-center">
          <div><p className="font-semibold">Nothing to post yet</p>
            <Link href="/create" className="coral-gradient mt-4 inline-block rounded-full px-5 py-2.5 text-sm font-semibold text-white">Create a clip</Link></div>
        </main>
      </>
    );
  }

  if (done) {
    return (
      <main className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <span className="coral-gradient mx-auto grid size-16 place-items-center rounded-full text-white"><CheckIcon width={30} height={30} /></span>
          <h1 className="mt-4 text-xl font-bold">Your clip is live!</h1>
          <p className="mt-1 text-sm text-muted">It&apos;s in the feed now. Check your analytics to see how it does.</p>
          <div className="mt-6 flex justify-center gap-2">
            <button onClick={() => { router.push(`/clip/${done}`); }} className="coral-gradient rounded-full px-5 py-2.5 text-sm font-semibold text-white">View clip</button>
            <button onClick={() => { clearDraft(); router.push("/create"); }} className="rounded-full bg-surface px-5 py-2.5 text-sm font-semibold">Create another</button>
          </div>
        </div>
      </main>
    );
  }

  // The edits are still being saved after Post was tapped: show that first, then the upload.
  const waiting = posting === 1 && saving.status === "running";
  const savedPct = Math.round(saving.progress * 100);
  const tagCount = (caption.match(/#\w+/g) ?? []).length;

  return (
    <>
      <PageHeader title="Post" back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-28 pt-4 lg:mx-auto lg:w-full lg:max-w-2xl lg:pt-8">
        <div className="flex gap-3">
          <div className="relative aspect-[9/16] w-28 shrink-0 overflow-hidden rounded-xl bg-surface-2">
            {frames[thumb] && <img src={frames[thumb]} alt="Selected thumbnail" className="h-full w-full object-cover" />}
            <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[10px] font-semibold text-white">Cover</span>
          </div>
          <div className="flex-1">
            <textarea
              ref={captionRef}
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, 300))}
              placeholder="Describe your clip... add #hashtags and @mentions"
              className="h-32 w-full resize-none rounded-xl bg-surface p-3 text-sm outline-none placeholder:text-muted"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{tagCount} hashtags</span><span>{caption.length}/300</span></div>
          </div>
        </div>

        <h2 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">Choose a cover</h2>
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
          {Array.from({ length: THUMBS }).map((_, i) => (
            <button key={i} onClick={() => setThumb(i)} aria-label={`Cover option ${i + 1}`}
              className={`aspect-[9/16] w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2 ${thumb === i ? "ring-2 ring-coral" : ""}`}>
              {frames[i] && <img src={frames[i]} alt="" className="h-full w-full object-cover" />}
            </button>
          ))}
        </div>

        <div className="mt-5 rounded-2xl bg-surface p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm font-semibold"><SparklesIcon width={18} height={18} className="text-coral-ink" /> AI suggestions</p>
            <button onClick={suggest} disabled={suggesting} className="rounded-full bg-coral-fill px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
              {suggesting ? "Looking…" : ideas ? "Refresh" : "Suggest"}
            </button>
          </div>
          {!ideas && !suggesting && <p className="mt-2 text-xs text-muted">AI looks at your clip on this device and suggests captions and hashtags. Your video isn&apos;t sent anywhere. The first time downloads about 13 MB.</p>}
          {ideas && (
            <div className="mt-3 space-y-3">
              <p role="status" className="text-xs text-muted">{ideas.note}</p>
              <div className="space-y-1.5">
                {ideas.captions.map((c) => (
                  <button key={c} onClick={() => setCaption((cur) => `${c} ${(cur.match(/#\w+/g) ?? []).join(" ")}`.trim())}
                    className="block w-full rounded-xl bg-bg px-3 py-2 text-left text-sm hover:ring-1 hover:ring-coral">{c}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ideas.hashtags.map((t) => (
                  <button key={t} onClick={() => addTag(t)} className="rounded-full border border-coral/40 px-2.5 py-1 text-xs font-medium text-coral-ink">+ #{t}</button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 divide-y divide-line rounded-2xl bg-surface">
          <div className="p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-semibold"><MapPinIcon width={18} height={18} /> Location tag <span className="font-normal text-muted">(optional)</span></p>
              <Toggle on={locOn} onChange={(on) => { setLocOn(on); if (!on) setLocStatus("idle"); }} label="Location tag" />
            </div>
            {locOn && (
              <div className="mt-3">
                <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} placeholder="e.g. San Juan, La Union" className="input" />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                  <span>{locStatus === "finding" ? "Finding you…" : locStatus === "denied" ? "Location access is off, type a place instead." : locStatus === "found" ? "This is only your rough area. Type its name if you like." : "Type a place or use your current location."}</span>
                  <button onClick={findLocation} className="font-semibold text-coral-ink">Use current</button>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between p-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><CommentIcon width={18} height={18} /> Allow comments</p>
            <Toggle on={allowComments} onChange={setAllowComments} label="Allow comments" />
          </div>
        </div>
      </main>

      <div className="absolute inset-x-0 bottom-0 border-t border-line bg-bg px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-3 lg:px-[max(1rem,calc((100%-42rem)/2))]">
        {posting > 0 ? (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-surface"><div className="coral-gradient h-full transition-all" style={{ width: `${waiting ? savedPct : posting}%` }} /></div>
            <p className="mt-1.5 text-center text-xs text-muted">{waiting ? `Saving your edits… ${savedPct}%. Keep this page open.` : `Posting… ${posting}%. Keep this page open.`}</p>
          </div>
        ) : (
          <>
            {saving.status === "running" && <p className="mb-2 text-center text-xs text-muted">Saving your edits… {savedPct}%</p>}
            {saving.status === "failed" && !postError && <p className="mb-2 text-center text-xs text-coral-ink">Your edits aren&apos;t saved yet. Tap Post to try again.</p>}
            {postError && <p className="mb-2 text-center text-sm text-coral-ink">{postError}</p>}
            <button onClick={post} className="coral-gradient h-12 w-full rounded-full text-sm font-bold text-white">{hasSupabase && !session ? "Log in to post" : "Post"}</button>
          </>
        )}
      </div>
    </>
  );
}

/** Runs `work`; closing or reloading the page before it finishes makes the browser ask first. */
async function askBeforeClosing(work: () => Promise<void>) {
  const ask = (e: BeforeUnloadEvent) => e.preventDefault();
  window.addEventListener("beforeunload", ask);
  try { await work(); } finally { window.removeEventListener("beforeunload", ask); }
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-6 w-11 rounded-full transition ${on ? "bg-coral" : "bg-light-gray/60"}`}>
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}
