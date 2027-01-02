import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/components/Loading";
import TagView from "./TagView";

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }): Promise<Metadata> {
  return { title: `#${decodeURIComponent((await params).tag).toLowerCase().replace(/^#/, "")}` };
}

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <TagView />
    </Suspense>
  );
}
