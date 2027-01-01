"use client";

import { useState } from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { ClockIcon, MapPinIcon, RepeatIcon, WarningIcon } from "@phosphor-icons/react";
import type { EventInput } from "@/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccount, useCreateEvent, useEvents, usePrefs } from "@/lib/api/hooks";
import { parseEventPhrase } from "@/lib/parse/event-phrase";
import { capitalise, formatMinutes, formatRange, localToUtc, relativeDateOnly, shiftDay } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { isBusy } from "./event-utils";
import { addMinutes } from "./event-form";
import { describeRule } from "./repeat";

export interface Slot { start: string; end: string; all_day: boolean; /** Picked by hand, so typed words never move it. */ fixed: boolean; x: number; y: number }

/**
 * The short form: a name and Enter. Reading the words happens in the browser,
 * so it is instant and costs nothing.
 */
export function QuickAdd({ slot, close, onDraft }: { slot: Slot; close: () => void; onDraft: (d: { start: string; end: string; all_day: boolean; title: string }) => void }) {
  const prefs = usePrefs();
  const tz = prefs.time_zone;
  const { data: account } = useAccount();
  const create = useCreateEvent();
  const openForm = useUi((s) => s.openForm);
  const [text, setText] = useState("");

  const read = (raw: string) => {
    const p = raw.trim() ? parseEventPhrase(raw, tz) : null;
    const useWords = !slot.fixed && p?.start;
    let { start, end, all_day } = slot;
    if (useWords) {
      all_day = p.all_day && !p.has_time;
      start = p.start!;
      end = p.end ?? (all_day ? shiftDay(start, 1) : addMinutes(start, 60));
    }
    return { p, start, end, all_day, title: slot.fixed ? raw.trim() : p?.title || raw.trim() };
  };
  const now = read(text);
  const from = now.all_day ? null : localToUtc(now.start, tz);
  const to = now.all_day ? null : localToUtc(now.end, tz);
  const { data } = useEvents(from ? new Date(from) : null, to ? new Date(to) : null);
  const overlap = from && to ? data?.find((e) => isBusy(e) && Date.parse(e.start_at!) < Date.parse(to) && Date.parse(e.end_at!) > Date.parse(from)) : undefined;

  const input = (): EventInput => ({
    title: now.title || "Untitled", all_day: now.all_day, start: now.start, end: now.end, time_zone: tz, calendar_id: account!.default_calendar_id,
    location: now.p?.location ?? null, rrule: now.p?.rrule ?? null, reminders: now.all_day ? [] : [{ channel: "push", minutes_before: now.p?.reminders[0] ?? 10 }],
  });
  return (
    <PopoverPrimitive.Root open onOpenChange={(o) => !o && close()}>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner anchor={{ getBoundingClientRect: () => new DOMRect(slot.x, slot.y, 1, 1) }} side="right" align="start" sideOffset={12} collisionPadding={12} className="z-50">
          <PopoverPrimitive.Popup aria-label="New event" className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl bg-popover p-4 text-popover-foreground shadow-float ring-1 ring-foreground/10 outline-none">
            <form onSubmit={(e) => { e.preventDefault(); create.mutate(input(), { onSuccess: close }); }}>
              <Input name="title" autoComplete="off" autoFocus aria-label="New event" placeholder={slot.fixed ? "What’s happening?" : "Lunch with Theo, Friday at 1…"} className="h-11 text-base md:text-base" value={text} onChange={(e) => { setText(e.target.value); const n = read(e.target.value); onDraft(n); }} />
              <dl className="mt-3 space-y-1.5 px-1 text-sm" aria-live="polite">
                <div className="flex gap-2"><dt><ClockIcon className="mt-0.5 size-4 text-muted-foreground" aria-label="When" /></dt><dd className="tnum">{capitalise(relativeDateOnly(now.start.slice(0, 10), tz))}, {now.all_day ? "all day" : `${formatRange(from!, to!, prefs)}`}{!now.all_day && <span className="text-muted-foreground"> ({formatMinutes(Math.round((Date.parse(to!) - Date.parse(from!)) / 60_000))})</span>}</dd></div>
                {now.p?.location && <div className="flex gap-2"><dt><MapPinIcon className="mt-0.5 size-4 text-muted-foreground" aria-label="Where" /></dt><dd>{now.p.location}</dd></div>}
                {now.p?.rrule && <div className="flex gap-2"><dt><RepeatIcon className="mt-0.5 size-4 text-muted-foreground" aria-label="Repeats" /></dt><dd>{describeRule(now.p.rrule)}</dd></div>}
                {overlap && <div className="flex gap-2 text-needs-ink"><dt><WarningIcon weight="fill" className="mt-0.5 size-4 text-needs" aria-label="Note" /></dt><dd>Overlaps with {overlap.title}</dd></div>}
              </dl>
              <div className="mt-4 flex items-center justify-between">
                <Button type="button" variant="ghost" size="sm" className="-ml-1.5" onClick={() => { const i = input(); openForm({ mode: "new", draft: { ...i, title: now.title, end: i.all_day ? `${shiftDay(i.end, -1)}T10:00` : i.end, start: i.all_day ? `${i.start}T09:00` : i.start } }); close(); }}>More options</Button>
                <Button type="submit" size="sm" disabled={create.isPending || !account}>Add event</Button>
              </div>
            </form>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
