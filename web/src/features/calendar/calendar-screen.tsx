"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, addMonths, format } from "date-fns";
import { createParser, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { CaretLeftIcon, CaretRightIcon, DotsThreeIcon, PlusIcon, RepeatIcon, SparkleIcon, WarningIcon } from "@phosphor-icons/react";
import type { CalendarEvent, RepeatScope } from "@/contracts";
import { EventCalendar, type EventCalendarRenderEventProps } from "@/components/reui/event-calendar/event-calendar";
import { EventCalendarContent } from "@/components/reui/event-calendar/event-calendar-content";
import type { CalendarEvent as GridEvent, EventCalendarProposedUpdate } from "@/components/reui/event-calendar/event-calendar-types";
import { Kbd } from "@/components/shared/screen";
import { ErrorState } from "@/components/shared/states";
import { ThingIcon } from "@/components/shared/thing-icon";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isBusy as isTyping } from "@/features/shell/shortcuts";
import { useCalendars, useConnections, useEvents, usePatchEvent, usePrefs, useRepairConnection } from "@/lib/api/hooks";
import { dayKey, dayStart, formatDay, formatRange, formatTime, localToUtc, shiftDay, todayKey, utcToLocal, zoned } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { CalendarsMenu } from "./calendars-menu";
import { BinDialog, FollowDialog, RecapDialog, ShareDialog } from "./dialogs";
import { nextHalfHour } from "./event-form";
import { clashes, colorOf, endMs, startMs } from "./event-utils";
import { QuickAdd, type Slot } from "./quick-add";
import { ScopeDialog } from "./scope-dialog";

const VIEWS = ["day", "3", "week", "month", "agenda"] as const;
type View = (typeof VIEWS)[number];
const NAMES: Record<View, string> = { day: "Day", "3": "Three days", week: "Week", month: "Month", agenda: "Agenda" };
const KEYS: Record<string, View> = { d: "day", "3": "3", w: "week", m: "month", a: "agenda" };
/** ?new=1 */
const parseAsFlag = createParser({ parse: (v) => v === "1" || null, serialize: () => "1" });
const GHOST = "new-event";

interface Data { event: CalendarEvent | null; clash: string[]; state?: string }
interface Move { event: CalendarEvent; start: Date; end: Date; all_day: boolean }

export function CalendarScreen() {
  const prefs = usePrefs();
  const tz = prefs.time_zone;
  const [q, setQ] = useQueryStates({ view: parseAsStringLiteral(VIEWS), date: parseAsString, new: parseAsFlag, bin: parseAsFlag });
  // A phone opens on the list, everything else on the week
  const [fallback] = useState<View>(() => (window.innerWidth < 640 ? "agenda" : window.innerWidth < 900 ? "3" : "week"));
  const view = q.view ?? fallback;
  const today = todayKey(tz);
  const date = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : today;
  const anchor = useMemo(() => dayStart(date, tz), [date, tz]);

  const [range, setRange] = useState<{ start: Date; end: Date } | null>(null);
  const { data: events, error, refetch } = useEvents(range?.start ?? null, range?.end ?? null);
  const { data: calendars } = useCalendars();
  const patch = usePatchEvent();
  const openEvent = useUi((s) => s.openEvent);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [draft, setDraft] = useState<{ start: string; end: string; all_day: boolean; title: string } | null>(null);
  const [pending, setPending] = useState<Move | null>(null);
  const [lift, setLift] = useState<Move | null>(null);
  const [said, setSaid] = useState("");
  const [dialog, setDialog] = useState<"follow" | "recap" | "share" | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const area = useRef<HTMLDivElement>(null);

  const go = useCallback((n: number) => {
    const step = view === "month" ? format(addMonths(new Date(`${date}T12:00`), n), "yyyy-MM-dd") : shiftDay(date, n * (view === "day" ? 1 : view === "3" ? 3 : view === "week" ? 7 : 14));
    void setQ({ date: step });
  }, [view, date, setQ]);

  const startNew = useCallback(() => {
    const at = nextHalfHour(tz, view === "day" ? date : undefined);
    const box = area.current?.getBoundingClientRect();
    setSlot({ ...at, all_day: false, fixed: false, x: box ? box.left + box.width / 2 - 180 : 200, y: (box?.top ?? 100) + 40 });
    setDraft({ ...at, all_day: false, title: "" });
  }, [tz, view, date]);
  useEffect(() => {
    if (!q.new) return;
    startNew();
    void setQ({ new: null });
  }, [q.new, startNew, setQ]);

  /* ---------- Events for the grid ---------- */
  const shown = useMemo(() => (events ?? []).filter((e) => calendars?.find((c) => c.id === e.calendar_id)?.visible !== false), [events, calendars]);
  const clash = useMemo(() => clashes(shown), [shown]);
  const grid = useMemo<GridEvent<Data>[]>(() => {
    const out = shown.map((e): GridEvent<Data> => {
      const moving = lift?.event.id === e.id ? lift : pending?.event.id === e.id ? pending : null;
      return {
        id: e.id, title: e.title, start: moving?.start ?? new Date(startMs(e, tz)), end: moving?.end ?? new Date(endMs(e, tz)), allDay: moving?.all_day ?? e.all_day, color: `var(--ev-${colorOf(e, calendars)})`,
        readOnly: !calendars?.find((c) => c.id === e.calendar_id)?.writable || e.status === "cancelled",
        data: { event: e, clash: clash.get(e.id)?.map((x) => x.title) ?? [], state: moving ? "lifted" : e.status === "cancelled" ? "cancelled" : e.recommended || e.status === "tentative" ? "maybe" : undefined },
      };
    });
    if (slot && draft) out.push({ id: GHOST, title: draft.title || "New event", start: draft.all_day ? dayStart(draft.start.slice(0, 10), tz) : zonedDate(draft.start, tz), end: draft.all_day ? dayStart(draft.end.slice(0, 10), tz) : zonedDate(draft.end, tz), allDay: draft.all_day, readOnly: true, color: "var(--primary)", data: { event: null, clash: [], state: "lifted" } });
    return out;
  }, [shown, calendars, clash, tz, slot, draft, lift, pending]);

  /* ---------- Moving ---------- */
  const commit = useCallback((m: Move, scope: RepeatScope = "this") => {
    const e = m.event;
    const local = (d: Date) => (m.all_day ? dayKey(d, tz) : utcToLocal(d, tz));
    const optimistic: Partial<CalendarEvent> = m.all_day
      ? { all_day: true, start_at: null, end_at: null, start_date: local(m.start), end_date: local(m.end) }
      : { all_day: false, start_at: m.start.toISOString(), end_at: m.end.toISOString(), start_date: null, end_date: null };
    patch.mutate({
      id: e.id, optimistic, patch: { version: e.version, scope, all_day: m.all_day, start: local(m.start), end: local(m.end), time_zone: tz },
      say: `Moved ${e.title} to ${m.all_day ? formatDay(m.start, tz) : `${formatDay(m.start, tz)}, ${formatTime(m.start, prefs)}`}`,
    });
  }, [patch, tz, prefs]);
  const propose = useCallback((m: Move) => (m.event.series_id ? setPending(m) : commit(m)), [commit]);
  const onEventUpdate = (u: EventCalendarProposedUpdate<Data>) => {
    const e = u.event.data?.event;
    if (e) propose({ event: e, start: u.start, end: u.end, all_day: u.allDay });
    return false as const; // the data layer shows the change, and rolls it back if it fails
  };

  /* ---------- Keyboard: M picks an event up, arrows move it, Enter puts it down ---------- */
  const tell = useCallback((m: Move) => (m.all_day ? formatDay(m.start, tz) : `${formatDay(m.start, tz)}, ${formatRange(m.start.toISOString(), m.end.toISOString(), prefs)}`), [tz, prefs]);
  useEffect(() => {
    if (!lift) return;
    const focusAgain = (id: string) => setTimeout(() => document.querySelector<HTMLElement>(`[data-event-id="${CSS.escape(id)}"]`)?.focus(), 60);
    const onKey = (k: KeyboardEvent) => {
      const act = (next: Move) => { setLift(next); setSaid(tell(next)); };
      const shift = (d: Date, days: number, mins: number) => new Date(addDays(zoned(d, tz), days).getTime() + mins * 60_000);
      if (k.key === "Escape") { setLift(null); setSaid("Left where it was"); focusAgain(lift.event.id); }
      else if (k.key === "Enter" || k.key === " ") { const m = lift; setLift(null); setSaid(`Put down at ${tell(m)}`); propose(m); focusAgain(m.event.id); }
      else if (k.key === "ArrowLeft" || k.key === "ArrowRight") { const n = k.key === "ArrowLeft" ? -1 : 1; act({ ...lift, start: shift(lift.start, n, 0), end: shift(lift.end, n, 0) }); }
      else if (k.key === "ArrowUp" || k.key === "ArrowDown") {
        const n = k.key === "ArrowUp" ? -1 : 1;
        if (lift.all_day || view === "month") act({ ...lift, start: shift(lift.start, n * 7, 0), end: shift(lift.end, n * 7, 0) });
        else if (k.shiftKey) { const end = shift(lift.end, 0, n * 15); if (end > lift.start) act({ ...lift, end }); }
        else act({ ...lift, start: shift(lift.start, 0, n * 15), end: shift(lift.end, 0, n * 15) });
      } else if (k.key !== "Tab") return;
      k.preventDefault();
      k.stopPropagation();
    };
    const drop = () => setLift(null);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", drop, true);
    return () => { window.removeEventListener("keydown", onKey, true); window.removeEventListener("pointerdown", drop, true); };
  }, [lift, propose, tell, tz, view]);

  useEffect(() => {
    const onKey = (k: KeyboardEvent) => {
      if (isTyping(k) || k.ctrlKey || k.metaKey || k.altKey) return;
      const key = k.key.toLowerCase();
      const chip = (k.target as HTMLElement).closest?.<HTMLElement>("[data-event-id]");
      if (key === "m" && chip) {
        const g = grid.find((x) => x.id === chip.dataset.eventId);
        if (!g?.data?.event) return;
        if (g.readOnly) setSaid("This event can’t be moved");
        else { setLift({ event: g.data.event, start: g.start, end: g.end, all_day: !!g.allDay }); setSaid(`Picked up ${g.title}. Use the arrow keys, then Enter.`); }
      } else if (KEYS[key]) void setQ({ view: KEYS[key] });
      else if (key === "t") void setQ({ date: null });
      else if (key === "j") go(1);
      else if (key === "k") go(-1);
      else return;
      k.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [grid, go, setQ]);

  const pick = (start: Date, end: Date, allDay: boolean) => {
    const s = allDay ? dayKey(start, tz) : utcToLocal(start, tz);
    const e = allDay ? dayKey(end, tz) : utcToLocal(end, tz);
    setSlot({ start: s, end: e, all_day: allDay, fixed: true, ...pointer.current });
    setDraft({ start: s, end: e, all_day: allDay, title: "" });
  };
  const closeQuick = useCallback(() => { setSlot(null); setDraft(null); }, []);

  const title = view === "month" ? format(new Date(`${date}T12:00`), "MMMM yyyy") : view === "day" ? format(new Date(`${date}T12:00`), "EEEE d MMMM") : format(new Date(`${date}T12:00`), "MMMM yyyy");
  const broken = calendars?.find((c) => c.sync_error && c.visible);
  const time = prefs.hour_24 ? "HH:mm" : "h:mm a";

  return (
    <div className="flex h-full flex-col" onPointerUpCapture={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-2 px-4 pt-4 pb-3 sm:px-6">
        <h1 className="mr-auto min-w-0 truncate text-2xl sm:text-[28px]">{title}</h1>
        <div className="flex items-center">
          <Button size="icon" variant="ghost" aria-label="Previous" onClick={() => go(-1)}><CaretLeftIcon weight="bold" /></Button>
          <Button variant="ghost" className="px-2.5" onClick={() => void setQ({ date: null })}>Today</Button>
          <Button size="icon" variant="ghost" aria-label="Next" onClick={() => go(1)}><CaretRightIcon weight="bold" /></Button>
        </div>
        <Select items={VIEWS.map((v) => ({ value: v, label: NAMES[v] }))} value={view} onValueChange={(v) => v && void setQ({ view: v as View })}>
          <SelectTrigger aria-label="View" className="rounded-full font-semibold data-[size=default]:h-9"><SelectValue /></SelectTrigger>
          <SelectContent alignItemWithTrigger={false} align="end">{VIEWS.map((v) => <SelectItem key={v} value={v}>{NAMES[v]}</SelectItem>)}</SelectContent>
        </Select>
        <CalendarsMenu onFollow={() => setDialog("follow")} />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon" variant="outline" aria-label="More calendar actions" />}><DotsThreeIcon weight="bold" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setDialog("recap")}>Look back at the week</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDialog("share")}>Share this month</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDialog("follow")}>Follow a calendar</DropdownMenuItem>
            <DropdownMenuItem onClick={() => void setQ({ bin: true })}>Open the bin</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button onClick={startNew} className="max-sm:size-9 max-sm:px-0 max-sm:pointer-coarse:size-11"><PlusIcon weight="bold" aria-hidden /><span className="max-sm:sr-only">New event</span></Button>
      </header>
      {broken && <SyncNotice text={broken.sync_error!} connectionId={broken.connection_id} />}
      {lift && <p className="mx-4 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-berry-wash px-3.5 py-2 text-sm text-berry-ink sm:mx-6"><strong className="tnum">{tell(lift)}</strong><span><Kbd>↑ ↓ ← →</Kbd> move</span><span><Kbd>Enter</Kbd> put down</span><span><Kbd>Esc</Kbd> cancel</span></p>}
      <p className="sr-only" aria-live="assertive">{said}</p>
      <div ref={area} className="tamba-calendar min-h-0 flex-1 px-2 sm:px-4">
        {error && !events ? <ErrorState error={error} retry={() => void refetch()} /> : (
          <EventCalendar<Data>
            className="h-full"
            events={grid} view={view === "3" ? "days" : view} dayCount={3} date={anchor} timeZone={tz} weekStartsOn={prefs.week_start} snapDuration={15} slotDuration={30} agendaDayCount={14}
            enableShortcuts={false} scrollToHour={7} compactEventMinutes={40} showDayAddButton={false} scrollbars="native" dayStartHour={0}
            i18n={{ labels: { allDay: "All day", timeRange: (a, b) => `${a} to ${b}` }, formats: { timeGutter: prefs.hour_24 ? "HH:mm" : "h a", timeGutterMinute: time, eventTime: time, agendaDayHeader: "EEEE d MMMM" }, functions: { formatEventLabel: () => undefined, formatEventTime: (a, b) => `${format(a, time)} to ${format(b, time)}` } }}
            onRangeChange={(r) => setRange((old) => (old && +old.start === +r.range.start && +old.end === +r.range.end ? old : r.range))}
            onDateChange={(d) => void setQ({ date: dayKey(d, tz) })}
            onEventClick={(o) => { if (o.event.data?.event) openEvent(o.event.id); }}
            onEventUpdate={onEventUpdate}
            onSlotClick={(s) => pick(s.date, s.allDay ? new Date(addDays(zoned(s.date, tz), 1).getTime()) : new Date(s.date.getTime() + 3_600_000), s.allDay)}
            onSelectSlot={(s) => pick(s.start, s.end, s.allDay)}
            renderEvent={(p) => <Chip {...p} />} renderAgendaEvent={(p) => <AgendaRow {...p} />}
            renderNoEvents={() => <p className="p-10 text-center text-muted-foreground">Nothing planned in these two weeks.</p>}
          >
            <EventCalendarContent />
          </EventCalendar>
        )}
      </div>
      {slot && draft && <QuickAdd key={`${slot.start}${slot.x}`} slot={slot} close={closeQuick} onDraft={setDraft} />}
      {pending && (
        <ScopeDialog open title={`Move ${pending.event.title}`} action="Move" onCancel={() => setPending(null)} onPick={(s) => { commit(pending, s); setPending(null); }}>
          <p className="tnum rounded-xl bg-muted px-3.5 py-2.5">{whenLine(pending.event, tz, prefs)} <span className="text-muted-foreground">becomes</span> <strong>{tell(pending)}</strong></p>
        </ScopeDialog>
      )}
      <FollowDialog open={dialog === "follow"} onOpenChange={(o) => setDialog(o ? "follow" : null)} />
      <RecapDialog open={dialog === "recap"} onOpenChange={(o) => setDialog(o ? "recap" : null)} />
      <ShareDialog open={dialog === "share"} onOpenChange={(o) => setDialog(o ? "share" : null)} month={date} />
      <BinDialog open={!!q.bin} onOpenChange={(o) => void setQ({ bin: o || null })} />
    </div>
  );
}

const zonedDate = (local: string, tz: string) => new Date(localToUtc(local, tz));
const whenLine = (e: CalendarEvent, tz: string, prefs: { time_zone: string; hour_24: boolean }) => (e.all_day ? formatDay(startMs(e, tz), tz) : `${formatDay(e.start_at!, tz)}, ${formatRange(e.start_at!, e.end_at!, prefs)}`);

function SyncNotice({ text, connectionId }: { text: string; connectionId: string | null }) {
  const repair = useRepairConnection();
  const { data } = useConnections();
  return (
    <div role="status" className="mx-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-needs-wash px-4 py-2 text-needs-ink sm:mx-6">
      <WarningIcon weight="fill" className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 basis-60 text-sm text-pretty">{text}</p>
      {connectionId && data?.some((c) => c.id === connectionId) && <Button size="sm" variant="outline" disabled={repair.isPending} onClick={() => repair.mutate(connectionId)}>{repair.isPending ? "Reconnecting…" : "Reconnect"}</Button>}
    </div>
  );
}

function Chip({ occurrence, segment, view }: EventCalendarRenderEventProps<Data>) {
  const prefs = usePrefs();
  const d = occurrence.event.data;
  const e = d?.event;
  const mins = (occurrence.end.getTime() - occurrence.start.getTime()) / 60_000;
  const tall = view !== "month" && !occurrence.allDay && mins >= 45;
  const clash = !!d?.clash.length && view !== "month";
  return (
    <span className={cn("flex w-full min-w-0 flex-1 gap-1.5", tall ? "h-full flex-col gap-0 self-start" : "items-center")}>
      <span className="flex min-w-0 items-center gap-1">
        {clash ? <WarningIcon weight="fill" className="size-3.5 shrink-0 text-needs" aria-label={`Overlaps with ${d!.clash.join(" and ")}.`} /> : e?.recommended ? <SparkleIcon weight="fill" className="size-3.5 shrink-0" aria-label="Suggestion." /> : view !== "month" && e?.icon ? <ThingIcon name={e.icon} className="size-3.5 shrink-0 max-sm:hidden @max-[5rem]:hidden" /> : null}
        <span data-part="title" className="truncate font-semibold">{occurrence.event.title}</span>
        {e?.series_id && tall && <RepeatIcon className="size-3 shrink-0 opacity-65 @max-[7rem]:hidden" aria-label="Repeats." />}
      </span>
      {/* The space keeps the spoken name and the visible text the same */}
      {" "}
      {!occurrence.allDay && segment.isStart && (
        <span className={cn("tnum truncate", view === "month" ? "ml-auto shrink-0 @max-[7rem]:hidden" : !tall && "@max-[8rem]:hidden")}>
          {formatTime(occurrence.start, prefs)}{tall && <span className="@max-[6.5rem]:hidden"> to {formatTime(occurrence.end, prefs)}</span>}
        </span>
      )}
      {tall && mins >= 75 && e?.location && <> <span className="truncate">{e.location}</span></>}
    </span>
  );
}

function AgendaRow({ occurrence, segment }: EventCalendarRenderEventProps<Data>) {
  const prefs = usePrefs();
  const { event: e, clash } = occurrence.event.data!;
  return (
    <span className="flex w-full items-center gap-3 py-2">
      <span className="tnum w-13 shrink-0 text-muted-foreground">{occurrence.allDay || !segment.isStart ? "All day" : formatTime(occurrence.start, prefs)}</span>
      <span className="tone-wash tone-ink grid size-9 shrink-0 place-items-center rounded-xl" style={{ "--tone": occurrence.event.color } as React.CSSProperties}><ThingIcon name={e?.icon ?? null} className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[15px] font-semibold", e?.status === "cancelled" && "line-through")}>{occurrence.event.title}</span>
        <span className="block truncate text-sm text-muted-foreground">{clash.length ? <span className="inline-flex items-center gap-1 text-needs-ink"><WarningIcon weight="fill" className="size-3.5 text-needs" aria-hidden />Overlaps with {clash[0]}</span> : e?.recommended ? "Suggested by Tamba" : e?.location ?? (occurrence.allDay ? "" : `Until ${formatTime(occurrence.end, prefs)}`)}</span>
      </span>
    </span>
  );
}
