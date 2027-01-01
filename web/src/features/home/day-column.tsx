"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { CaretRightIcon, WarningIcon } from "@phosphor-icons/react";
import type { CalendarEvent } from "@/contracts";
import { RowsSkeleton } from "@/components/shared/states";
import { ThingIcon } from "@/components/shared/thing-icon";
import { clashes, colorOf, isBusy } from "@/features/calendar/event-utils";
import { useNow } from "@/features/shell/providers";
import { useAccount, useCalendars, useEvents, usePrefs } from "@/lib/api/hooks";
import { dayKey, dayStart, formatDayLong, formatMinutes, formatRange, formatTime, localToUtc, shiftDay, todayKey } from "@/lib/time";
import { freeGaps } from "@/lib/time/free-slots";
import { tone } from "@/lib/tone";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const HOUR = 52;

/** Side-by-side lanes for events that overlap. */
function lanes(events: CalendarEvent[]) {
  const out: { e: CalendarEvent; lane: number; of: number }[] = [];
  let group: typeof out = [];
  let until = 0;
  const close = () => { const of = Math.max(0, ...group.map((g) => g.lane + 1)); group.forEach((g) => (g.of = of)); out.push(...group); group = []; };
  for (const e of events) {
    const a = Date.parse(e.start_at!), b = Date.parse(e.end_at!);
    if (a >= until) close();
    const used = new Set(group.filter((g) => Date.parse(g.e.end_at!) > a).map((g) => g.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    group.push({ e, lane, of: 1 });
    until = Math.max(until, b);
  }
  close();
  return out;
}

/** Today at a glance: what is on, where it overlaps, and what is still free. */
export function DayColumn({ className }: { className?: string }) {
  const prefs = usePrefs();
  const tz = prefs.time_zone;
  const now = useNow();
  const today = todayKey(tz, now);
  const start = useMemo(() => dayStart(today, tz), [today, tz]);
  const end = useMemo(() => dayStart(shiftDay(today, 1), tz), [today, tz]);
  const { data } = useEvents(start, end);
  const { data: calendars } = useCalendars();
  const { data: account } = useAccount();
  const openEvent = useUi((s) => s.openEvent);
  const scroller = useRef<HTMLDivElement>(null);
  const loaded = !!data;

  const shown = (data ?? []).filter((e) => e.status !== "cancelled" && calendars?.find((c) => c.id === e.calendar_id)?.visible !== false);
  const allDay = shown.filter((e) => e.all_day);
  const timed = shown.filter((e) => !e.all_day).sort((a, b) => a.start_at!.localeCompare(b.start_at!));
  const clash = clashes(timed);
  const hours = account?.working_hours ?? { start: "09:00", end: "18:00" };
  const window = { start: Math.max(Date.parse(localToUtc(`${today}T${hours.start}`, tz)), now), end: Date.parse(localToUtc(`${today}T${hours.end}`, tz)) };
  const gaps = window.end > window.start ? freeGaps(timed.filter(isBusy).map((e) => ({ start: Date.parse(e.start_at!), end: Date.parse(e.end_at!) })), window, 45) : [];
  const free = gaps.reduce((n, g) => n + g.end - g.start, 0) / 60_000;
  const y = (ms: number) => ((ms - start.getTime()) / 3_600_000) * HOUR;

  useEffect(() => {
    if (!loaded || !scroller.current) return;
    const h = (Date.now() - start.getTime()) / 3_600_000;
    scroller.current.scrollTop = Math.max(0, Math.min(h - 2, 16)) * HOUR;
  }, [loaded, start]);

  return (
    <section aria-label="Today" className={cn("flex min-h-0 flex-col", className)}>
      <header className="flex items-baseline justify-between px-5 pt-6 pb-3">
        <div>
          <h2 className="text-xl">{formatDayLong(now, tz)}</h2>
          <p className="tnum text-sm text-muted-foreground">{!data ? "\u00a0" : free >= 45 ? `${formatMinutes(Math.round(free / 15) * 15)} free before ${hours.end.replace(/^0/, "")}` : timed.length ? "No long gaps left today" : "Nothing planned"}</p>
        </div>
        <Link href="/calendar" className="flex items-center gap-0.5 text-sm font-semibold text-primary underline-offset-4 hover:underline">Calendar<CaretRightIcon weight="bold" className="size-3.5" aria-hidden /></Link>
      </header>
      {allDay.length > 0 && <ul className="space-y-1 px-5 pb-3">{allDay.map((e) => <li key={e.id}><button type="button" onClick={() => openEvent(e.id)} style={tone(colorOf(e, calendars))} className="tone-wash tone-ink w-full truncate rounded-lg px-2.5 py-1 text-left text-sm font-semibold">{e.title}</button></li>)}</ul>}
      {!data ? <RowsSkeleton rows={5} className="p-5" /> : (
        <div ref={scroller} tabIndex={0} role="region" aria-label="Timeline for today" className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <div className="relative mr-4 ml-5" style={{ height: 24 * HOUR }}>
            {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
              <div key={h} className="absolute inset-x-0 flex items-center gap-2" style={{ top: h * HOUR - 8 }} aria-hidden>
                <span className="tnum w-11 text-xs text-muted-foreground">{formatTime(start.getTime() + h * 3_600_000, prefs)}</span><span className="h-px flex-1 bg-border" />
              </div>
            ))}
            {gaps.map((g) => (
              <div key={g.start} className="pointer-events-none absolute right-0 left-13 flex items-center justify-center rounded-xl border border-dashed border-sage/70 text-xs font-medium text-sage-ink" style={{ top: y(g.start) + 2, height: y(g.end) - y(g.start) - 4 }}>
                <span className="rounded-full bg-background px-2">{formatMinutes(Math.round((g.end - g.start) / 60_000))} free</span>
              </div>
            ))}
            <ul className="absolute inset-y-0 right-0 left-13">
              {lanes(timed).map(({ e, lane, of }) => {
                const a = Date.parse(e.start_at!), b = Date.parse(e.end_at!);
                const height = Math.max(y(b) - y(a) - 3, 24);
                const over = clash.get(e.id);
                return (
                  <li key={e.id} className="absolute" style={{ top: y(a) + 1, height, left: `${(lane / of) * 100}%`, width: `calc(${100 / of}% - 3px)` }}>
                    <button type="button" onClick={() => openEvent(e.id)} style={tone(colorOf(e, calendars))} aria-label={`${e.title}, ${formatRange(e.start_at!, e.end_at!, prefs)}${over ? `, overlaps with ${over.map((o) => o.title).join(" and ")}` : ""}`}
                      className={cn("tone-wash tone-ink flex size-full overflow-hidden rounded-xl px-2.5 text-left text-[13px] leading-tight transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--tone)]", height > 38 ? "flex-col pt-1.5" : "items-center gap-2")}>
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold">{over ? <WarningIcon weight="fill" className="size-3.5 shrink-0 text-needs" aria-hidden /> : <ThingIcon name={e.icon} className="size-3.5 shrink-0" />}<span className="truncate">{e.title}</span></span>
                      {" "}{(height > 38 || of === 1) && <span className="tnum truncate">{height > 38 ? formatRange(e.start_at!, e.end_at!, prefs) : formatTime(e.start_at!, prefs)}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {dayKey(now, tz) === today && <div className="pointer-events-none absolute right-0 left-11 flex items-center" style={{ top: y(now) - 4 }} aria-hidden><span className="size-2 rounded-full bg-primary" /><span className="h-0.5 flex-1 bg-primary" /></div>}
          </div>
        </div>
      )}
    </section>
  );
}
