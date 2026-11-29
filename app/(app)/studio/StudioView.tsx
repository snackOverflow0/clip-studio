"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import { BarChart, Donut, LineChart } from "@/components/charts";
import { clips, me } from "@/lib/mock";
import { compact } from "@/lib/format";

type Range = 7 | 28;

// Seeded pseudo-random so the sample charts look the same on every load.
function seeded(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

// Creator Studio: analytics built from views, likes, comments, shares and saves.
// Uses sample numbers until the database is connected (then: creator_daily_views,
// creator_clip_stats and creator_views_by_hour from supabase/migrations/0007).
export default function StudioView() {
  const [range, setRange] = useState<Range>(7);
  const mine = clips.filter((c) => c.creatorId === me.id);
  // Until real data exists, show a fuller sample when the account has only a clip or two.
  const sample = mine.length >= 3 ? mine : [...mine, ...clips.filter((c) => c.creatorId !== me.id)].slice(0, 5);

  const daily = useMemo(() => {
    const days = Array.from({ length: range }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (range - 1 - i));
      return d;
    });
    const views = days.map((_, i) => Math.round(400 + seeded(i + range) * 900 + i * 35));
    const completions = views.map((v, i) => Math.round(v * (0.42 + seeded(i * 7) * 0.2)));
    return { labels: days.map((d) => `${d.getMonth() + 1}/${d.getDate()}`), views, completions };
  }, [range]);

  const totalViews = daily.views.reduce((a, b) => a + b, 0);
  const totalComplete = daily.completions.reduce((a, b) => a + b, 0);
  const wtr = Math.round((totalComplete / totalViews) * 100);
  const perClip = sample.map((c, i) => ({ clip: c, wtr: Math.round(38 + seeded(i + 3) * 45) }));
  const hours = Array.from({ length: 24 }, (_, h) => Math.round(20 + 120 * Math.exp(-((h - 20) ** 2) / 18) + 60 * Math.exp(-((h - 12) ** 2) / 8) + seeded(h) * 20));
  const peak = hours.indexOf(Math.max(...hours));
  const eng = sample.reduce((a, c) => ({ likes: a.likes + c.likes, comments: a.comments + c.comments, shares: a.shares + c.shares, saves: a.saves + c.saves }), { likes: 0, comments: 0, shares: 0, saves: 0 });
  const engagementRate = (((eng.likes + eng.comments + eng.shares + eng.saves) / Math.max(1, sample.reduce((n, c) => n + c.views, 0))) * 100).toFixed(1);
  const fmtHour = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;

  return (
    <>
      <PageHeader title="Creator Studio" back />
      <main className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 pb-6 pt-4 lg:px-8 lg:pt-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted">Last {range} days</p>
          <div className="flex rounded-full bg-surface p-1 text-xs font-semibold">
            {([7, 28] as const).map((r) => (
              <button key={r} onClick={() => setRange(r)} className={`rounded-full px-3 py-1 ${range === r ? "bg-bg shadow-sm" : "text-muted"}`}>{r}d</button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
          {[
            ["Views", compact(totalViews)],
            ["Watch-through", `${wtr}%`],
            ["Engagement rate", `${engagementRate}%`],
            ["New followers", compact(Math.round(totalViews * 0.012))],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-surface p-3">
              <p className="text-xs text-muted">{label}</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{value}</p>
            </div>
          ))}
        </div>

        <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
        <Card title="Views over time" note={<><Dot c="#ff5b64" /> Views <Dot c="#8b5cf6" /> Watched to the end</>}>
          <LineChart data={[daily.views, daily.completions]} labels={daily.labels} />
        </Card>

        <Card title="Watch-through rate by clip" note="Share of views watched to the end">
          <BarChart data={perClip.map((p) => p.wtr)} labels={perClip.map((_, i) => `#${i + 1}`)} suffix="%" />
          <ul className="mt-2 space-y-1 text-xs text-muted">
            {perClip.map((p, i) => (
              <li key={p.clip.id} className="truncate"><span className="font-semibold text-fg">#{i + 1}</span> {p.clip.caption}</li>
            ))}
          </ul>
        </Card>

        <Card title="Engagement breakdown">
          <Donut parts={[
            { label: "Likes", value: eng.likes, color: "#ff5b64" },
            { label: "Saves", value: eng.saves, color: "#ff8b91" },
            { label: "Shares", value: eng.shares, color: "#8b5cf6" },
            { label: "Comments", value: eng.comments, color: "#38bdf8" },
          ]} />
        </Card>

        <Card title="When your audience watches" note={`Busiest around ${fmtHour(peak)} (Philippine time)`}>
          <BarChart data={hours} labels={hours.map((_, h) => fmtHour(h))} highlight={peak} height={130} />
        </Card>

        <Card title="Top clips">
          <ul className="divide-y divide-line">
            {[...sample].sort((a, b) => b.views - a.views).map((c) => (
              <li key={c.id}>
                <Link href={`/clip/${c.id}`} className="flex items-center gap-3 py-2.5">
                  <span className="h-14 w-10 shrink-0 rounded-md" style={{ background: `linear-gradient(160deg, hsl(${c.hue} 60% 45%), hsl(${(c.hue + 50) % 360} 55% 18%))` }} />
                  <p className="min-w-0 flex-1 truncate text-sm">{c.caption}</p>
                  <div className="text-right text-xs"><p className="font-semibold">{compact(c.views)}</p><p className="text-muted">views</p></div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        </div>
        <p className="text-center text-[11px] text-muted">Sample data shown until the database is connected.</p>
      </main>
      <BottomNav />
    </>
  );
}

function Card({ title, note, children }: { title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {note && <p className="mb-2 mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">{note}</p>}
      <div className="text-fg">{children}</div>
    </section>
  );
}

function Dot({ c }: { c: string }) {
  return <span className="inline-block size-2 rounded-full" style={{ background: c }} />;
}
