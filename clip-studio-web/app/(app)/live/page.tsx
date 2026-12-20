"use client";

import Link from "next/link";
import Avatar from "@/components/Avatar";
import BottomNav from "@/components/BottomNav";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import { EyeIcon, RadioIcon } from "@/components/icons";
import { ago } from "@/lib/data";
import { compact } from "@/lib/format";
import { fetchLiveNow } from "@/lib/live";
import { useLoad } from "@/lib/useLoad";
import { useEffect, useState } from "react";

// LIVE: who is broadcasting right now, plus Go LIVE. The list refreshes every 15 seconds.
export default function LiveList() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const streams = useLoad(`live-now:${tick}`, fetchLiveNow);
  // Keep showing the last list while the next refresh loads.
  const [shown, setShown] = useState<typeof streams>(undefined);
  if (streams !== undefined && streams !== shown) setShown(streams);
  const list = streams ?? shown;

  return (
    <>
      <PageHeader title="LIVE" right={<Link href="/live/studio" className="rounded-lg bg-coral-fill px-3 py-1.5 text-xs font-bold text-white hover:bg-coral-fill-hover">Go LIVE</Link>} />
      <main data-fullwidth className="no-scrollbar flex-1 overflow-y-auto px-4 pb-6 pt-2 lg:px-8">
        {list === undefined ? <Loading /> : list.length === 0 ? (
          <div className="grid place-items-center py-20 text-center">
            <RadioIcon width={44} height={44} className="text-muted" />
            <h1 className="mt-4 text-lg font-bold">Nobody is live right now</h1>
            <p className="mt-1 text-sm text-muted">Start your own and share the link with friends.</p>
            <Link href="/live/studio" className="mt-5 rounded-lg bg-coral-fill px-6 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Go LIVE</Link>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {list.map((s) => (
              <li key={s.id}>
                <Link href={`/live/${s.id}`} className="group relative block aspect-[3/4] overflow-hidden rounded-xl bg-surface-2 focus-visible:outline-2 focus-visible:outline-coral"
                  style={{ background: `linear-gradient(160deg, hsl(${s.host?.hue ?? 340} 60% 40%), hsl(${((s.host?.hue ?? 340) + 60) % 360} 55% 14%))` }}>
                  <span className="absolute left-2 top-2 rounded bg-coral-fill px-1.5 py-0.5 text-[11px] font-bold text-white">LIVE</span>
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 text-[11px] font-semibold text-white"><EyeIcon width={12} height={12} /> {compact(s.viewers)}</span>
                  <span className="absolute inset-0 grid place-items-center">{s.host && <Avatar user={s.host} size={72} ring />}</span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-8 text-white">
                    <span className="block truncate text-sm font-bold">{s.title || `${s.host?.username ?? "Someone"} is live`}</span>
                    <span className="block truncate text-xs text-white/75">@{s.host?.username} · {ago(s.startedAt) === "now" ? "just started" : `started ${ago(s.startedAt)} ago`}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <BottomNav />
    </>
  );
}
