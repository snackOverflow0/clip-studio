"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import BottomNav from "@/components/BottomNav";
import ClipCard from "@/components/ClipCard";
import CommentsSheet from "@/components/CommentsSheet";
import ShareSheet from "@/components/ShareSheet";
import Avatar from "@/components/Avatar";
import { ChevronRightIcon, EyeIcon, SearchIcon, VerifiedIcon } from "@/components/icons";
import { clips, creatorById, creators, me, trendingTags, type Clip } from "@/lib/mock";
import { compact } from "@/lib/format";

type Tab = "foryou" | "following" | "live";
const FOLLOWING = new Set(["u3", "u5", "u4"]);
const LIVE_NOW = [
  { creatorId: "u3", title: "Dance practice 💃", viewers: 3_200 },
  { creatorId: "u2", title: "Ranked grind, come say hi", viewers: 1_140 },
  { creatorId: "u4", title: "Night market food crawl", viewers: 640 },
];

// Home: the vertical, swipeable feed from the design.
export default function FeedPage() {
  const [tab, setTab] = useState<Tab>("foryou");
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [commentsFor, setCommentsFor] = useState<Clip | null>(null);
  const [shareFor, setShareFor] = useState<Clip | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const list = tab === "following" ? clips.filter((c) => FOLLOWING.has(c.creatorId)) : clips;

  // Work out which clip is on screen.
  useEffect(() => {
    const root = scroller.current;
    if (!root || tab === "live") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { root, threshold: 0.6 }
    );
    root.querySelectorAll("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [tab, list.length]);

  // Arrow keys move between clips on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const root = scroller.current;
      if (!root || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      e.preventDefault();
      root.scrollBy({ top: (e.key === "ArrowDown" ? 1 : -1) * root.clientHeight, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const step = (dir: 1 | -1) => {
    const root = scroller.current;
    if (root) root.scrollBy({ top: dir * root.clientHeight, behavior: "smooth" });
  };

  const switchTab = (t: Tab) => {
    setTab(t);
    setActive(0);
    scroller.current?.scrollTo({ top: 0 });
  };

  return (
    <div data-fullwidth className="flex min-h-0 flex-1">
    <div className="relative min-w-0 flex-1 overflow-hidden bg-black lg:bg-bg">
      {/* Top tabs */}
      <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between bg-gradient-to-b from-black/55 to-transparent px-4 pb-6 pt-[max(env(safe-area-inset-top),14px)] text-white lg:bg-none lg:pb-3 lg:text-fg">
        <span className="w-6" />
        <nav className="flex gap-5 text-[15px] font-semibold" aria-label="Feeds">
          {([["foryou", "For You"], ["following", "Following"], ["live", "Live"]] as const).map(([id, label]) => (
            <button key={id} onClick={() => switchTab(id)} className={`relative pb-1.5 transition ${tab === id ? "text-white lg:text-fg" : "text-white/60 lg:text-muted"}`}>
              {label}
              {id === "live" && <span className="absolute -right-2 top-0 size-1.5 rounded-full bg-coral" />}
              {tab === id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-coral" />}
            </button>
          ))}
        </nav>
        <Link href="/discover" aria-label="Search" className="lg:invisible"><SearchIcon width={22} height={22} /></Link>
      </header>

      {tab === "live" ? (
        <div className="no-scrollbar h-full overflow-y-auto bg-bg px-4 pb-24 pt-24 text-fg lg:px-8 lg:pb-8 lg:pt-20">
          <h2 className="text-lg font-bold">Live now</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {LIVE_NOW.map((l) => {
              const u = creatorById(l.creatorId);
              return (
                <Link key={l.creatorId} href="/live" className="relative aspect-[3/4] overflow-hidden rounded-2xl"
                  style={{ background: `linear-gradient(160deg, hsl(${u.hue} 70% 55%), hsl(${(u.hue + 60) % 360} 70% 25%))` }}>
                  <span className="coral-gradient absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white">LIVE</span>
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/40 px-1.5 py-0.5 text-[10px] text-white"><EyeIcon width={11} height={11} /> {compact(l.viewers)}</span>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2.5 text-white">
                    <div className="flex items-center gap-1.5"><Avatar user={u} size={22} /><span className="truncate text-xs font-semibold">@{u.username}</span></div>
                    <p className="mt-1 line-clamp-2 text-xs">{l.title}</p>
                  </div>
                </Link>
              );
            })}
            <Link href="/live" className="grid aspect-[3/4] place-items-center rounded-2xl border-2 border-dashed border-coral/50 text-center text-sm font-semibold text-coral">
              <span>+<br />Go live</span>
            </Link>
          </div>
        </div>
      ) : (
        <div ref={scroller} className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll">
          {list.map((clip, i) => (
            <div key={`${tab}-${clip.id}`} data-index={i} className="h-full snap-start snap-always">
              <ClipCard
                clip={clip}
                active={i === active}
                muted={muted}
                onToggleMute={() => setMuted((m) => !m)}
                onOpenComments={setCommentsFor}
                onOpenShare={setShareFor}
              />
            </div>
          ))}
        </div>
      )}

      {tab !== "live" && (
        <div className="absolute right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
          <button onClick={() => step(-1)} disabled={active === 0} aria-label="Previous clip" className="grid size-11 place-items-center rounded-full bg-surface text-fg transition hover:bg-surface-2 disabled:opacity-30">
            <ChevronRightIcon width={20} height={20} className="-rotate-90" />
          </button>
          <button onClick={() => step(1)} disabled={active >= list.length - 1} aria-label="Next clip" className="grid size-11 place-items-center rounded-full bg-surface text-fg transition hover:bg-surface-2 disabled:opacity-30">
            <ChevronRightIcon width={20} height={20} className="rotate-90" />
          </button>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-30">
        <BottomNav overlay={tab !== "live"} />
      </div>

      <CommentsSheet clip={commentsFor} onClose={() => setCommentsFor(null)} />
      <ShareSheet clip={shareFor} onClose={() => setShareFor(null)} />
    </div>

    {/* Right panel on wide screens: suggested creators and trending hashtags */}
    <aside className="no-scrollbar hidden w-80 shrink-0 overflow-y-auto border-l border-line px-5 py-6 xl:block">
      <h2 className="text-sm font-semibold">Suggested creators</h2>
      <ul className="mt-3 space-y-3">
        {creators.filter((c) => c.id !== me.id).map((u) => (
          <li key={u.id} className="flex items-center gap-3">
            <Link href={`/u/${u.username}`}><Avatar user={u} size={40} /></Link>
            <Link href={`/u/${u.username}`} className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate text-sm font-semibold">{u.username} {u.verified && <VerifiedIcon />}</p>
              <p className="truncate text-xs text-muted">{compact(u.followers)} followers</p>
            </Link>
            <Link href={`/u/${u.username}`} className="rounded-lg border border-coral px-3 py-1 text-xs font-semibold text-coral hover:bg-coral hover:text-white">Follow</Link>
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-sm font-semibold">Trending hashtags</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {trendingTags.slice(0, 6).map((t) => (
          <Link key={t.tag} href={`/tag/${t.tag.toLowerCase()}`} className="rounded-full bg-surface px-3 py-1.5 text-xs">
            <span className="font-semibold text-coral">#</span>{t.tag} <span className="text-muted">{compact(t.clips)}</span>
          </Link>
        ))}
      </div>
      <p className="mt-8 text-[11px] leading-5 text-muted">Use ↑ and ↓ to move between clips. Clip Studio, 2026.</p>
    </aside>
    </div>
  );
}
