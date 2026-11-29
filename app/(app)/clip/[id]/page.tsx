import { Suspense } from "react";
import Loading from "@/components/Loading";
import ClipView from "./ClipView";

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ClipView />
    </Suspense>
  );
}
