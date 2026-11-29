import AppFrame from "@/components/AppFrame";

// Every app screen renders inside the phone-width frame.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppFrame>{children}</AppFrame>;
}
