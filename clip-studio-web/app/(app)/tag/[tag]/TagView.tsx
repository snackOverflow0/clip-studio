"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import ClipTile from "@/components/ClipTile";
import BottomNav from "@/components/BottomNav";
import Loading from "@/components/Loading";
import LoadError from "@/components/LoadError";
import { clips as samples } from "@/lib/mock";
import { fetchClipsByTag } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { compact } from "@/lib/format";

// Hashtag page: every published clip tagged #tag (from the database; samples only without one).
export default function TagView() {
  const { tag } = useParams<{ tag: string }>();
  const t = decodeURIComponent(tag ?? "").toLowerCase().replace(/^#/, "");
  const [attempt, setAttempt] = useState(0);
  // null when the clips couldn't be loaded.
  const list = useLoad(`${t}:${attempt}`, () =>
    hasSupabase ? fetchClipsByTag(t).catch(() => null) : Promise.resolve(samples.filter((c) => c.caption.toLowerCase().includes(`#${t}`))));

  return (
    <>
      <PageHeader title={`#${t}`} back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-6">
        <div className="flex items-center gap-4 py-5">
          <span className="coral-gradient grid size-20 place-items-center rounded-2xl text-4xl font-bold text-white">#</span>
          <div>
            <h2 className="text-xl font-bold">#{t}</h2>
            <p className="text-sm text-muted">{list ? `${compact(list.length)} ${list.length === 1 ? "clip" : "clips"}` : " "}</p>
          </div>
        </div>
        {list === undefined ? <Loading /> : list === null ? <LoadError what="these clips" onRetry={() => setAttempt((n) => n + 1)} /> : list.length ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">{list.map((c) => <ClipTile key={c.id} clip={c} details />)}</div>
        ) : (
          <p className="py-12 text-center text-sm text-muted">No clips with #{t} yet. Be the first to post one.</p>
        )}
      </main>
      <BottomNav />
    </>
  );
}
