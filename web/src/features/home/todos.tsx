"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Todo } from "@/contracts";
import { DateField } from "@/components/shared/date-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCreateTodo, useDeleteTodo, usePatchTodo, usePrefs, useTodos, useTracks } from "@/lib/api/hooks";
import { parseEventPhrase } from "@/lib/parse/event-phrase";
import { capitalise, relativeDateOnly, todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Small jobs. Typing "call the bank tomorrow" sets the date as well. */
export function Todos({ trackId, limit = 6 }: { trackId?: string; limit?: number }) {
  const { data } = useTodos();
  const create = useCreateTodo();
  const { time_zone } = usePrefs();
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const today = todayKey(time_zone);
  const mine = (data ?? []).filter((t) => !trackId || t.track_id === trackId);
  const open = mine.filter((t) => !t.done_at);
  const done = mine.filter((t) => t.done_at && t.done_at.slice(0, 10) >= today);
  const list = all ? [...open, ...done] : open.slice(0, limit);
  return (
    <div>
      <ul>{list.map((t) => <Row key={t.id} t={t} today={today} showTrack={!trackId} />)}</ul>
      {data && !open.length && <p className="py-2 text-muted-foreground">Nothing left to do{done.length > 0 && ". Nice work"}.</p>}
      <form
        className="mt-1 flex items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          const p = parseEventPhrase(text, time_zone);
          create.mutate({ title: p.has_date && p.title ? p.title : text.trim(), due_date: p.has_date && p.start ? p.start.slice(0, 10) : null, track_id: trackId ?? null });
          setText("");
        }}
      >
        <PlusIcon className="ml-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <Input name="todo" autoComplete="off" aria-label="Add a to-do" placeholder="Add a to-do, like “call the bank tomorrow”" value={text} onChange={(e) => setText(e.target.value)} className="border-transparent bg-transparent px-0 focus-visible:px-3" />
      </form>
      {(open.length > limit || done.length > 0) && <Button variant="ghost" size="sm" className="mt-1 -ml-3" onClick={() => setAll(!all)}>{all ? "Show less" : open.length > limit ? `Show all ${open.length + done.length}` : `Show ${done.length} done`}</Button>}
    </div>
  );
}

function Row({ t, today, showTrack }: { t: Todo; today: string; showTrack: boolean }) {
  const patch = usePatchTodo();
  const remove = useDeleteTodo();
  const { time_zone } = usePrefs();
  const { data: tracks } = useTracks();
  const track = showTrack && t.track_id ? tracks?.find((x) => x.id === t.track_id) : undefined;
  const late = t.due_date !== null && t.due_date < today && !t.done_at;
  return (
    <li className="group/todo flex min-h-11 items-center gap-3">
      <button
        type="button" role="checkbox" aria-checked={!!t.done_at} aria-label={t.title}
        onClick={() => patch.mutate({ id: t.id, done_at: t.done_at ? null : new Date().toISOString() })}
        className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors", t.done_at ? "border-sage bg-sage text-white" : "border-input hover:border-sage")}
      >{t.done_at && <CheckIcon weight="bold" className="size-3.5" aria-hidden />}</button>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate", t.done_at && "text-muted-foreground line-through")}>{t.title}</span>
        {track && <Link href={`/tracks/${track.id}`} className="block truncate text-sm text-muted-foreground underline-offset-4 hover:underline">{track.title}</Link>}
      </span>
      {t.due_date && <span className={cn("shrink-0 text-sm group-focus-within/todo:hidden group-hover/todo:hidden", late ? "font-semibold text-destructive" : "text-muted-foreground")}>{late ? "Overdue, " : ""}{late ? relativeDateOnly(t.due_date, time_zone) : capitalise(relativeDateOnly(t.due_date, time_zone))}</span>}
      <span className="hidden items-center gap-1 group-focus-within/todo:flex group-hover/todo:flex">
        <DateField label="Due" value={t.due_date} onChange={(due_date) => patch.mutate({ id: t.id, due_date })} clearable className="h-8 px-2.5 text-sm" />
        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${t.title}`} onClick={() => remove.mutate({ id: t.id, title: t.title })}><TrashIcon /></Button>
      </span>
    </li>
  );
}
