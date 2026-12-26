import StaffOnly from "@/components/StaffOnly";
import AdminView from "./AdminView";

export default function Page() {
  return <StaffOnly title="Admin" roles={["admin"]}><AdminView /></StaffOnly>;
}
