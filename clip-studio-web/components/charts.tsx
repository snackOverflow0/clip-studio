// Lightweight SVG charts (no chart library). Colors come from the Clip Studio palette.

import { compact } from "@/lib/format";

export function LineChart({ data, labels, height = 160 }: { data: number[][]; labels: string[]; height?: number }) {
  const W = 320;
  const H = height;
  const pad = { l: 34, r: 8, t: 10, b: 22 };
  const max = Math.max(1, ...data.flat());
  const x = (i: number) => pad.l + (i / Math.max(1, labels.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const colors = ["#ff5b64", "#8b5cf6"];
  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Line chart">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity="0.08" />
          <text x={pad.l - 6} y={y(t) + 3} fontSize="9" textAnchor="end" fill="currentColor" opacity="0.5">{compact(t)}</text>
        </g>
      ))}
      {data.map((series, s) => {
        const d = series.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
        return (
          <g key={s}>
            {s === 0 && <path d={`${d} L${x(series.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={colors[s]} opacity="0.12" />}
            <path d={d} fill="none" stroke={colors[s]} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        );
      })}
      {labels.map((l, i) => (i % Math.ceil(labels.length / 6) === 0 || i === labels.length - 1) && (
        <text key={i} x={x(i)} y={H - 6} fontSize="9" textAnchor="middle" fill="currentColor" opacity="0.5">{l}</text>
      ))}
    </svg>
  );
}

export function BarChart({ data, labels, highlight, suffix = "", height = 150 }: { data: number[]; labels: string[]; highlight?: number; suffix?: string; height?: number }) {
  const W = 320;
  const H = height;
  const pad = { l: 6, r: 6, t: 14, b: 22 };
  const max = Math.max(1, ...data);
  const bw = (W - pad.l - pad.r) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Bar chart">
      {data.map((v, i) => {
        const h = (v / max) * (H - pad.t - pad.b);
        const on = highlight === undefined || highlight === i;
        const barW = Math.min(bw * 0.7, 34);
        return (
          <g key={i}>
            <rect x={pad.l + i * bw + (bw - barW) / 2} y={H - pad.b - h} width={barW} height={Math.max(h, 1.5)} rx="3" fill={on ? "#ff5b64" : "#ff8b91"} opacity={on ? 1 : 0.45} />
            {data.length <= 8 && <text x={pad.l + i * bw + bw / 2} y={H - pad.b - h - 4} fontSize="9" textAnchor="middle" fill="currentColor" opacity="0.7">{compact(v)}{suffix}</text>}
            {(data.length <= 8 || i % 4 === 0) && <text x={pad.l + i * bw + bw / 2} y={H - 7} fontSize="9" textAnchor="middle" fill="currentColor" opacity="0.5">{labels[i]}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = Math.max(1, parts.reduce((n, p) => n + p.value, 0));
  const R = 42;
  const C = 2 * Math.PI * R;
  // Each slice starts where the previous ones end.
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((n, p) => n + (p.value / total) * C, 0));
  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 110 110" className="size-32 shrink-0 -rotate-90" role="img" aria-label="Engagement breakdown">
        <circle cx="55" cy="55" r={R} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="14" />
        {parts.map((p, i) => {
          const len = (p.value / total) * C;
          return <circle key={p.label} cx="55" cy="55" r={R} fill="none" stroke={p.color} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-starts[i]} />;
        })}
      </svg>
      <ul className="flex-1 space-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: p.color }} />
            <span className="flex-1 text-muted">{p.label}</span>
            <span className="font-semibold tabular-nums">{compact(p.value)}</span>
            <span className="w-10 text-right text-xs text-muted tabular-nums">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
