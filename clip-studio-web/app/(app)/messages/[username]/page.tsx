import { Suspense } from "react";
import Loading from "@/components/Loading";
import ChatView from "./ChatView";

// The view reads the URL on the client, so it renders inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ChatView />
    </Suspense>
  );
}
