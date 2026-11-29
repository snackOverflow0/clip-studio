import { Suspense } from "react";
import Loading from "@/components/Loading";
import CreatorView from "./CreatorView";

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <CreatorView />
    </Suspense>
  );
}
