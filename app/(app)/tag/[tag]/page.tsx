import { Suspense } from "react";
import Loading from "@/components/Loading";
import TagView from "./TagView";

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <TagView />
    </Suspense>
  );
}
