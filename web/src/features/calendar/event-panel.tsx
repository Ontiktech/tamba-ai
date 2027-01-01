"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowSquareOutIcon, BellIcon, CalendarBlankIcon, ChatCircleDotsIcon, CheckIcon, ClockIcon, CopySimpleIcon, DotsThreeIcon, LinkSimpleIcon, MapPinIcon, NoteIcon, PencilSimpleIcon, QuestionIcon, RepeatIcon,
  TrashIcon, UsersIcon, VideoCameraIcon, WarningIcon, XIcon,
} from "@phosphor-icons/react";
import type { Attendee, CalendarEvent, Outcome, RepeatScope } from "@/contracts";
import { ErrorState, RowsSkeleton } from "@/components/shared/states";
import { ThingTile } from "@/components/shared/thing-icon";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Conversation } from "@/features/chat/conversation";
import { useCalendars, useCreateEvent, useDeleteEvent, useEvent, useMessages, usePatchEvent, usePrefs, useReplyToEvent, useTrack } from "@/lib/api/hooks";
import { formatRange, reminderLabel, utcToLocal } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { EventForm } from "./event-form";
import { colorOf, endMs, whenText } from "./event-utils";
import { describeRule } from "./repeat";
import { ScopeDialog } from "./scope-dialog";

/** Event details, openable from any screen. */
export function EventPanel() {
  const { eventId, openEvent } = useUi();
  // Keep the last event on screen while the panel slides away
  const [shown, setShown] = useState(eventId);
  if (eventId && eventId !== shown) setShown(eventId);
  return (
    <>
      <Sheet open={!!eventId} onOpenChange={(o) => !o && openEvent(null)}>
        <SheetContent showCloseButton={false} className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[440px]">
          {shown && <Details key={shown} id={shown} close={() => openEvent(null)} />}
        </SheetContent>
      </Sheet>
      <EventForm />
    </>
  );
}

const Line = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <div className="grid grid-cols-[1.5rem_1fr] gap-x-3"><span className="mt-0.5 text-muted-foreground [&_svg]:size-5" aria-hidden>{icon}</span><div className="min-w-0">{children}</div></div>
);

function Details({ id, close }: { id: string; close: () => void }) {
  const { data, error, refetch } = useEvent(id);
  const { data: calendars } = useCalendars();
  const { data: thread } = useMessages(null, id);
  const prefs = usePrefs();
  const { openEvent, openForm, ask } = useUi();
  const remove = useDeleteEvent();
  const create = useCreateEvent();
  const [asking, setAsking] = useState(false);
  const [now] = useState(() => Date.now());

  if (error) return (<><SheetTitle className="sr-only">Event</SheetTitle><Button size="icon-sm" variant="ghost" aria-label="Close" className="absolute top-4 right-4" onClick={close}><XIcon /></Button><ErrorState error={error} retry={() => void refetch()} className="my-auto" /></>);
  if (!data) return (<><SheetTitle className="sr-only">Event</SheetTitle><RowsSkeleton className="p-6" /></>);
  const e = data.event;
  const calendar = calendars?.find((c) => c.id === e.calendar_id);
  const when = whenText(e, prefs);
  const past = endMs(e, prefs.time_zone) < now;
  const me = e.attendees.find((a) => a.is_self);
  const canEdit = calendar?.writable && !e.deleted_at;
  const bin = (scope: RepeatScope = "this") => remove.mutate({ id: e.id, title: e.title, scope }, { onSuccess: () => { setAsking(false); close(); } });
  const copy = () =>
    create.mutate({
      title: e.title, calendar_id: canEdit ? e.calendar_id : calendars!.find((c) => c.writable)!.id, all_day: e.all_day, time_zone: prefs.time_zone,
      start: e.all_day ? e.start_date! : utcToLocal(e.start_at!, prefs.time_zone), end: e.all_day ? e.end_date! : utcToLocal(e.end_at!, prefs.time_zone), notes: e.notes, location: e.location, color: e.color, icon: e.icon, reminders: e.reminders,
    }, { onSuccess: (r) => openEvent(r.event.id) });

  return (
    <Tabs defaultValue="details" className="flex min-h-0 flex-1 flex-col gap-0">
      <header className="shrink-0 px-6 pt-5">
        <div className="flex items-center justify-between">
          <ThingTile name={e.icon} color={colorOf(e, calendars)} />
          <div className="-mr-2 flex items-center gap-0.5">
            {canEdit && <Button size="icon-sm" variant="ghost" aria-label="Edit event" onClick={() => { close(); openForm({ mode: "edit", event: e }); }}><PencilSimpleIcon /></Button>}
            {canEdit && <Button size="icon-sm" variant="ghost" aria-label="Move to bin" disabled={remove.isPending} onClick={() => (e.series_id ? setAsking(true) : bin())}><TrashIcon /></Button>}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label="More actions" />}><DotsThreeIcon weight="bold" /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={copy}><CopySimpleIcon />Duplicate</DropdownMenuItem>
                <DropdownMenuItem onClick={() => { close(); ask(`Move ${e.title} to a better time`); }}><ClockIcon />Ask for a better time</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="icon-sm" variant="ghost" aria-label="Close" onClick={close}><XIcon /></Button>
          </div>
        </div>
        <SheetTitle className={cn("mt-3 text-2xl leading-tight text-balance", e.status === "cancelled" && "line-through decoration-2")}>{e.title}</SheetTitle>
        <p className="mt-1.5 font-medium">{when.day}</p>
        <p className="tnum text-muted-foreground">{when.time}</p>
        {e.status === "cancelled" && <p className="mt-1 font-semibold text-destructive">Cancelled</p>}
        {e.recommended && <p className="mt-1 text-sm text-muted-foreground">A suggestion from Tamba. It doesn’t block your time.</p>}
        <TabsList className="mt-4">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="chat"><ChatCircleDotsIcon aria-hidden />Thread{thread?.length ? <span className="tnum text-muted-foreground">{thread.length}</span> : null}</TabsTrigger>
        </TabsList>
      </header>
      <TabsContent value="details" className="min-h-0 space-y-5 overflow-y-auto overscroll-contain px-6 py-5">
        {e.meeting_url && !past && <a href={e.meeting_url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "lg" }), "w-full")}><VideoCameraIcon weight="fill" aria-hidden />Join the call</a>}
        {me && !past && me.role !== "organiser" && <Rsvp e={e} me={me} />}
        {data.conflicts.length > 0 && !past && e.status === "confirmed" && (
          <div className="rounded-2xl bg-needs-wash p-3.5 text-needs-ink">
            <p className="flex gap-2 font-semibold"><WarningIcon weight="fill" className="mt-0.5 size-4.5 shrink-0" aria-hidden />Overlaps with another event</p>
            <ul className="mt-1 pl-6.5 text-sm">{data.conflicts.slice(0, 3).map((c) => <li key={c.id}><button type="button" className="text-left underline underline-offset-3" onClick={() => openEvent(c.id)}>{c.title}</button>, {formatRange(c.start_at!, c.end_at!, prefs)}</li>)}</ul>
            <Button size="sm" variant="outline" className="mt-3 ml-6.5" onClick={() => { close(); ask(`${e.title} overlaps with ${data.conflicts[0].title}. Find a better time for ${e.title}`); }}>Ask Tamba to fix it</Button>
          </div>
        )}
        {past && e.status !== "cancelled" && canEdit && <OutcomeMarks e={e} />}
        {e.location && <Line icon={<MapPinIcon />}><a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(e.location)}`} target="_blank" rel="noreferrer" className="underline decoration-input underline-offset-4 hover:decoration-current">{e.location}<ArrowSquareOutIcon className="ml-1 inline size-3.5" aria-label="opens a map" /></a></Line>}
        {e.attendees.length > 0 && <Line icon={<UsersIcon />}><Guests list={e.attendees} /></Line>}
        {e.notes && <Line icon={<NoteIcon />}><p className="whitespace-pre-line text-pretty">{e.notes}</p></Line>}
        {e.rrule && <Line icon={<RepeatIcon />}>{describeRule(e.rrule)}</Line>}
        {e.reminders.length > 0 && <Line icon={<BellIcon />}>{e.reminders.map((r) => `${reminderLabel(r.minutes_before)}${r.channel === "push" ? "" : r.channel === "email" ? ", by email" : ", by phone"}`).join("; ")}</Line>}
        {e.track_id && <TrackLink id={e.track_id} close={close} />}
        <Line icon={<CalendarBlankIcon />}><span>{calendar?.name}</span>{calendar && !calendar.writable && <span className="text-muted-foreground"> (read-only)</span>}</Line>
      </TabsContent>
      <TabsContent value="chat" className="flex min-h-0 flex-col">
        <Conversation eventId={e.id} emptyTitle="Talk about this event" placeholder="Ask about this event…" starters={["What should I prepare?", "Remind me an hour before", "Move this to tomorrow"]} />
      </TabsContent>
      <ScopeDialog open={asking} title="Move to the bin" action="Move to bin" destructive onCancel={() => setAsking(false)} onPick={bin} />
    </Tabs>
  );
}

function TrackLink({ id, close }: { id: string; close: () => void }) {
  const { data } = useTrack(id);
  return data ? <Line icon={<LinkSimpleIcon />}>Part of <Link href={`/tracks/${id}`} onClick={close} className="font-semibold text-primary underline-offset-4 hover:underline">{data.title}</Link></Line> : null;
}

const SAYS = { yes: ["Coming", CheckIcon], maybe: ["Maybe", QuestionIcon], no: ["Can’t come", XIcon], none: ["No answer yet", ClockIcon] } as const;

function Guests({ list }: { list: Attendee[] }) {
  return (
    <ul className="space-y-1">
      {list.map((a) => {
        const [label, I] = SAYS[a.response];
        return (
          <li key={a.email} className="flex items-baseline justify-between gap-3">
            <span className="truncate">{a.is_self ? "You" : a.name ?? a.email}{a.role === "organiser" && <span className="text-muted-foreground"> (organiser)</span>}</span>
            <span className={cn("flex shrink-0 items-center gap-1 text-sm", a.response === "yes" ? "text-sage-ink" : "text-muted-foreground")}><I weight="bold" className="size-3.5" aria-hidden />{label}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Rsvp({ e, me }: { e: CalendarEvent; me: Attendee }) {
  const reply = useReplyToEvent();
  return (
    <div className="flex items-center justify-between gap-3">
      <span>Are you going?</span>
      <div role="group" aria-label="Your answer" className="flex gap-1.5">
        {([["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]] as const).map(([v, label]) => (
          <Button key={v} size="sm" variant={me.response === v ? "secondary" : "outline"} aria-pressed={me.response === v} disabled={reply.isPending} onClick={() => reply.mutate({ id: e.id, response: v })}>{me.response === v && <CheckIcon weight="bold" aria-hidden />}{label}</Button>
        ))}
      </div>
    </div>
  );
}

const OUTCOMES: [Outcome, string][] = [["great", "Great"], ["good", "Good"], ["fine", "Fine"], ["rough", "Rough"], ["missed", "Didn’t happen"]];
function OutcomeMarks({ e }: { e: CalendarEvent }) {
  const patch = usePatchEvent();
  return (
    <div>
      <p className="font-medium">How did it go?</p>
      <div role="group" aria-label="How it went" className="mt-2 flex flex-wrap gap-1.5">
        {OUTCOMES.map(([v, label]) => <Button key={v} size="sm" variant={e.outcome === v ? "secondary" : "outline"} aria-pressed={e.outcome === v} onClick={() => patch.mutate({ id: e.id, patch: { version: e.version, outcome: e.outcome === v ? null : v }, say: e.outcome === v ? "Mark removed" : `Marked as ${label.toLowerCase()}` })}>{label}</Button>)}
      </div>
    </div>
  );
}
