import { Suspense } from "react";
import Loading from "@/components/Loading";
import DuelView from "./DuelView";

export const metadata = { title: "Laser Tag" };

// Laser Tag duels. The view reads ?join= and ?demo from the URL, so it renders inside Suspense.
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <DuelView />
    </Suspense>
  );
}
