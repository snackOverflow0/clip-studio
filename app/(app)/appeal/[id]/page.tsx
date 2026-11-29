import { Suspense } from "react";
import Loading from "@/components/Loading";
import AppealView from "./AppealView";

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AppealView />
    </Suspense>
  );
}
