"use client";

import { useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowSquareOutIcon, BinocularsIcon, CaretRightIcon, CheckCircleIcon, CheckIcon, CircleNotchIcon, HandPointingIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Message, MessagePart } from "@/contracts";
import { ThingTile } from "@/components/shared/thing-icon";
import { TrackStateLabel } from "@/components/shared/track-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApprovalById } from "@/features/review/approval-card";
import { useCreateEvent, useEvent, useEvents, useAccount, usePatchTodo, usePrefs, useTodos, useTrack, useWatchers, useCalendars } from "@/lib/api/hooks";
import { capitalise, dayStart, formatDateOnly, formatRange, formatTime, relativeDateOnly, relativeDay, shiftDay, utcToLocal } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const box = "block w-full rounded-2xl border bg-card p-3 text-left";

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("space-y-2 leading-relaxed text-pretty break-words [&_a]:text-primary [&_a]:underline [&_li]:ml-5 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}

export function Part({ part, message, send }: { part: MessagePart; message: Message; send: (text: string, answers?: string) => void }) {
  switch (part.type) {
    case "text": return <Markdown text={part.text} />;
    // eslint-disable-next-line @next/next/no-img-element -- a local data address, nothing to optimise
    case "image": return <img src={part.url} alt={part.name} className="max-h-64 max-w-full rounded-2xl border object-contain" />;
    case "step": return <Step part={part} />;
    case "event": return <EventPart id={part.event_id} title={part.title} />;
    case "todo": return <TodoPart id={part.todo_id} title={part.title} />;
    case "track": return <TrackPart id={part.track_id} title={part.title} />;
    case "watcher": return <WatcherPart id={part.watcher_id} title={part.title} />;
    case "approval": return <ApprovalById id={part.approval_id} />;
    case "question": return <Question part={part} onAnswer={(t) => send(t, message.id)} />;
    case "slots": return <Slots part={part} />;
    case "agenda": return <Agenda date={part.date} ids={part.event_ids} />;
    case "handoff":
      return (
        <div className={cn(box, "flex gap-3")}>
          <HandPointingIcon weight="duotone" className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="font-semibold">{part.title}</p>
            <p className="text-sm text-pretty text-muted-foreground">{part.detail}</p>
            {part.url && <a href={part.url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "sm", variant: "outline" }), "mt-2.5")}>{part.url_label ?? "Open"}<ArrowSquareOutIcon aria-hidden /></a>}
          </div>
        </div>
      );
    case "suggestions": return null; // shown under the newest message only
  }
}

function Step({ part }: { part: Extract<MessagePart, { type: "step" }> }) {
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      {part.state === "running" ? <CircleNotchIcon className="size-4 animate-spin" aria-hidden /> : part.state === "failed" ? <WarningCircleIcon weight="fill" className="size-4 text-destructive" aria-hidden /> : <CheckCircleIcon weight="fill" className="size-4 text-sage" aria-hidden />}
      {part.label}
      {part.state === "failed" && <span className="sr-only">(failed)</span>}
    </p>
  );
}

const Gone = ({ title }: { title: string }) => <p className="rounded-2xl border border-dashed px-3 py-2.5 text-sm text-muted-foreground">{title} is no longer here.</p>;

function EventPart({ id, title }: { id: string; title: string }) {
  const { data, isPending, isError } = useEvent(id);
  const { data: calendars } = useCalendars();
  const prefs = usePrefs();
  const open = useUi((s) => s.openEvent);
  if (isPending) return <Skeleton className="h-16 rounded-2xl" />;
  if (isError || data.event.deleted_at) return <Gone title={title} />;
  const e = data.event;
  const color = e.color ?? calendars?.find((c) => c.id === e.calendar_id)?.color ?? "berry";
  return (
    <button type="button" onClick={() => open(e.id)} className={cn(box, "flex items-center gap-3 transition-colors hover:bg-muted")}>
      <ThingTile name={e.icon} color={color} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{e.title}</span>
        <span className="tnum block text-sm text-muted-foreground">
          {e.all_day ? `${capitalise(relativeDateOnly(e.start_date!, prefs.time_zone))}, all day` : `${capitalise(relativeDay(e.start_at!, prefs.time_zone))}, ${formatRange(e.start_at!, e.end_at!, prefs)}`}
        </span>
      </span>
      <CaretRightIcon className="size-4 text-muted-foreground" aria-hidden />
    </button>
  );
}

function TodoPart({ id, title }: { id: string; title: string }) {
  const { data } = useTodos();
  const patch = usePatchTodo();
  const { time_zone } = usePrefs();
  const t = data?.find((x) => x.id === id);
  if (!data) return <Skeleton className="h-12 rounded-2xl" />;
  if (!t) return <Gone title={title} />;
  return (
    <label className={cn(box, "flex cursor-pointer items-center gap-3")}>
      <input type="checkbox" className="size-5" checked={!!t.done_at} onChange={(e) => patch.mutate({ id, done_at: e.target.checked ? new Date().toISOString() : null })} />
      <span className={cn("min-w-0 flex-1 font-semibold", t.done_at && "text-muted-foreground line-through")}>{t.title}</span>
      {t.due_date && <span className="text-sm text-muted-foreground">{capitalise(relativeDateOnly(t.due_date, time_zone))}</span>}
    </label>
  );
}

function TrackPart({ id, title }: { id: string; title: string }) {
  const { data: t, isPending } = useTrack(id);
  if (isPending) return <Skeleton className="h-16 rounded-2xl" />;
  if (!t) return <Gone title={title} />;
  return (
    <Link href={`/tracks/${id}`} className={cn(box, "flex items-center gap-3 transition-colors hover:bg-muted")}>
      <ThingTile name={t.icon} color={t.color} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{t.title}</span>
        <span className="line-clamp-1 text-sm text-muted-foreground">{t.status_line}</span>
      </span>
      <TrackStateLabel state={t.state} className="max-sm:hidden" />
    </Link>
  );
}

function WatcherPart({ id, title }: { id: string; title: string }) {
  const { data } = useWatchers();
  const prefs = usePrefs();
  const w = data?.find((x) => x.id === id);
  if (!data) return <Skeleton className="h-16 rounded-2xl" />;
  if (!w) return <Gone title={title} />;
  return (
    <Link href="/watchers" className={cn(box, "flex items-center gap-3 transition-colors hover:bg-muted")}>
      <span className="grid size-10 place-items-center rounded-xl bg-sage-wash text-sage-ink"><BinocularsIcon weight="duotone" className="size-5.5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{w.title}</span>
        <span className="tnum block text-sm text-muted-foreground">{w.last_result?.value ?? "First check soon"}{w.next_run_at && `, next check ${relativeDay(w.next_run_at, prefs.time_zone)} at ${formatTime(w.next_run_at, prefs)}`}</span>
      </span>
    </Link>
  );
}

function Question({ part, onAnswer }: { part: Extract<MessagePart, { type: "question" }>; onAnswer: (t: string) => void }) {
  const [own, setOwn] = useState("");
  const answered = part.answer !== null;
  return (
    <fieldset disabled={answered} className={box}>
      <legend className="sr-only">{part.question}</legend>
      <p className="font-semibold" aria-hidden>{part.question}</p>
      <div className="mt-2.5 space-y-1.5">
        {part.options.map((o) => {
          const picked = part.answer === o.label;
          return (
            <button
              key={o.label} type="button" onClick={() => onAnswer(o.label)} aria-pressed={answered ? picked : undefined}
              className={cn("flex min-h-10 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors enabled:hover:border-primary enabled:hover:bg-accent", picked ? "border-primary bg-berry-wash text-berry-ink" : answered && "opacity-55")}
            >
              <span className="flex-1 font-medium">{o.label}{o.detail && <span className="block text-sm font-normal text-muted-foreground">{o.detail}</span>}</span>
              {picked && <CheckIcon weight="bold" className="size-4" aria-hidden />}
            </button>
          );
        })}
        {part.allow_text && !answered && (
          <form className="flex gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); if (own.trim()) onAnswer(own.trim()); }}>
            <Input aria-label="Your own answer" name="answer" autoComplete="off" placeholder="Or write your own…" value={own} onChange={(e) => setOwn(e.target.value)} />
            <Button type="submit" variant="outline" className="h-10" disabled={!own.trim()}>Answer</Button>
          </form>
        )}
        {answered && !part.options.some((o) => o.label === part.answer) && <p className="rounded-xl bg-berry-wash px-3 py-2 text-berry-ink">{part.answer}</p>}
      </div>
    </fieldset>
  );
}

function Slots({ part }: { part: Extract<MessagePart, { type: "slots" }> }) {
  const prefs = usePrefs();
  const { data: account } = useAccount();
  const create = useCreateEvent();
  const openEvent = useUi((s) => s.openEvent);
  const [done, setDone] = useState<{ start: string; id: string } | null>(null);
  return (
    <div className={box}>
      <p className="font-semibold">{part.title}</p>
      <div className="mt-2.5 space-y-1.5">
        {part.slots.map((s) => {
          const mine = done?.start === s.start_at;
          return (
            <div key={s.start_at} className={cn("flex items-center gap-3 rounded-xl bg-muted py-1.5 pr-1.5 pl-3", done && !mine && "opacity-55")}>
              <span className="tnum flex-1">{capitalise(relativeDay(s.start_at, prefs.time_zone))}, {formatRange(s.start_at, s.end_at, prefs)}</span>
              {mine ? (
                <Button size="sm" variant="ghost" onClick={() => openEvent(done.id)}>Open event</Button>
              ) : (
                <Button
                  size="sm" variant="outline" disabled={!!done || create.isPending || !account}
                  onClick={() => create.mutate(
                    { title: part.title, calendar_id: account!.default_calendar_id, all_day: false, start: utcToLocal(s.start_at, prefs.time_zone), end: utcToLocal(s.end_at, prefs.time_zone), time_zone: prefs.time_zone },
                    { onSuccess: (r) => setDone({ start: s.start_at, id: r.event.id }) },
                  )}
                >Add</Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Agenda({ date, ids }: { date: string; ids: string[] }) {
  const prefs = usePrefs();
  const from = dayStart(date, prefs.time_zone);
  const { data } = useEvents(from, dayStart(shiftDay(date, 1), prefs.time_zone));
  const open = useUi((s) => s.openEvent);
  const list = data?.filter((e) => ids.includes(e.id)) ?? [];
  return (
    <div className={box}>
      <p className="px-1 font-semibold">{formatDateOnly(date, "long")}</p>
      {!data ? <Skeleton className="mt-2 h-20" /> : (
        <ul className="mt-1.5">
          {list.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => open(e.id)} className="flex w-full gap-3 rounded-lg px-1 py-1.5 text-left hover:bg-muted">
                <span className="tnum w-14 shrink-0 text-muted-foreground">{e.all_day ? "All day" : formatTime(e.start_at!, prefs)}</span>
                <span className="min-w-0 truncate">{e.title}</span>
              </button>
            </li>
          ))}
          {!list.length && <li className="px-1 py-1.5 text-muted-foreground">Nothing planned.</li>}
        </ul>
      )}
    </div>
  );
}
