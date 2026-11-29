"use client";

import PageHeader from "@/components/PageHeader";
import ProfileView from "@/components/ProfileView";
import ThemeToggle from "@/components/ThemeToggle";
import BottomNav from "@/components/BottomNav";
import { me } from "@/lib/mock";

// Your own profile, with creator studio and moderation shortcuts.
export default function MyProfilePage() {
  return (
    <>
      <PageHeader title={me.displayName} right={<ThemeToggle />} />
      <ProfileView user={me} isMe />
      <BottomNav />
    </>
  );
}
