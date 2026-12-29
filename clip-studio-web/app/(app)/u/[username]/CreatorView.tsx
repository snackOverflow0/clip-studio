"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import LoadError from "@/components/LoadError";
import PageHeader from "@/components/PageHeader";
import ProfileView from "@/components/ProfileView";
import BottomNav from "@/components/BottomNav";
import { useAuth } from "@/lib/auth";
import { fetchClipsByCreator, fetchProfile } from "@/lib/data";
import { creators, type Clip, type Creator } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";

// Another creator's public profile: a real account when Supabase is connected, else a sample one.
export default function CreatorView() {
  const { username } = useParams<{ username: string }>();
  const name = decodeURIComponent(username ?? "");
  const { session } = useAuth();
  const sample = hasSupabase ? undefined : creators.find((c) => c.username === name);
  const [user, setUser] = useState<Creator | null | undefined>(sample ?? (hasSupabase ? undefined : null));
  const [clips, setClips] = useState<Clip[] | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (sample || !hasSupabase) return;
    fetchProfile({ username: name }).then(async (p) => {
      setUser(p);
      if (p) setClips(await fetchClipsByCreator(p.id));
      setFailed(false);
    }).catch(() => setFailed(true));
  }, [name, sample, attempt]);

  return (
    <>
      <PageHeader title={user ? user.displayName : "Profile"} back />
      {failed && (!user || !clips) ? (
        <LoadError what="this profile" onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />
      ) : user === undefined || (user && !sample && clips === undefined) ? (
        <div className="grid flex-1 place-items-center"><span className="size-8 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>
      ) : user ? (
        <ProfileView user={user} isMe={!!session && session.user.id === user.id} realClips={sample ? undefined : clips} />
      ) : (
        <main className="flex-1 px-8 py-16 text-center">
          <p className="font-semibold">This account doesn&apos;t exist</p>
          <Link href="/discover" className="mt-3 inline-block text-sm font-semibold text-coral-ink">Search for people</Link>
        </main>
      )}
      <BottomNav />
    </>
  );
}
