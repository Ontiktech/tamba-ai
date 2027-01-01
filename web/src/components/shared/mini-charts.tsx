"use client";

import { useState } from "react";
import { usePrefs } from "@/lib/api/hooks";
import { formatDateOnly, formatDay, formatTime } from "@/lib/time";

/** One series over time, with its target line. The numbers are also given as text. */
export function TrendLine({ points, target, unit, label }: { points: { at: string; value: number }[]; target: number | null; unit: string; label: string }) {
  const prefs = usePrefs();
  const [i, setI] = useState<number | null>(null);
  if (points.length < 2) return null;
  const W = 320, H = 84, L = 6, R = 10, T = 10, B = 8;
  const all = [...points.map((p) => p.value), ...(target !== null ? [target] : [])];
  const lo = Math.min(...all), hi = Math.max(...all);
  const x = (n: number) => L + (n / (points.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const k = i ?? points.length - 1;
  const p = points[k];
  const money = (v: number) => `${unit}${v}`;
  return (
    <figure>
      <figcaption className="tnum flex justify-between text-sm text-muted-foreground"><span>{i === null ? "Latest" : `${formatDay(p.at, prefs.time_zone)}, ${formatTime(p.at, prefs)}`}: <span className="font-semibold text-foreground">{money(p.value)}</span></span>{target !== null && <span>Target {money(target)}</span>}</figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0} className="mt-1 w-full touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`${label}: from ${money(points[0].value)} to ${money(points.at(-1)!.value)} over ${points.length} checks${target !== null ? `, target ${money(target)}` : ""}. Use the arrow keys to read each check.`}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.max(0, Math.min(points.length - 1, Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - R) / (points.length - 1)))))); }}
        onPointerLeave={() => setI(null)} onBlur={() => setI(null)}
        onKeyDown={(e) => { const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (d) { e.preventDefault(); setI(Math.max(0, Math.min(points.length - 1, k + d))); } }}
      >
        {target !== null && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--muted-foreground)" strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        {i !== null && <line x1={x(k)} x2={x(k)} y1={T} y2={H - B} stroke="var(--border)" vectorEffect="non-scaling-stroke" />}
        <path d={points.map((q, n) => `${n ? "L" : "M"}${x(n).toFixed(1)} ${y(q.value).toFixed(1)}`).join("")} fill="none" stroke="var(--ev-sage)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <circle cx={x(k)} cy={y(p.value)} r="4.5" fill="var(--ev-sage)" stroke="var(--card)" strokeWidth="2" />
      </svg>
      <span className="sr-only" aria-live="polite">{i !== null && `${formatDay(p.at, prefs.time_zone)}: ${money(p.value)}`}</span>
    </figure>
  );
}

/** Seven daily totals. Every value is written out, so no hover is needed to read it. */
export function DayBars({ days, unit }: { days: { date: string; credits: number }[]; unit: string }) {
  const max = Math.max(1, ...days.map((d) => d.credits));
  return (
    <ol className="flex h-44 items-end gap-2 sm:gap-4">
      {days.map((d, i) => (
        <li key={d.date} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 text-sm" title={`${formatDateOnly(d.date, "long")}: ${d.credits} ${unit}`}>
          <span className="tnum font-medium">{d.credits}</span>
          <span className="w-full max-w-10 rounded-t-[4px] bg-(--ev-sage) transition-opacity group-hover:opacity-80" style={{ height: `${Math.max(1.5, (d.credits / max) * 72)}%` }} aria-hidden />
          <span className="text-muted-foreground">{i === days.length - 1 ? "Today" : formatDateOnly(d.date).slice(0, 3)}</span>
        </li>
      ))}
    </ol>
  );
}
