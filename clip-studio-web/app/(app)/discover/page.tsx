"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import ClipTile from "@/components/ClipTile";
import Avatar from "@/components/Avatar";
import ThemeToggle from "@/components/ThemeToggle";
import { SearchIcon, TargetIcon, VerifiedIcon, XIcon } from "@/components/icons";
import { clips as sampleClips, creators as sampleCreators, trendingTags as sampleTags, type Clip } from "@/lib/mock";
import { fetchExplore, fetchTrendingTags, searchClips, searchProfiles, searchTags } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import Loading from "@/components/Loading";
import LoadError from "@/components/LoadError";
import { compact } from "@/lib/format";

type Scope = "top" | "clips" | "people" | "tags";

// Explore categories. A clip belongs to a category when its caption or sound mentions one of
// the words (later this comes from the clip's own category field in the database).
const CATEGORIES: { id: string; label: string; words: string[] }[] = [
  { id: "all", label: "All", words: [] },
  { id: "trending", label: "Trending", words: [] },
  { id: "funny", label: "Funny", words: ["funny", "#pets", "#cat", "#dog"] },
  { id: "dance", label: "Dance", words: ["dance", "challenge"] },
  { id: "food", label: "Food", words: ["food", "street food", "binondo"] },
  { id: "travel", label: "Travel", words: ["launion", "surf", "sunset", "manila", "city"] },
  { id: "gaming", label: "Gaming", words: ["gaming", "clutch"] },
  { id: "tech", label: "Tech", words: ["coding", "nextjs", "buildinpublic"] },
];

const inCategory = (c: Clip, id: string) => {
  const cat = CATEGORIES.find((x) => x.id === id);
  if (!cat || !cat.words.length) return true;
  const text = `${c.caption} ${c.sound}`.toLowerCase();
  return cat.words.some((w) => text.includes(w));
};

// Explore: category chips and a grid of clips, plus search across clips, people and hashtags.
// The sidebar's search box opens this page with ?q=.
export default function DiscoverPage() {
  return (
    <Suspense fallback={null}>
      <ExploreRoute />
    </Suspense>
  );
}

// A new search from the sidebar starts the page afresh with that query.
function ExploreRoute() {
  const initial = useSearchParams().get("q") ?? "";
  return <Explore key={initial} initial={initial} />;
}

function Explore({ initial }: { initial: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [cat, setCat] = useState("all");
  const [scope, setScope] = useState<Scope>("top");
  const query = q.trim().toLowerCase().replace(/^#/, "");

  // Real clips, people and hashtags from the database (samples only when there is none).
  // `all` is null when the clips couldn't be loaded.
  const [attempt, setAttempt] = useState(0);
  const all = useLoad(`explore:${attempt}`, () => (hasSupabase ? fetchExplore().catch(() => null) : Promise.resolve(sampleClips)));
  const tags = useLoad("tags", () => (hasSupabase ? fetchTrendingTags(20) : Promise.resolve(sampleTags)));

  // Search as you type, a moment after the typing stops.
  const [debounced, setDebounced] = useState(query);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query), 250);
    return () => window.clearTimeout(id);
  }, [query]);
  const found = useLoad(`search:${debounced}:${attempt}`, async () => {
    if (!debounced) return null;
    if (!hasSupabase) {
      return {
        clips: sampleClips.filter((c) => c.caption.toLowerCase().includes(debounced) || c.sound.toLowerCase().includes(debounced)),
        people: sampleCreators.filter((u) => u.username.includes(debounced) || u.displayName.toLowerCase().includes(debounced)),
        tags: sampleTags.filter((t) => t.tag.toLowerCase().includes(debounced)),
      };
    }
    try {
      const [clips, people, tags] = await Promise.all([searchClips(debounced), searchProfiles(debounced), searchTags(debounced)]);
      return { clips, people, tags };
    } catch { return "failed"; }
  });
  const failed = !!query && found === "failed" && debounced === query;
  const results = query ? (found && found !== "failed" && debounced === query ? found : undefined) : null;

  // How many results each tab has, so an empty tab can say so and point to the others.
  const counts = results && { clips: results.clips.length, people: results.people.length, tags: results.tags.length };
  const total = counts ? counts.clips + counts.people + counts.tags : 0;
  const shown = !counts || scope === "top" ? total : counts[scope];

  const grid = useMemo(() => {
    const list = (all ?? []).filter((c) => inCategory(c, cat));
    return cat === "trending" ? [...list].sort((a, b) => b.views + b.likes * 5 - (a.views + a.likes * 5)) : list;
  }, [all, cat]);

  const clear = () => { setQ(""); router.replace("/discover"); };

  return (
    <>
      <div className="px-4 pb-2 pt-[max(env(safe-area-inset-top),14px)] lg:px-8 lg:pt-6">
        <div className="flex items-center gap-2 lg:hidden">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-full bg-surface px-4 focus-within:ring-2 focus-within:ring-coral/50">
          <SearchIcon width={18} height={18} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search clips, people or #hashtags"
            aria-label="Search"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          {q && <button onClick={clear} aria-label="Clear search"><XIcon width={16} height={16} className="text-muted" /></button>}
        </label>
          <ThemeToggle />
        </div>
        {query && (
          <div className="mt-3 flex items-center gap-3 lg:mt-0">
            <p className="hidden text-lg font-bold lg:block">Results for &ldquo;{q}&rdquo;</p>
            <button onClick={clear} className="hidden text-sm font-semibold text-muted hover:text-fg lg:block">Clear</button>
          </div>
        )}
        {query && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {(["top", "clips", "people", "tags"] as const).map((s) => (
              <button key={s} onClick={() => setScope(s)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium capitalize ${scope === s ? "bg-fg text-bg" : "bg-surface text-muted"}`}>
                {s === "tags" ? "Hashtags" : s}
              </button>
            ))}
          </div>
        )}
      </div>

      <main data-fullwidth className="no-scrollbar flex-1 overflow-y-auto px-4 pb-6 lg:px-8">
        {!query ? (
          <>
            <div role="tablist" aria-label="Categories" className="no-scrollbar sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-bg px-4 py-3 lg:-mx-8 lg:px-8">
              <Link href="/duel" className="flex shrink-0 items-center gap-1.5 rounded-lg bg-coral-fill px-3.5 py-1.5 text-[15px] font-semibold text-white hover:bg-coral-fill-hover">
                <TargetIcon width={16} height={16} /> Laser Tag
              </Link>
              {CATEGORIES.map((c) => (
                <button key={c.id} role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}
                  className={`shrink-0 rounded-lg px-3.5 py-1.5 text-[15px] font-semibold transition-colors ${cat === c.id ? "bg-fg text-bg" : "bg-surface text-fg hover:bg-surface-2"}`}>
                  {c.label}
                </button>
              ))}
            </div>
            {all === undefined ? <Loading /> : all === null ? <LoadError what="clips" onRetry={() => setAttempt((n) => n + 1)} /> : grid.length ? (
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {grid.map((c, i) => <ClipTile key={c.id} clip={c} details badge={cat === "trending" && i < 3 ? `#${i + 1}` : undefined} />)}
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-muted">{all.length ? "Nothing in this category yet. Try All or Trending." : "No clips yet. Upload the first one!"}</p>
            )}
            {(tags?.length ?? 0) > 0 && <h2 className="mt-8 text-[15px] font-bold">Trending hashtags</h2>}
            <div className="mt-2 flex flex-wrap gap-2">
              {(tags ?? []).map((t) => (
                <Link key={t.tag} href={`/tag/${t.tag.toLowerCase()}`} className="rounded-full bg-surface px-3 py-1.5 text-sm hover:bg-surface-2">
                  <span className="font-semibold text-coral-ink">#</span>{t.tag}
                  <span className="ml-1.5 text-xs text-muted">{compact(t.clips)}</span>
                </Link>
              ))}
            </div>
          </>
        ) : failed ? (
          <LoadError what="the results" onRetry={() => setAttempt((n) => n + 1)} />
        ) : !results ? (
          <Loading />
        ) : (
          <div className="space-y-6 pt-2">
            {(scope === "top" || scope === "people") && results.people.length > 0 && (
              <section>
                {scope === "top" && <h2 className="mb-2 text-[15px] font-semibold">People</h2>}
                <ul className="space-y-3">
                  {results.people.map((u) => (
                    <li key={u.id}>
                      <Link href={`/u/${u.username}`} className="flex items-center gap-3">
                        <Avatar user={u} size={44} />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1 font-semibold">{u.username} {u.verified && <VerifiedIcon />}</p>
                          <p className="text-xs text-muted">{u.displayName} · {compact(u.followers)} followers</p>
                        </div>
                        <span className="rounded-full bg-coral-fill px-4 py-1.5 text-xs font-semibold text-white">View</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(scope === "top" || scope === "tags") && results.tags.length > 0 && (
              <section>
                {scope === "top" && <h2 className="mb-2 text-[15px] font-semibold">Hashtags</h2>}
                <ul className="space-y-2">
                  {results.tags.map((t) => (
                    <li key={t.tag}>
                      <Link href={`/tag/${t.tag.toLowerCase()}`} className="flex items-center gap-3">
                        <span className="grid size-11 place-items-center rounded-full bg-surface text-lg font-bold text-coral-ink">#</span>
                        <div><p className="font-semibold">{t.tag}</p><p className="text-xs text-muted">{compact(t.clips)} clips</p></div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(scope === "top" || scope === "clips") && results.clips.length > 0 && (
              <section>
                {scope === "top" && <h2 className="mb-2 text-[15px] font-semibold">Clips</h2>}
                <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">{results.clips.map((c) => <ClipTile key={c.id} clip={c} details />)}</div>
              </section>
            )}
            {total === 0 ? (
              <p className="py-16 text-center text-sm text-muted">No results for &ldquo;{q}&rdquo;. Try another word or hashtag.</p>
            ) : shown === 0 && (
              <div className="py-16 text-center text-sm text-muted">
                <p>No {scope === "tags" ? "hashtags" : scope} match &ldquo;{q}&rdquo;.</p>
                <button onClick={() => setScope("top")} className="mt-3 rounded-lg bg-surface px-5 py-2.5 font-semibold text-fg hover:bg-surface-2">See all results</button>
              </div>
            )}
          </div>
        )}
      </main>
      <BottomNav />
    </>
  );
}
