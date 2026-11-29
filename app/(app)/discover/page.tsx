"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import BottomNav from "@/components/BottomNav";
import ClipTile from "@/components/ClipTile";
import Avatar from "@/components/Avatar";
import { SearchIcon, VerifiedIcon, XIcon } from "@/components/icons";
import { clips, creators, trendingTags } from "@/lib/mock";
import { compact } from "@/lib/format";

type Scope = "top" | "clips" | "people" | "tags";

// Discover: search clips, people and hashtags, with trending hashtags and clips.
export default function DiscoverPage() {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<Scope>("top");
  const query = q.trim().toLowerCase().replace(/^#/, "");

  const results = useMemo(() => {
    if (!query) return null;
    return {
      clips: clips.filter((c) => c.caption.toLowerCase().includes(query) || c.sound.toLowerCase().includes(query)),
      people: creators.filter((u) => u.username.includes(query) || u.displayName.toLowerCase().includes(query)),
      tags: trendingTags.filter((t) => t.tag.toLowerCase().includes(query)),
    };
  }, [query]);

  return (
    <>
      <div className="px-4 pb-2 pt-[max(env(safe-area-inset-top),14px)] lg:px-8 lg:pt-6">
        <label className="flex h-11 items-center gap-2 rounded-full bg-surface px-4">
          <SearchIcon width={18} height={18} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search clips, people or #hashtags"
            aria-label="Search"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          {q && <button onClick={() => setQ("")} aria-label="Clear search"><XIcon width={16} height={16} className="text-muted" /></button>}
        </label>
        {results && (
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

      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-6 lg:px-8">
        {!results ? (
          <>
            <h2 className="mt-2 text-[15px] font-semibold">Trending hashtags</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {trendingTags.map((t) => (
                <Link key={t.tag} href={`/tag/${t.tag.toLowerCase()}`} className="rounded-full bg-surface px-3 py-1.5 text-sm">
                  <span className="font-semibold text-coral">#</span>{t.tag}
                  <span className="ml-1.5 text-xs text-muted">{compact(t.clips)}</span>
                </Link>
              ))}
            </div>
            <h2 className="mt-6 text-[15px] font-semibold">Trending clips</h2>
            <div className="mt-2 grid grid-cols-3 gap-1.5 md:grid-cols-4 lg:grid-cols-5 lg:gap-3">
              {[...clips].sort((a, b) => b.views - a.views).map((c) => <ClipTile key={c.id} clip={c} />)}
            </div>
          </>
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
                        <span className="rounded-full bg-coral px-4 py-1.5 text-xs font-semibold text-white">View</span>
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
                        <span className="grid size-11 place-items-center rounded-full bg-surface text-lg font-bold text-coral">#</span>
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
                <div className="grid grid-cols-3 gap-1.5 md:grid-cols-4 lg:grid-cols-5 lg:gap-3">{results.clips.map((c) => <ClipTile key={c.id} clip={c} />)}</div>
              </section>
            )}
            {results.people.length + results.tags.length + results.clips.length === 0 && (
              <p className="py-16 text-center text-sm text-muted">No results for &ldquo;{q}&rdquo;. Try another word or hashtag.</p>
            )}
          </div>
        )}
      </main>
      <BottomNav />
    </>
  );
}
