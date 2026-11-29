"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import ProfileView from "@/components/ProfileView";
import BottomNav from "@/components/BottomNav";
import { creators, me } from "@/lib/mock";

// Another creator's public profile.
export default function CreatorPage() {
  const { username } = useParams<{ username: string }>();
  const user = creators.find((c) => c.username === decodeURIComponent(username ?? ""));

  return (
    <>
      <PageHeader title={user ? user.displayName : "Profile"} back />
      {user ? (
        <ProfileView user={user} isMe={user.id === me.id} />
      ) : (
        <main className="flex-1 px-8 py-16 text-center">
          <p className="font-semibold">This account doesn&apos;t exist</p>
          <Link href="/discover" className="mt-3 inline-block text-sm font-semibold text-coral">Search for people</Link>
        </main>
      )}
      <BottomNav />
    </>
  );
}
