"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import BottomNav from "@/components/BottomNav";
import { BarChart, Donut, LineChart } from "@/components/charts";
import Loading from "@/components/Loading";
import LoadError from "@/components/LoadError";
import { clips, me, type Clip } from "@/lib/mock";
import { useAuth } from "@/lib/auth";
import { fetchClipsByCreator, fetchStudio } from "@/lib/data";
import { hasSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { compact } from "@/lib/format";

type Range = 7 | 28;

// Seeded pseudo-random so the demo charts look the same on every load.
function seeded(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

interface StudioData {
  daily: { date: Date; views: number; completions: number }[]; // last 28 days, oldest first
  perClip: { clip: Clip | undefined; id: string; caption: string; views: number; wtr: number; avgWatch: number; likes: number; comments: number; shares: number; saves: number }[];
  hours: number[];                                             // 24 values
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const lastDays = (n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (n - 1 - i)); return d; });

// Your real numbers: views and completions per day, per-clip stats and views by hour come
// from creator_daily_views, creator_clip_stats and creator_views_by_hour (migration 0007).
async function loadReal(userId: string): Promise<StudioData> {
  const [stats, myClips] = await Promise.all([fetchStudio(), fetchClipsByCreator(userId).catch(() => [])]);
  const byDay = new Map((stats?.daily ?? []).map((d) => [d.day, d]));
  const byClip = new Map(myClips.map((c) => [c.id, c]));
  const hours = Array.from({ length: 24 }, (_, h) => stats?.hourly.find((x) => x.hour === h)?.views ?? 0);
  return {
    daily: lastDays(28).map((date) => ({ date, views: byDay.get(dayKey(date))?.views ?? 0, completions: byDay.get(dayKey(date))?.completions ?? 0 })),
    perClip: (stats?.clips ?? []).map((c) => ({ clip: byClip.get(c.clipId), id: c.clipId, caption: c.caption, views: c.views, wtr: Math.round(c.watchThrough), avgWatch: c.avgWatch, likes: c.likes, comments: c.comments, shares: c.shares, saves: c.saves })),
    hours,
  };
}

// Demo numbers, only when there's no database (local development).
function demoData(): StudioData {
  const mine = clips.filter((c) => c.creatorId === me.id);
  const pool = mine.length >= 3 ? mine : [...mine, ...clips.filter((c) => c.creatorId !== me.id)].slice(0, 5);
  return {
    daily: lastDays(28).map((date, i) => { const v = Math.round(400 + seeded(i) * 900 + i * 35); return { date, views: v, completions: Math.round(v * (0.42 + seeded(i * 7) * 0.2)) }; }),
    perClip: pool.map((c, i) => ({ clip: c, id: c.id, caption: c.caption, views: c.views, wtr: Math.round(38 + seeded(i + 3) * 45), avgWatch: c.durationSeconds * (0.5 + seeded(i + 3) * 0.4), likes: c.likes, comments: c.comments, shares: c.shares, saves: c.saves })),
    hours: Array.from({ length: 24 }, (_, h) => Math.round(20 + 120 * Math.exp(-((h - 20) ** 2) / 18) + 60 * Math.exp(-((h - 12) ** 2) / 8) + seeded(h) * 20)),
  };
}

// Creator Studio: analytics built from views, likes, comments, shares and saves.
export default function StudioView() {
  const [range, setRange] = useState<Range>(7);
  const { session, ready, openLogin } = useAuth();
  const uid = session?.user.id ?? null;
  const [attempt, setAttempt] = useState(0);
  const data = useLoad<StudioData | "failed" | null>(`studio:${uid ?? "none"}:${attempt}`, () =>
    hasSupabase ? (uid ? loadReal(uid).catch(() => "failed" as const) : Promise.resolve(null)) : Promise.resolve(demoData()));

  if (hasSupabase && ready && !session) {
    return (
      <>
        <PageHeader title="Creator Studio" back />
        <main className="grid flex-1 place-items-center px-8 text-center">
          <div>
            <h1 className="text-lg font-bold">Log in to see your analytics</h1>
            <p className="mt-1 text-sm text-muted">Views, watch-through, engagement and your top clips.</p>
            <button onClick={() => openLogin()} className="mt-5 rounded-lg bg-coral-fill px-8 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Log in</button>
          </div>
        </main>
        <BottomNav />
      </>
    );
  }
  if (data === "failed") return (<><PageHeader title="Creator Studio" back /><LoadError what="your analytics" onRetry={() => setAttempt((n) => n + 1)} /><BottomNav /></>);
  if (!data) return (<><PageHeader title="Creator Studio" back /><Loading /><BottomNav /></>);

  const days = data.daily.slice(-range);
  const daily = { labels: days.map((d) => `${d.date.getMonth() + 1}/${d.date.getDate()}`), views: days.map((d) => d.views), completions: days.map((d) => d.completions) };
  const totalViews = daily.views.reduce((a, b) => a + b, 0);
  const totalComplete = daily.completions.reduce((a, b) => a + b, 0);
  const wtr = totalViews ? Math.round((totalComplete / totalViews) * 100) : 0;
  const perClip = data.perClip.slice(0, 6);
  const hours = data.hours;
  const peak = hours.some((h) => h > 0) ? hours.indexOf(Math.max(...hours)) : -1;
  const eng = data.perClip.reduce((a, c) => ({ likes: a.likes + c.likes, comments: a.comments + c.comments, shares: a.shares + c.shares, saves: a.saves + c.saves }), { likes: 0, comments: 0, shares: 0, saves: 0 });
  const allViews = data.perClip.reduce((n, c) => n + c.views, 0);
  const engagementRate = allViews ? (((eng.likes + eng.comments + eng.shares + eng.saves) / allViews) * 100).toFixed(1) : "0";
  const fmtHour = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
  const top = [...data.perClip].sort((a, b) => b.views - a.views).slice(0, 8);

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
            ["Likes", compact(eng.likes)],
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
          {perClip.length === 0 && <p className="text-xs text-muted">Post a clip to see how much of it people watch.</p>}
          <ul className="mt-2 space-y-1 text-xs text-muted">
            {perClip.map((p, i) => (
              <li key={p.id} className="flex gap-2">
                <span className="min-w-0 flex-1 truncate"><span className="font-semibold text-fg">#{i + 1}</span> {p.caption}</span>
                <span className="shrink-0 tabular-nums">{p.avgWatch.toFixed(1)}s average</span>
              </li>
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

        <Card title="When your audience watches" note={peak >= 0 ? `Busiest around ${fmtHour(peak)} (Philippine time)` : "No views yet"}>
          <BarChart data={hours} labels={hours.map((_, h) => fmtHour(h))} highlight={peak >= 0 ? peak : undefined} height={130} />
        </Card>

        <Card title="Top clips">
          <ul className="divide-y divide-line">
            {top.length === 0 && <li className="py-3 text-sm text-muted">No clips yet.</li>}
            {top.map((p) => (
              <li key={p.id}>
                <Link href={`/clip/${p.id}`} className="flex items-center gap-3 py-2.5">
                  <span className="h-14 w-10 shrink-0 overflow-hidden rounded-md" style={{ background: p.clip ? `linear-gradient(160deg, hsl(${p.clip.hue} 60% 45%), hsl(${(p.clip.hue + 50) % 360} 55% 18%))` : undefined }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.clip?.posterUrl && <img src={p.clip.posterUrl} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-sm">{p.caption}</p>
                  <div className="text-right text-xs"><p className="font-semibold">{compact(p.views)}</p><p className="text-muted">views</p></div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        </div>
        {!hasSupabase && <p className="text-center text-[11px] text-muted">Demo numbers: connect the database to see your own.</p>}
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
