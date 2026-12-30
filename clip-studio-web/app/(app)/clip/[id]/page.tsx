import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/components/Loading";
import { fetchClip } from "@/lib/data";
import ClipView from "./ClipView";

// The browser tab's title, and the preview that chat apps show for a shared link.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const clip = await fetchClip(id).catch(() => null);
  if (!clip?.creator) return { title: "Clip" };
  const by = `@${clip.creator.username}`;
  const title = clip.caption ? `${clip.caption.length > 70 ? `${clip.caption.slice(0, 69).trimEnd()}…` : clip.caption} by ${by}` : `Clip by ${by}`;
  const description = `Watch ${by}'s clip on Clip Studio.`;
  const images = clip.posterUrl ? [clip.posterUrl] : [];
  return {
    title, description,
    openGraph: { title, description, images, siteName: "Clip Studio", type: "video.other" },
    twitter: { title, description, images, card: images.length ? "summary_large_image" : "summary" },
  };
}

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ClipView />
    </Suspense>
  );
}
