import StaffOnly from "@/components/StaffOnly";
import ModerationView from "./ModerationView";

export default function Page() {
  return <StaffOnly title="Moderation" roles={["moderator", "admin"]}><ModerationView /></StaffOnly>;
}
