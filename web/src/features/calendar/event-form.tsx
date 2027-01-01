"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BellIcon, MapPinIcon, NotePencilIcon, PaletteIcon, RepeatIcon, UsersIcon, VideoCameraIcon, WarningIcon, XIcon, CalendarBlankIcon, PlusIcon } from "@phosphor-icons/react";
import type { Attendee, CalendarEvent, EventColor, EventInput, Reminder, RepeatScope } from "@/contracts";
import { DateField, TimeField } from "@/components/shared/date-time";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAccount, useCalendars, useContacts, useCreateEvent, useEvents, usePatchEvent, usePrefs } from "@/lib/api/hooks";
import { browserZone, formatDateOnly, formatMinutes, formatRange, localToUtc, reminderLabel, shiftDay, utcToLocal, zoned } from "@/lib/time";
import { COLORS, tone } from "@/lib/tone";
import { useUi, type FormTarget } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { isBusy } from "./event-utils";
import { describeRule, nextDates, presets, readRule, WEEKDAYS, writeRule, type Rule } from "./repeat";
import { ScopeDialog } from "./scope-dialog";

interface Draft {
  title: string; all_day: boolean;
  /** Local. For all-day events only the date part is used, and the end day is included. */
  start: string; end: string;
  calendar_id: string; notes: string; location: string; meeting_url: string; color: EventColor | null; rrule: string | null; attendees: Attendee[]; reminders: Reminder[];
}
const SAVED = "tamba-event-draft";

/** The next half hour, an hour long. */
export function nextHalfHour(tz: string, date?: string) {
  const now = zoned(Date.now() + 29 * 60_000, tz);
  const local = utcToLocal(new Date(now.getTime()), tz);
  const min = Number(local.slice(14, 16)) < 30 ? "00" : "30";
  const day = date && date !== local.slice(0, 10) ? `${date}T10:00` : `${local.slice(0, 13)}:${min}`;
  return { start: day, end: addMinutes(day, 60) };
}
/** Adds to a local time without any zone getting involved. */
export const addMinutes = (local: string, min: number) => new Date(Date.parse(`${local}:00Z`) + min * 60_000).toISOString().slice(0, 16);
const minutesBetween = (a: string, b: string) => Math.round((Date.parse(`${b}:00Z`) - Date.parse(`${a}:00Z`)) / 60_000);

export function EventForm() {
  const { form, openForm } = useUi();
  return form ? <FormSheet key={form.mode === "edit" ? form.event.id : "new"} target={form} close={() => openForm(null)} /> : null;
}

function fromEvent(e: CalendarEvent, tz: string): Draft {
  return {
    title: e.title, all_day: e.all_day, calendar_id: e.calendar_id, notes: e.notes ?? "", location: e.location ?? "", meeting_url: e.meeting_url ?? "", color: e.color, rrule: e.rrule, attendees: e.attendees, reminders: e.reminders,
    start: e.all_day ? `${e.start_date}T09:00` : utcToLocal(e.start_at!, tz), end: e.all_day ? `${shiftDay(e.end_date!, -1)}T10:00` : utcToLocal(e.end_at!, tz),
  };
}

function FormSheet({ target, close }: { target: FormTarget; close: () => void }) {
  const prefs = usePrefs();
  const tz = prefs.time_zone;
  const { data: account } = useAccount();
  const { data: calendars } = useCalendars();
  const openEvent = useUi((s) => s.openEvent);
  const create = useCreateEvent();
  const patch = usePatchEvent();
  const editing = target.mode === "edit" ? target.event : null;

  const [first] = useState<Draft>(() => {
    if (editing) return fromEvent(editing, tz);
    const blank: Draft = { title: "", all_day: false, ...nextHalfHour(tz), calendar_id: account?.default_calendar_id ?? "", notes: "", location: "", meeting_url: "", color: null, rrule: null, attendees: [], reminders: [{ channel: "push", minutes_before: 10 }] };
    const given = target.mode === "new" ? target.draft : {};
    if (!Object.keys(given).length) {
      // Nothing was asked for, so bring back what was being written last time
      try {
        const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Draft | null;
        if (saved) return saved;
      } catch { /* an unreadable draft is not worth an error */ }
    }
    const g = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined && v !== null));
    return { ...blank, ...g } as Draft;
  });
  const [d, setD] = useState(first);
  const [asking, setAsking] = useState<"close" | "scope" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (x: Partial<Draft>) => { setProblem(null); setD((v) => ({ ...v, ...x })); };
  const dirty = JSON.stringify(d) !== JSON.stringify(first);

  useEffect(() => {
    if (!editing && dirty) localStorage.setItem(SAVED, JSON.stringify(d));
  }, [d, dirty, editing]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const length = minutesBetween(d.start, d.end);
  const moveStart = (start: string) => set({ start, end: addMinutes(start, Math.max(length, 0) || 60) });
  const from = localToUtc(d.start, tz);
  const to = localToUtc(d.end, tz);
  const ok = !d.all_day && to > from;
  const { data: around } = useEvents(ok ? new Date(from) : null, ok ? new Date(to) : null);
  const overlaps = (ok ? around ?? [] : []).filter((e) => isBusy(e) && e.id !== editing?.id && (!editing?.series_id || e.series_id !== editing.series_id) && Date.parse(e.start_at!) < Date.parse(to) && Date.parse(e.end_at!) > Date.parse(from));
  const writable = calendars?.filter((c) => c.writable) ?? [];
  const busy = create.isPending || patch.isPending;

  const payload = (): EventInput => ({
    title: d.title.trim(), all_day: d.all_day, time_zone: tz, calendar_id: d.calendar_id || account!.default_calendar_id,
    start: d.all_day ? d.start.slice(0, 10) : d.start, end: d.all_day ? shiftDay(d.end.slice(0, 10), 1) : d.end,
    notes: d.notes.trim() || null, location: d.location.trim() || null, meeting_url: d.meeting_url.trim() || null, color: d.color, rrule: d.rrule, attendees: d.attendees, reminders: d.reminders,
  });
  const done = (id: string) => { localStorage.removeItem(SAVED); close(); openEvent(editing ? id : null); };
  const save = (scope: RepeatScope = "this") => {
    const body = payload();
    if (!editing) return create.mutate(body, { onSuccess: (r) => done(r.event.id) });
    // One date of a series can't carry a rule of its own
    const keepRule = editing.series_id && scope === "this";
    patch.mutate({ id: editing.id, patch: { ...body, ...(keepRule ? { rrule: undefined } : {}), version: editing.version, scope } }, { onSuccess: (r) => done(r.event.id), onSettled: () => setAsking(null) });
  };
  const submit = () => {
    if (!d.title.trim()) { setProblem("Give the event a name."); document.getElementById("event-title")?.focus(); return; }
    if (d.all_day ? d.end.slice(0, 10) < d.start.slice(0, 10) : length <= 0) return setProblem("The end has to be after the start.");
    if (d.meeting_url && !/^https?:\/\/\S+\.\S+/.test(d.meeting_url.trim())) return setProblem("The meeting link should be a full web address.");
    if (editing?.series_id) return setAsking("scope");
    save();
  };
  const tryClose = () => (dirty ? setAsking("close") : close());

  return (
    <Sheet open onOpenChange={(o) => !o && tryClose()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[480px]" showCloseButton={false}>
        <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } }}>
          <header className="flex h-16 shrink-0 items-center justify-between pr-4 pl-6">
            <SheetTitle>{editing ? "Edit event" : "New event"}</SheetTitle>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Close" onClick={tryClose}><XIcon /></Button>
          </header>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 pt-1 pb-8">
            <div>
              <Input id="event-title" name="title" autoComplete="off" aria-label="Title" aria-invalid={problem === "Give the event a name." || undefined} placeholder="What’s happening?" className="h-12 font-heading text-xl md:text-xl" value={d.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <DateField label="Starts" value={d.start.slice(0, 10)} onChange={(x) => x && moveStart(`${x}T${d.start.slice(11)}`)} className="min-w-36" />
                {!d.all_day && <TimeField label="Start time" value={d.start.slice(11)} onChange={(t) => moveStart(`${d.start.slice(0, 10)}T${t}`)} />}
                <span className="text-muted-foreground">to</span>
                {!d.all_day && <TimeField label="End time" value={d.end.slice(11)} onChange={(t) => { const same = `${d.start.slice(0, 10)}T${t}`; set({ end: same > d.start ? `${d.end.slice(0, 10) === d.start.slice(0, 10) ? d.start.slice(0, 10) : d.end.slice(0, 10)}T${t}` : addMinutes(same, 1440) }); }} />}
                {(d.all_day || d.end.slice(0, 10) !== d.start.slice(0, 10)) && <DateField label="Ends" value={d.end.slice(0, 10)} onChange={(x) => x && set({ end: `${x}T${d.end.slice(11)}` })} className="min-w-36" />}
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2.5"><Switch checked={d.all_day} onCheckedChange={(all_day) => set({ all_day })} /> All day</label>
                {!d.all_day && length > 0 && <span className="tnum text-sm text-muted-foreground">{formatMinutes(length)}{tz !== browserZone() && `, ${tz.replace(/_/g, " ")} time`}</span>}
              </div>
              {overlaps.length > 0 && (
                <p role="status" className="flex gap-2 rounded-xl bg-needs-wash px-3 py-2 text-sm text-needs-ink">
                  <WarningIcon weight="fill" className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>Overlaps with {overlaps.slice(0, 2).map((e) => `${e.title} (${formatRange(e.start_at!, e.end_at!, prefs)})`).join(" and ")}{overlaps.length > 2 && ` and ${overlaps.length - 2} more`}.</span>
                </p>
              )}
            </div>
            <Line icon={<RepeatIcon />} label="Repeat"><RepeatField value={d.rrule} start={d.start} onChange={(rrule) => set({ rrule })} /></Line>
            <Line icon={<UsersIcon />} label="Guests"><Guests value={d.attendees} onChange={(attendees) => set({ attendees })} /></Line>
            <Line icon={<MapPinIcon />} label="Place"><Input name="location" autoComplete="off" aria-label="Place" placeholder="Add a place" value={d.location} onChange={(e) => set({ location: e.target.value })} /></Line>
            <Line icon={<VideoCameraIcon />} label="Meeting link"><Input name="meeting" type="url" autoComplete="off" spellCheck={false} aria-label="Meeting link" placeholder="https://…" value={d.meeting_url} onChange={(e) => set({ meeting_url: e.target.value })} /></Line>
            <Line icon={<BellIcon />} label="Reminders"><Reminders value={d.reminders} onChange={(reminders) => set({ reminders })} phone={!!account?.phone_verified} /></Line>
            <Line icon={<CalendarBlankIcon />} label="Calendar">
              <Select items={writable.map((c) => ({ value: c.id, label: c.name }))} value={d.calendar_id} onValueChange={(v) => v && set({ calendar_id: v as string })}>
                <SelectTrigger aria-label="Calendar" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>{writable.map((c) => <SelectItem key={c.id} value={c.id}><span style={tone(c.color)} className="tone-dot size-2.5 rounded-full" aria-hidden />{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </Line>
            <Line icon={<PaletteIcon />} label="Colour"><ColorField value={d.color} onChange={(color) => set({ color })} /></Line>
            <Line icon={<NotePencilIcon />} label="Notes"><Textarea name="notes" aria-label="Notes" rows={4} placeholder="Anything to remember" value={d.notes} onChange={(e) => set({ notes: e.target.value })} /></Line>
          </div>
          <footer className="flex shrink-0 items-center justify-end gap-2 border-t px-6 py-4">
            {problem && <p role="alert" className="mr-auto text-sm font-medium text-destructive">{problem}</p>}
            <Button type="button" variant="outline" onClick={tryClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{editing ? "Save changes" : "Add event"}</Button>
          </footer>
        </form>
        <AlertDialog open={asking === "close"} onOpenChange={(o) => !o && setAsking(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{editing ? "Leave without saving?" : "Leave this event?"}</AlertDialogTitle>
              <AlertDialogDescription>{editing ? "Your changes to this event will be lost." : "You can keep it as a draft and finish it next time."}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              {!editing && <Button variant="outline" onClick={close}>Keep draft</Button>}
              <AlertDialogAction variant="destructive" onClick={() => { localStorage.removeItem(SAVED); close(); }}>{editing ? "Discard changes" : "Delete draft"}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {editing && <ScopeDialog open={asking === "scope"} title="Save changes to…" action="Save changes" onCancel={() => setAsking(null)} onPick={save} />}
      </SheetContent>
    </Sheet>
  );
}

const Line = ({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[1.5rem_1fr] gap-x-3">
    <span className="mt-2.5 text-muted-foreground [&_svg]:size-5" aria-hidden title={label}>{icon}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

function ColorField({ value, onChange }: { value: EventColor | null; onChange: (c: EventColor | null) => void }) {
  return (
    <div role="radiogroup" aria-label="Colour" className="flex min-h-10 flex-wrap items-center gap-1.5">
      <button type="button" role="radio" aria-checked={value === null} onClick={() => onChange(null)} className={cn("h-8 rounded-full border px-3 text-sm", value === null ? "border-primary font-semibold text-primary" : "text-muted-foreground")}>Same as calendar</button>
      {COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} title={c} style={tone(c)} onClick={() => onChange(c)} className={cn("tone-dot size-7 rounded-full ring-offset-2 ring-offset-popover", value === c && "ring-2 ring-foreground")} />
      ))}
    </div>
  );
}

export function RepeatField({ value, start, onChange }: { value: string | null; start: string; onChange: (r: string | null) => void }) {
  const options = useMemo(() => presets(start), [start]);
  const isPreset = value !== null && options.some((o) => o.value === value);
  const [custom, setCustom] = useState(value !== null && !isPreset);
  const items = [{ value: "none", label: "Doesn’t repeat" }, ...options, { value: "custom", label: "Something else…" }];
  const rule: Rule = value ? readRule(value) : { freq: "WEEKLY", interval: 1, days: [], until: null, count: null };
  const put = (x: Partial<Rule>) => onChange(writeRule({ ...rule, ...x }));
  const dates = value ? nextDates(value, start) : [];
  return (
    <div className="space-y-2.5">
      <Select
        items={items} value={custom ? "custom" : value ?? "none"}
        onValueChange={(v) => {
          if (v === "none") { setCustom(false); onChange(null); }
          else if (v === "custom") { setCustom(true); if (!value) onChange(options[2].value); }
          else { setCustom(false); onChange(v as string); }
        }}
      >
        <SelectTrigger aria-label="Repeat" className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
      </Select>
      {custom && value && (
        <div className="space-y-3 rounded-2xl bg-muted p-3.5">
          <div className="flex items-center gap-2">
            <span>Every</span>
            <Input type="number" min={1} max={30} aria-label="How many" className="w-18" value={rule.interval} onChange={(e) => put({ interval: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} />
            <Select items={UNITS} value={rule.freq} onValueChange={(v) => v && put({ freq: v as Rule["freq"] })}>
              <SelectTrigger aria-label="Unit" className="flex-1"><SelectValue /></SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>{UNITS.map((u) => <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {rule.freq === "WEEKLY" && (
            <div role="group" aria-label="On these days" className="flex gap-1.5">
              {WEEKDAYS.map(([code, name]) => {
                const on = rule.days.includes(code);
                return <button key={code} type="button" aria-pressed={on} aria-label={name} onClick={() => { const days = WEEKDAYS.map(([c]) => c as string).filter((c) => (c === code ? !on : rule.days.includes(c))); if (days.length) put({ days }); }} className={cn("size-9 rounded-full border text-sm font-semibold", on ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>{name.slice(0, 1)}</button>;
              })}
            </div>
          )}
          <div className="flex items-center gap-2"><span>Ends</span><DateField label="Last date" value={rule.until} onChange={(until) => put({ until, count: null })} clearable placeholder="Never" /></div>
        </div>
      )}
      {value && dates.length > 0 && <p className="text-sm text-pretty text-muted-foreground">{custom && `${describeRule(value)}. `}Next dates: {dates.map((x) => formatDateOnly(x)).join(", ")}</p>}
    </div>
  );
}
const UNITS = [{ value: "DAILY", label: "days" }, { value: "WEEKLY", label: "weeks" }, { value: "MONTHLY", label: "months" }, { value: "YEARLY", label: "years" }];

function Guests({ value, onChange }: { value: Attendee[]; onChange: (a: Attendee[]) => void }) {
  const { data: contacts } = useContacts();
  const [q, setQ] = useState("");
  const [bad, setBad] = useState(false);
  const needle = q.trim().toLowerCase();
  const hits = needle ? (contacts ?? []).filter((c) => c.emails[0] && !value.some((a) => a.email === c.emails[0]) && [c.name, c.nickname ?? "", c.emails[0]].some((x) => x.toLowerCase().includes(needle))).slice(0, 4) : [];
  const add = (email: string, name: string | null) => { onChange([...value, { email, name, role: "guest", response: "none", is_self: false }]); setQ(""); setBad(false); };
  const commit = () => {
    if (!needle) return;
    if (hits[0]) return add(hits[0].emails[0], hits[0].name);
    if (/^\S+@\S+\.\S+$/.test(needle)) return add(needle, null);
    setBad(true);
  };
  return (
    <div>
      <Input name="guest" type="text" inputMode="email" autoComplete="off" spellCheck={false} aria-label="Add a guest" aria-invalid={bad || undefined} placeholder="Add a name or email" value={q} onChange={(e) => { setQ(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
      {bad && <p role="alert" className="mt-1 text-sm text-destructive">No one in People has that name. Use a full email address.</p>}
      {hits.length > 0 && (
        <ul className="mt-1 overflow-hidden rounded-xl border bg-card p-1">
          {hits.map((c) => <li key={c.id}><button type="button" className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent focus-visible:bg-accent" onClick={() => add(c.emails[0], c.name)}><span>{c.name}</span><span className="truncate text-sm text-muted-foreground">{c.emails[0]}</span></button></li>)}
        </ul>
      )}
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {value.map((a) => (
            <li key={a.email} className="flex h-8 items-center gap-1 rounded-full bg-muted pr-1 pl-3 text-sm">
              {a.is_self ? "You" : a.name ?? a.email}
              {!a.is_self && <button type="button" aria-label={`Remove ${a.name ?? a.email}`} className="grid size-6 place-items-center rounded-full hover:bg-accent" onClick={() => onChange(value.filter((x) => x.email !== a.email))}><XIcon className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TIMES = [0, 5, 10, 15, 30, 60, 120, 1440];
function Reminders({ value, onChange, phone }: { value: Reminder[]; onChange: (r: Reminder[]) => void; phone: boolean }) {
  const channels = [{ value: "push", label: "Notification" }, { value: "email", label: "Email" }, ...(phone ? [{ value: "phone", label: "Phone call" }] : [])];
  const times = [...new Set([...TIMES, ...value.map((r) => r.minutes_before)])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: reminderLabel(m) }));
  const put = (i: number, x: Partial<Reminder>) => onChange(value.map((r, j) => (j === i ? { ...r, ...x } : r)));
  return (
    <div className="space-y-2">
      {value.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select items={times} value={String(r.minutes_before)} onValueChange={(v) => v && put(i, { minutes_before: Number(v) })}>
            <SelectTrigger aria-label={`When, reminder ${i + 1}`} className="flex-1"><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>{times.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
          <Select items={channels} value={r.channel} onValueChange={(v) => v && put(i, { channel: v as Reminder["channel"] })}>
            <SelectTrigger aria-label={`How, reminder ${i + 1}`} className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>{channels.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove reminder ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><XIcon /></Button>
        </div>
      ))}
      {value.length < 5 && <Button type="button" size="sm" variant="ghost" className="-ml-2" onClick={() => onChange([...value, { channel: "push", minutes_before: value.some((r) => r.minutes_before === 10) ? 60 : 10 }])}><PlusIcon aria-hidden />Add a reminder</Button>}
    </div>
  );
}
