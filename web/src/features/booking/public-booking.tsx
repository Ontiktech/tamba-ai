"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeftIcon, CalendarCheckIcon, CalendarXIcon, ClockIcon, DownloadSimpleIcon, MapPinIcon, VideoCameraIcon } from "@phosphor-icons/react";
import type { Booking, PublicBookingPage } from "@/contracts";
import { Tamba } from "@/components/mascot/tamba";
import { Segmented } from "@/components/shared/segmented";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { ZoneField } from "@/components/shared/zone-field";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { errorText, useBook, useBooking, useCancelBooking, usePublicBooking } from "@/lib/api/hooks";
import { browserZone, dayKey, formatDateOnly, formatDayLong, formatMinutes, formatRange, formatTime, zoneName, type TimePrefs } from "@/lib/time";

const local = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
const uses24 = () => !/12|11/.test(new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle ?? "h23");

/** What a visitor sees. It never touches the account, only this one link. */
export function PublicBooking({ slug }: { slug: string }) {
  const page = usePublicBooking(slug);
  const params = useSearchParams();
  const router = useRouter();
  const bookingId = params.get("booking");
  const moving = params.get("move") === "1";
  const booking = useBooking(bookingId);
  const [prefs, setPrefs] = useState<TimePrefs>(() => ({ time_zone: browserZone(), hour_24: uses24() }));
  const go = (q: string) => router.replace(`/book/${slug}${q}`, { scroll: false });

  let body;
  if (page.error) body = page.error instanceof ApiError && page.error.status === 404 ? <EmptyState mood="alert" title="This link doesn’t lead anywhere">Check the address, or ask the person who sent it for a new one.</EmptyState> : <ErrorState error={page.error} retry={() => void page.refetch()} />;
  else if (!page.data || (bookingId && booking.isPending)) body = <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[17rem_1fr]" aria-busy aria-label="Loading"><div className="space-y-3"><Skeleton className="size-12 rounded-full" /><Skeleton className="h-7 w-40" /><Skeleton className="h-4 w-52" /></div><Skeleton className="h-80 rounded-2xl" /></div>;
  else if (booking.data && !moving) body = <Booked page={page.data} b={booking.data} prefs={prefs} move={() => go(`?booking=${booking.data!.id}&move=1`)} again={() => go("")} />;
  else if (!page.data.active) body = <EmptyState mood="asleep" title="Not taking bookings right now">{page.data.host_name} has switched this link off. Ask them for another way to meet.</EmptyState>;
  else body = <Picker page={page.data} prefs={prefs} setPrefs={setPrefs} moving={moving && booking.data ? booking.data : null} done={(id) => go(`?booking=${id}`)} back={() => go(`?booking=${booking.data?.id}`)} />;

  return (
    <div className="flex min-h-dvh flex-col bg-ground px-3 py-4 sm:px-6 sm:py-10">
      <main className="m-auto w-full max-w-4xl rounded-3xl bg-background shadow-float">{body}</main>
      <footer className="mt-5 flex items-center justify-center gap-1.5 text-sm text-sidebar-foreground"><Tamba variant="head" still className="w-7" />Times shared with Tamba AI</footer>
    </div>
  );
}

function About({ page }: { page: PublicBookingPage }) {
  const Place = /video/i.test(page.location) ? VideoCameraIcon : MapPinIcon;
  const initials = page.host_name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <div>
      <span className="grid size-12 place-items-center rounded-full bg-berry-wash text-lg font-semibold text-berry-ink" aria-hidden>{initials}</span>
      <p className="mt-3 text-muted-foreground">{page.host_name}</p>
      <h1 className="text-2xl">{page.title}</h1>
      {page.description && <p className="mt-2 text-pretty">{page.description}</p>}
      <ul className="mt-4 space-y-2 text-sm"><li className="flex gap-2.5"><ClockIcon className="mt-0.5 size-4 text-muted-foreground" aria-hidden />{formatMinutes(page.minutes)}</li>{page.location && <li className="flex gap-2.5"><Place className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />{page.location}</li>}</ul>
    </div>
  );
}

function Picker({ page, prefs, setPrefs, moving, done, back }: { page: PublicBookingPage; prefs: TimePrefs; setPrefs: (p: TimePrefs) => void; moving: Booking | null; done: (id: string) => void; back: () => void }) {
  const days = useMemo(() => Object.groupBy(page.slots, (s) => dayKey(s, prefs.time_zone)), [page.slots, prefs.time_zone]);
  const keys = Object.keys(days);
  const [picked, setPicked] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [d, setD] = useState({ name: moving?.name ?? "", email: moving?.email ?? "", note: moving?.note ?? "" });
  const [problem, setProblem] = useState<string | null>(null);
  const book = useBook(page.slug);
  const day = picked && days[picked] ? picked : keys[0];

  const submit = () => {
    if (!d.name.trim()) return setProblem("Add your name.");
    if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) return setProblem("Add an email address like name@example.com.");
    book.mutate({ name: d.name.trim(), email: d.email.trim(), note: d.note.trim() || null, start_at: slot!, ...(moving && { replaces: moving.id }) }, {
      onSuccess: (b) => done(b.id),
      onError: (e) => { setProblem(errorText(e)); if (e instanceof ApiError && e.code === "slot_taken") setSlot(null); },
    });
  };

  return (
    <div className="grid md:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="border-b p-6 sm:p-8 md:border-r md:border-b-0">
        <About page={page} />
        {moving && <p className="mt-5 rounded-2xl bg-needs-wash px-4 py-3 text-sm text-needs-ink">Moving from {formatDayLong(moving.start_at, prefs.time_zone)}, {formatTime(moving.start_at, prefs)}. It stays booked until you pick a new time. <button type="button" onClick={back} className="font-semibold underline underline-offset-4">Keep it</button></p>}
      </div>
      <div className="min-w-0 p-6 sm:p-8">
        {slot ? (
          <form noValidate className="max-w-md space-y-4 motion-safe:animate-in motion-safe:fade-in" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={() => { setSlot(null); setProblem(null); }}><ArrowLeftIcon aria-hidden />Other times</Button>
            <div><h2 className="text-xl">{formatDayLong(slot, prefs.time_zone)}</h2><p className="tnum text-muted-foreground">{formatRange(slot, new Date(Date.parse(slot) + page.minutes * 60_000).toISOString(), prefs)}, {zoneName(prefs.time_zone)} time</p></div>
            <label className="block space-y-1.5 text-sm font-medium">Your name<Input name="name" autoComplete="name" autoFocus value={d.name} onChange={(e) => { setD({ ...d, name: e.target.value }); setProblem(null); }} /></label>
            <label className="block space-y-1.5 text-sm font-medium">Email<Input name="email" type="email" autoComplete="email" spellCheck={false} value={d.email} onChange={(e) => { setD({ ...d, email: e.target.value }); setProblem(null); }} /></label>
            <label className="block space-y-1.5 text-sm font-medium"><span>Anything to add? <span className="font-normal text-muted-foreground">(optional)</span></span><Textarea name="note" rows={3} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} /></label>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
            <Button type="submit" size="lg" disabled={book.isPending}>{book.isPending ? "Booking…" : moving ? "Move to this time" : "Book this time"}</Button>
          </form>
        ) : !keys.length ? (
          <EmptyState title="No free times in the next three weeks">New times open up every day. Try again soon, or message {page.host_name.split(" ")[0]} directly.</EmptyState>
        ) : (
          <>
            <h2 className="text-xl">{moving ? "Pick a new time" : "Pick a time"}</h2>
            {problem && <p role="alert" className="mt-2 rounded-xl bg-needs-wash px-3.5 py-2.5 text-sm text-needs-ink">{problem}</p>}
            <div className="mt-4 flex flex-col gap-x-8 gap-y-5 sm:flex-row">
              <Calendar
                mode="single" required weekStartsOn={1} selected={local(day)} defaultMonth={local(day)} startMonth={local(keys[0])} endMonth={local(keys.at(-1)!)} className="-ml-2 shrink-0 bg-transparent [--cell-size:--spacing(10)]"
                disabled={(x) => !days[format(x, "yyyy-MM-dd")]} onSelect={(x) => x && setPicked(format(x, "yyyy-MM-dd"))}
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-sans font-semibold" aria-live="polite">{formatDateOnly(day, "long")}</h3>
                <ul className="mt-3 grid max-h-72 grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">{days[day]!.map((s) => <li key={s}><Button variant="outline" className="tnum w-full" onClick={() => { setSlot(s); setProblem(null); }}>{formatTime(s, prefs)}</Button></li>)}</ul>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3"><ZoneField value={prefs.time_zone} hour_24={prefs.hour_24} onChange={(time_zone) => setPrefs({ ...prefs, time_zone })} /><Segmented label="Clock" value={prefs.hour_24 ? "24" : "12"} onChange={(v) => setPrefs({ ...prefs, hour_24: v === "24" })} options={[{ value: "24", label: "24h" }, { value: "12", label: "am/pm" }]} /></div>
          </>
        )}
      </div>
    </div>
  );
}

function Booked({ page, b, prefs, move, again }: { page: PublicBookingPage; b: Booking; prefs: TimePrefs; move: () => void; again: () => void }) {
  const cancel = useCancelBooking();
  const [asking, setAsking] = useState(false);
  const off = b.state === "cancelled";
  const save = () => {
    const stamp = (s: string) => new Date(s).toISOString().replace(/[-:]|\.\d{3}/g, "");
    const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tamba AI//Booking//EN", "BEGIN:VEVENT", `UID:${b.id}@tamba`, `DTSTAMP:${stamp(new Date().toISOString())}`, `DTSTART:${stamp(b.start_at)}`, `DTEND:${stamp(b.end_at)}`, `SUMMARY:${esc(`${page.title} with ${page.host_name}`)}`, `LOCATION:${esc(page.location)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([ics], { type: "text/calendar" })), download: `${page.slug}.ics` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const Mark = off ? CalendarXIcon : CalendarCheckIcon;
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center sm:py-14">
      <Tamba mood={off ? "idle" : "happy"} className="w-32" />
      <p role="status" className="mt-4 flex items-center gap-1.5 font-semibold text-sage-ink"><Mark weight="fill" className="size-5" aria-hidden />{off ? "Cancelled" : "You’re booked"}</p>
      <h1 className="mt-1 text-2xl text-balance sm:text-3xl">{page.title} with {page.host_name}</h1>
      <p className={off ? "mt-2 text-muted-foreground line-through" : "mt-2"}>{formatDayLong(b.start_at, prefs.time_zone)}, <span className="tnum">{formatRange(b.start_at, b.end_at, prefs)}</span></p>
      <p className="text-sm text-muted-foreground">{zoneName(prefs.time_zone)} time. {page.location}</p>
      {off ? <><p className="mt-4 max-w-sm text-pretty">{page.host_name.split(" ")[0]} has been told. The time is free again.</p>{page.active && <Button className="mt-6" onClick={again}>Book another time</Button>}</> : (
        <>
          <p className="mt-4 max-w-sm text-sm text-pretty text-muted-foreground">Keep this page’s address to change or cancel later. In the real product, a confirmation goes to {b.email}.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2"><Button onClick={save}><DownloadSimpleIcon aria-hidden />Add to my calendar</Button><Button variant="outline" onClick={move}>Change time</Button><Button variant="ghost" onClick={() => setAsking(true)}>Cancel booking</Button></div>
        </>
      )}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Cancel this booking?</AlertDialogTitle><AlertDialogDescription>{page.host_name.split(" ")[0]} will be told, and someone else can take the time.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { cancel.mutate(b.id); setAsking(false); }}>Cancel booking</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
