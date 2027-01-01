"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircleIcon, PauseCircleIcon, PlayIcon, PauseIcon, TrashIcon, WarningCircleIcon, ArrowsClockwiseIcon, EyeIcon, type Icon } from "@phosphor-icons/react";
import type { Watcher } from "@/contracts";
import { TrendLine } from "@/components/shared/mini-charts";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { ThingIcon } from "@/components/shared/thing-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCheckWatcher, useDeleteWatcher, usePatchWatcher, usePrefs, useTracks, useWatchers } from "@/lib/api/hooks";
import { capitalise, formatMinutes, relativeDateTime, timeAgo } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const STATE: Record<Watcher["state"], { label: string; icon: Icon; tone: string }> = {
  matched: { label: "Found it", icon: CheckCircleIcon, tone: "bg-needs-wash text-needs-ink" },
  on: { label: "Watching", icon: EyeIcon, tone: "bg-sage-wash text-sage-ink" },
  failing: { label: "Can’t check", icon: WarningCircleIcon, tone: "bg-berry-wash text-berry-ink" },
  paused: { label: "Paused", icon: PauseCircleIcon, tone: "bg-muted text-muted-foreground" },
};
const ORDER = ["matched", "failing", "on", "paused"];

export function WatchersScreen() {
  const { data, error, refetch } = useWatchers();
  const ask = useUi((s) => s.ask);
  const [text, setText] = useState("");
  return (
    <Screen title="Watchers" lead="Tamba looks at a page or a price on a schedule and tells you when something changes. It never buys or books." width="max-w-5xl">
      <form className="mb-8 flex max-w-2xl gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { ask(`Watch ${text.trim()}`); setText(""); } }}>
        <Input name="watch" autoComplete="off" aria-label="What should Tamba watch?" placeholder="Concert tickets, a price, a waiting list…" value={text} onChange={(e) => setText(e.target.value)} className="h-11" />
        <Button type="submit" size="lg" disabled={!text.trim()}>Watch this</Button>
      </form>
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton /> : !data.length ? <EmptyState mood="idle" title="Nothing being watched">Name a price or a page above and Tamba will keep an eye on it.</EmptyState> : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">{[...data].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((w) => <WatcherCard key={w.id} w={w} />)}</ul>
      )}
    </Screen>
  );
}

function WatcherCard({ w }: { w: Watcher }) {
  const prefs = usePrefs();
  const check = useCheckWatcher();
  const patch = usePatchWatcher();
  const remove = useDeleteWatcher();
  const { data: tracks } = useTracks();
  const track = tracks?.find((t) => t.id === w.track_id);
  const s = STATE[w.state];
  return (
    <li className="rounded-2xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-primary"><ThingIcon name={w.icon} className="size-5.5" /></span>
        <div className="min-w-0 flex-1"><h2 className="text-lg leading-snug">{w.title}</h2><p className="text-sm text-pretty text-muted-foreground">{w.condition}</p></div>
        <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full pr-2.5 pl-1.5 text-xs font-semibold", s.tone)}><s.icon weight="fill" className="size-4" aria-hidden />{s.label}</span>
      </div>
      {w.last_result && <p className="mt-4"><span className="tnum font-heading text-2xl">{w.last_result.value}</span> <span className="text-muted-foreground">{w.last_result.note}</span></p>}
      {w.history.length > 1 && w.unit && <div className="mt-3"><TrendLine points={w.history} target={w.target} unit={w.unit} label={w.title} /></div>}
      {w.error && <p className="mt-3 rounded-xl bg-berry-wash px-3 py-2 text-sm text-berry-ink">{w.error}</p>}
      <dl className="tnum mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-2"><dt className="inline text-muted-foreground">Source: </dt><dd className="inline">{w.source}</dd></div>
        <div><dt className="text-muted-foreground">Last check</dt><dd>{w.last_run_at ? capitalise(timeAgo(w.last_run_at, prefs)) : "Not yet"}</dd></div>
        <div><dt className="text-muted-foreground">Next check</dt><dd>{w.next_run_at ? capitalise(relativeDateTime(w.next_run_at, prefs)) : "None planned"}{w.next_run_at && <span className="text-muted-foreground">, every {formatMinutes(w.every_minutes)}</span>}</dd></div>
        {track && <div className="col-span-2"><dt className="inline text-muted-foreground">Part of </dt><dd className="inline"><Link href={`/tracks/${track.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">{track.title}</Link></dd></div>}
      </dl>
      <div className="mt-4 flex items-center gap-1.5">
        {w.state === "matched" || w.state === "paused"
          ? <Button size="sm" variant="outline" disabled={patch.isPending} onClick={() => patch.mutate({ id: w.id, state: "on" })}><PlayIcon weight="fill" aria-hidden />{w.state === "matched" ? "Keep watching" : "Resume"}</Button>
          : <><Button size="sm" variant="outline" disabled={check.isPending} onClick={() => check.mutate(w.id)}><ArrowsClockwiseIcon aria-hidden className={cn(check.isPending && "animate-spin")} />{check.isPending ? "Checking…" : "Check now"}</Button><Button size="sm" variant="ghost" disabled={patch.isPending} onClick={() => patch.mutate({ id: w.id, state: "paused" })}><PauseIcon weight="fill" aria-hidden />Pause</Button></>}
        <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label={`Stop watching ${w.title}`} onClick={() => remove.mutate({ id: w.id, title: w.title })}><TrashIcon /></Button>
      </div>
    </li>
  );
}
