import Feed from "@/components/Feed";

export const metadata = { title: "Following" };

// Clips from creators you follow.
export default function FollowingPage() {
  return <Feed kind="following" />;
}
