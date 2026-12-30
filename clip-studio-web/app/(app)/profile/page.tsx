"use client";

import { useEffect, useState } from "react";
import LoadError from "@/components/LoadError";
import PageHeader from "@/components/PageHeader";
import ProfileView from "@/components/ProfileView";
import ThemeToggle from "@/components/ThemeToggle";
import BottomNav from "@/components/BottomNav";
import { LogoMark } from "@/components/icons";
import { useAuth } from "@/lib/auth";
import { fetchClipsByCreator, fetchProfile } from "@/lib/data";
import { me, type Clip, type Creator } from "@/lib/mock";
import { hasSupabase } from "@/lib/supabase";

// Your own profile. With Supabase connected it shows your real account; in demo mode, the sample one.
export default function MyProfilePage() {
  const { ready, session, openLogin } = useAuth();
  const [profile, setProfile] = useState<Creator | null>(null);
  const [clips, setClips] = useState<Clip[] | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!session) return;
    Promise.all([fetchProfile({ id: session.user.id }), fetchClipsByCreator(session.user.id)])
      .then(([p, c]) => { setProfile(p); setClips(c); setFailed(false); })
      .catch(() => setFailed(true));
  }, [session, attempt]);

  if (!hasSupabase) {
    return (
      <>
        <PageHeader title={me.displayName} right={<ThemeToggle />} />
        <ProfileView user={me} isMe />
        <BottomNav />
      </>
    );
  }

  if (ready && !session) {
    return (
      <>
        <PageHeader title="Profile" right={<ThemeToggle />} />
        <main className="grid flex-1 place-items-center px-8 text-center">
          <div>
            <LogoMark size={52} />
            <h1 className="mt-4 text-xl font-bold">Log in to Clip Studio</h1>
            <p className="mt-1 text-sm text-muted">Your profile, clips, saved and liked videos live here.</p>
            <button onClick={() => openLogin()} className="coral-gradient mt-5 rounded-lg px-8 py-2.5 text-sm font-bold text-white">Log in</button>
          </div>
        </main>
        <BottomNav />
      </>
    );
  }

  return (
    <>
      <PageHeader title={profile?.displayName ?? "Profile"} right={<ThemeToggle />} />
      {profile && clips ? <ProfileView user={profile} isMe realClips={clips} /> : failed ? (
        <LoadError what="your profile" onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />
      ) : (
        <div className="grid flex-1 place-items-center"><span className="size-8 animate-spin rounded-full border-2 border-coral border-t-transparent" /></div>
      )}
      <BottomNav />
    </>
  );
}
