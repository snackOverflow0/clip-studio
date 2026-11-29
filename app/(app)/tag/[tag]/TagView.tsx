"use client";

import { useParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import ClipTile from "@/components/ClipTile";
import BottomNav from "@/components/BottomNav";
import { clips, trendingTags } from "@/lib/mock";
import { compact } from "@/lib/format";

// Hashtag page: every clip whose caption uses #tag.
export default function TagView() {
  const { tag } = useParams<{ tag: string }>();
  const t = decodeURIComponent(tag ?? "").toLowerCase();
  const list = clips.filter((c) => c.caption.toLowerCase().includes(`#${t}`));
  const total = trendingTags.find((x) => x.tag.toLowerCase() === t)?.clips ?? list.length;

  return (
    <>
      <PageHeader title={`#${t}`} back />
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pb-6">
        <div className="flex items-center gap-4 py-5">
          <span className="coral-gradient grid size-20 place-items-center rounded-2xl text-4xl font-bold text-white">#</span>
          <div>
            <h2 className="text-xl font-bold">#{t}</h2>
            <p className="text-sm text-muted">{compact(total)} clips</p>
          </div>
        </div>
        {list.length ? (
          <div className="grid grid-cols-3 gap-1.5 md:grid-cols-4 lg:grid-cols-5 lg:gap-3">{list.map((c) => <ClipTile key={c.id} clip={c} />)}</div>
        ) : (
          <p className="py-12 text-center text-sm text-muted">No clips with #{t} yet. Be the first to post one.</p>
        )}
      </main>
      <BottomNav />
    </>
  );
}
