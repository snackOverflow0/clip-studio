import { Suspense } from "react";
import Loading from "@/components/Loading";
import StudioView from "./StudioView";

export const metadata = { title: "Creator Studio" };

// Analytics use today's date, so the view renders at request time inside Suspense.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <StudioView />
    </Suspense>
  );
}
