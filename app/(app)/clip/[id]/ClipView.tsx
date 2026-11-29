"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import ClipCard from "@/components/ClipCard";
import CommentsSheet from "@/components/CommentsSheet";
import ShareSheet from "@/components/ShareSheet";
import { ArrowLeftIcon } from "@/components/icons";
import { clipById, type Clip } from "@/lib/mock";

// A single clip (opened from a grid or a shared link).
export default function ClipView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const clip = clipById(id ?? "");
  const [muted, setMuted] = useState(true);
  const [commentsFor, setCommentsFor] = useState<Clip | null>(null);
  const [shareFor, setShareFor] = useState<Clip | null>(null);

  if (!clip) {
    return (
      <main className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <p className="font-semibold">This clip isn&apos;t available</p>
          <p className="mt-1 text-sm text-muted">It may have been removed.</p>
          <Link href="/" className="mt-4 inline-block text-sm font-semibold text-coral">Back to the feed</Link>
        </div>
      </main>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden bg-black lg:bg-bg">
      <button
        onClick={() => router.back()}
        aria-label="Back"
        className="absolute left-3 top-[max(env(safe-area-inset-top),14px)] z-30 grid size-9 place-items-center rounded-full bg-black/30 text-white backdrop-blur-sm"
      >
        <ArrowLeftIcon width={20} height={20} />
      </button>
      <ClipCard clip={clip} active muted={muted} onToggleMute={() => setMuted((m) => !m)} onOpenComments={setCommentsFor} onOpenShare={setShareFor} />
      <CommentsSheet clip={commentsFor} onClose={() => setCommentsFor(null)} />
      <ShareSheet clip={shareFor} onClose={() => setShareFor(null)} />
    </div>
  );
}
