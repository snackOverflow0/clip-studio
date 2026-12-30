import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/components/Loading";
import { fetchProfile } from "@/lib/data";
import CreatorView from "./CreatorView";

// The browser tab's title, and the preview that chat apps show for a shared link.
export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const username = decodeURIComponent((await params).username);
  const user = await fetchProfile({ username }).catch(() => null);
  if (!user) return { title: "Profile" };
  const title = `${user.displayName} (@${user.username})`;
  const description = user.bio || `See @${user.username}'s clips on Clip Studio.`;
  const images = user.avatarUrl ? [user.avatarUrl] : [];
  return {
    title, description,
    openGraph: { title, description, images, siteName: "Clip Studio", type: "profile" },
    twitter: { title, description, images, card: "summary" },
  };
}

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <CreatorView />
    </Suspense>
  );
}
