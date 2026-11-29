import BottomNav from "@/components/BottomNav";
import { LogoMark } from "@/components/icons";

export default function Home() {
  return (
    <>
      <main className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <LogoMark size={64} />
          <h1 className="mt-4 text-2xl font-bold">Clip Studio</h1>
          <p className="mt-1 text-muted">The feed is on its way.</p>
        </div>
      </main>
      <BottomNav />
    </>
  );
}
