import { Suspense } from "react";
import Loading from "@/components/Loading";
import LiveWatch from "./LiveWatch";

// Watching a LIVE. The view reads the stream id from the URL, so it renders inside Suspense.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <LiveWatch />
    </Suspense>
  );
}
