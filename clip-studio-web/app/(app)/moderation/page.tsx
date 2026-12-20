import { notFound } from "next/navigation";
import ModerationView from "./ModerationView";
import { staffToolsEnabled } from "@/lib/staff";

// Staff only: hidden from the user app until the staff console is built (see lib/staff.ts).
export default function Page() {
  if (!staffToolsEnabled) notFound();
  return <ModerationView />;
}
