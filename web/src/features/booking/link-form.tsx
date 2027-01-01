"use client";

import { useState } from "react";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { BookingLink, BookingLinkInput } from "@/contracts";
import { TimeField } from "@/components/shared/date-time";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { errorText, useAccount, useCalendars, useSaveBookingLink } from "@/lib/api/hooks";
import { formatMinutes } from "@/lib/time";
import { COLORS, tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { WEEK, hoursProblem, slugOf, type DayKey } from "./hours";

const opt = (n: number, zero?: string) => ({ value: String(n), label: n === 0 && zero ? zero : formatMinutes(n) });
const LENGTHS = [15, 20, 30, 45, 60, 90, 120].map((n) => opt(n));
const BUFFERS = [0, 5, 10, 15, 30, 60].map((n) => opt(n, "No gap"));
const NOTICES = [0, 60, 240, 720, 1440, 2880, 10080].map((n) => opt(n, "No notice"));

export function LinkForm({ link, close }: { link: BookingLink | null; close: () => void }) {
  const { data: account } = useAccount();
  const { data: calendars } = useCalendars();
  const save = useSaveBookingLink();
  const [d, setD] = useState<BookingLinkInput>(() => link ?? {
    slug: "", title: "", description: "", location: "Video call", minutes: 30, buffer_minutes: 10, notice_minutes: 720, target_calendar: account?.default_calendar_id ?? "", color: "berry", active: true,
    hours: { mon: [["10:00", "12:00"]], tue: [["10:00", "12:00"]], wed: [["10:00", "12:00"]], thu: [["10:00", "12:00"]], fri: [], sat: [], sun: [] },
  });
  const [dirty, setDirty] = useState(false);
  const [ownSlug, setOwnSlug] = useState(!!link);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<{ on: "title" | "slug" | "hours"; text: string } | null>(null);
  const set = (p: Partial<BookingLinkInput>) => { setD((x) => ({ ...x, ...p })); setDirty(true); setProblem(null); };
  const setDay = (k: DayKey, ranges: [string, string][]) => set({ hours: { ...d.hours, [k]: ranges } });
  const mine = (calendars ?? []).filter((c) => c.writable).map((c) => ({ value: c.id, label: c.name }));

  const submit = () => {
    const title = d.title.trim();
    const slug = slugOf(d.slug || title);
    const bad = !title ? ({ on: "title", text: "Give the link a name." } as const) : !slug ? ({ on: "slug", text: "Use a few letters or numbers." } as const) : null;
    const hours = hoursProblem(d.hours, d.minutes);
    if (bad || hours) return setProblem(bad ?? { on: "hours", text: hours! });
    const { description, location, minutes, hours: week, buffer_minutes, notice_minutes, target_calendar, color, active } = d;
    save.mutate({ id: link?.id ?? null, data: { slug, title, description: description.trim(), location: location.trim(), minutes, hours: week, buffer_minutes, notice_minutes, target_calendar, color, active } }, {
      onSuccess: () => { toast(link ? "Link updated" : "Link ready to share"); close(); },
      onError: (e) => setProblem({ on: "slug", text: errorText(e) }),
    });
  };
  const wrong = (on: NonNullable<typeof problem>["on"]) => problem?.on === on && <p role="alert" id={`bl-${on}`} className="text-sm font-normal text-destructive">{problem.text}</p>;

  return (
    <Dialog open onOpenChange={(o) => !o && (dirty ? setAsking(true) : close())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{link ? "Change this link" : "New booking link"}</DialogTitle><DialogDescription>Only times that are free in your calendars are offered.</DialogDescription></DialogHeader>
        <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="block space-y-1.5 text-sm font-medium">Name<Input name="title" autoComplete="off" autoFocus={!link} placeholder="Coffee chat" value={d.title} aria-invalid={problem?.on === "title" || undefined} aria-describedby="bl-title" onChange={(e) => set({ title: e.target.value, ...(!ownSlug && { slug: slugOf(e.target.value) }) })} />{wrong("title")}</label>
          <label className="block space-y-1.5 text-sm font-medium">Address<span className="flex items-center rounded-xl border border-input bg-card pl-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40"><span className="text-[15px] font-normal text-muted-foreground">/book/</span><Input name="slug" autoComplete="off" spellCheck={false} placeholder="coffee-chat" value={d.slug} aria-invalid={problem?.on === "slug" || undefined} aria-describedby="bl-slug" className="border-0 bg-transparent pl-0.5 shadow-none focus-visible:ring-0" onChange={(e) => { setOwnSlug(true); set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") }); }} /></span>{wrong("slug")}</label>
          <label className="block space-y-1.5 text-sm font-medium">What it’s for<Textarea name="description" rows={2} placeholder="A short, friendly call." value={d.description} onChange={(e) => set({ description: e.target.value })} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm font-medium">Where<Input name="location" autoComplete="off" value={d.location} onChange={(e) => set({ location: e.target.value })} /></label>
            <Pick label="Length" options={LENGTHS} value={d.minutes} onChange={(minutes) => set({ minutes })} />
            <Pick label="Gap around meetings" options={BUFFERS} value={d.buffer_minutes} onChange={(buffer_minutes) => set({ buffer_minutes })} />
            <Pick label="Book at least this far ahead" options={NOTICES} value={d.notice_minutes} onChange={(notice_minutes) => set({ notice_minutes })} />
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Hours</legend>
            <p className="text-sm text-muted-foreground">In your time zone.</p>
            <ul className="mt-1 divide-y">
              {WEEK.map(([k, name]) => {
                const ranges = d.hours[k] ?? [];
                return (
                  <li key={k} className="flex min-h-14 flex-wrap items-start gap-x-4 gap-y-2 py-2">
                    <label className="flex h-10 w-32 items-center gap-2.5"><Checkbox checked={ranges.length > 0} onCheckedChange={(on) => setDay(k, on ? [["10:00", "12:00"]] : [])} />{name}</label>
                    <div className="flex-1 space-y-2">
                      {ranges.length ? ranges.map(([from, to], i) => (
                        <div key={i} className="flex items-center gap-2">
                          <TimeField label={`${name}, from`} value={from} onChange={(t) => setDay(k, ranges.with(i, [t, to]))} className="w-21" /><span className="text-sm">to</span><TimeField label={`${name}, until`} value={to} onChange={(t) => setDay(k, ranges.with(i, [from, t]))} className="w-21" />
                          {ranges.length > 1 && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${from} to ${to} on ${name}`} onClick={() => setDay(k, ranges.toSpliced(i, 1))}><XIcon /></Button>}
                          {i === ranges.length - 1 && i < 2 && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Add more time on ${name}`} onClick={() => setDay(k, [...ranges, ["14:00", "16:00"]])}><PlusIcon /></Button>}
                        </div>
                      )) : <p className="flex h-10 items-center text-sm text-muted-foreground">Not available</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {wrong("hours")}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 text-sm font-medium"><span>Bookings go to</span>
              <Select items={mine} value={d.target_calendar} onValueChange={(v) => v && set({ target_calendar: v })}><SelectTrigger aria-label="Calendar for bookings" className="w-full font-normal"><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}>{mine.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="text-sm font-medium"><span id="bl-color">Colour</span>
              <div role="radiogroup" aria-labelledby="bl-color" className="mt-2.5 flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={c === d.color} aria-label={c} title={c} style={tone(c)} onClick={() => set({ color: c })} className={cn("tone-dot size-6 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40", c === d.color && "ring-2 ring-foreground ring-offset-2 ring-offset-popover")} />)}</div>
            </div>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => (dirty ? setAsking(true) : close())}>Cancel</Button><Button type="submit" disabled={save.isPending}>{link ? "Save changes" : "Create link"}</Button></DialogFooter>
        </form>
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Leave without saving?</AlertDialogTitle><AlertDialogDescription>What you entered for this link will be lost.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={close}>Discard</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

function Pick({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: number; onChange: (n: number) => void }) {
  const items = options.some((o) => o.value === String(value)) ? options : [...options, opt(value)];
  return (
    <div className="space-y-1.5 text-sm font-medium"><span>{label}</span>
      <Select items={items} value={String(value)} onValueChange={(v) => v && onChange(Number(v))}><SelectTrigger aria-label={label} className="w-full font-normal"><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}>{items.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
    </div>
  );
}
