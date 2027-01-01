"use client";

import { useMemo, useState } from "react";
import { CopyIcon, MoonIcon, SoccerBallIcon, StarFourIcon, TennisBallIcon, TrashIcon, BankIcon, FilmSlateIcon, GraduationCapIcon, type Icon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { EmptyState, RowsSkeleton } from "@/components/shared/states";
import { ThingTile } from "@/components/shared/thing-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errorText, useBin, useCalendars, useErase, useEvents, usePrefs, useRestore, useSubscribe, useSubscriptions } from "@/lib/api/hooks";
import { capitalise, dayDiff, dayKey, dayStart, formatDateOnly, formatMinutes, formatTime, shiftDay, todayKey } from "@/lib/time";
import { tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { isBusy } from "./event-utils";

interface P { open: boolean; onOpenChange: (o: boolean) => void }

export function BinDialog({ open, onOpenChange }: P) {
  const { data } = useBin();
  const { time_zone } = usePrefs();
  const restore = useRestore();
  const erase = useErase();
  const [sure, setSure] = useState<string | null>(null);
  const rows = [
    ...(data?.events.map((e) => ({ kind: "events" as const, id: e.id, title: e.title, icon: e.icon, color: e.color ?? ("berry" as const), at: e.deleted_at! })) ?? []),
    ...(data?.tracks.map((t) => ({ kind: "tracks" as const, id: t.id, title: t.title, icon: t.icon, color: t.color, at: t.deleted_at! })) ?? []),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Bin</DialogTitle><DialogDescription>Events and tracks stay here for 30 days.</DialogDescription></DialogHeader>
        {!data ? <RowsSkeleton rows={2} /> : !rows.length ? <EmptyState title="The bin is empty" className="py-4" /> : (
          <ul className="-mx-2 divide-y">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-2 py-2.5">
                <ThingTile name={r.icon} color={r.color} size="sm" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.title}</span><span className="text-sm text-muted-foreground">{r.kind === "tracks" ? "Track, " : ""}{30 + dayDiff(r.at, time_zone)} days left</span></span>
                <Button size="sm" variant="outline" onClick={() => restore.mutate({ kind: r.kind, id: r.id }, { onSuccess: () => toast(`${r.title} is back`) })}>Put back</Button>
                {sure === r.id ? <Button size="sm" variant="destructive" onClick={() => erase.mutate({ kind: r.kind, id: r.id })}>Delete for good</Button> : <Button size="icon-sm" variant="ghost" aria-label={`Delete ${r.title} for good`} onClick={() => setSure(r.id)}><TrashIcon /></Button>}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

const SUB_ICONS: Record<string, Icon> = { moon: MoonIcon, meteors: StarFourIcon, school: GraduationCapIcon, bins: TrashIcon, football: SoccerBallIcon, tennis: TennisBallIcon, film: FilmSlateIcon, museums: BankIcon };

export function FollowDialog({ open, onOpenChange }: P) {
  const { data: list } = useSubscriptions(open);
  const { data: calendars } = useCalendars();
  const sub = useSubscribe();
  const [url, setUrl] = useState("");
  const [quiet, setQuiet] = useState(true);
  const follow = (name: string, address: string) => sub.mutate({ name, url: address, ignore_alerts: quiet }, { onSuccess: () => { toast(`Following ${name}`); setUrl(""); } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Follow a calendar</DialogTitle><DialogDescription>It shows beside your own events and updates by itself. You can’t edit it.</DialogDescription></DialogHeader>
        {!list ? <RowsSkeleton rows={3} /> : (
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {list.map((s) => {
              const on = calendars?.some((c) => c.kind === "ics" && c.name === s.name);
              const I = SUB_ICONS[s.key] ?? StarFourIcon;
              return (
                <li key={s.key} className="flex items-center gap-3 border-b py-2.5">
                  <I weight="duotone" className="size-7 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block leading-tight font-medium">{s.name}</span><span className="text-sm text-muted-foreground">{s.summary}</span></span>
                  <Button size="sm" variant={on ? "ghost" : "outline"} disabled={on || sub.isPending} onClick={() => follow(s.name, s.url)}>{on ? "Following" : "Follow"}</Button>
                </li>
              );
            })}
          </ul>
        )}
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); let name = "Calendar"; try { name = new URL(url.replace(/^webcal/, "https")).hostname.replace(/^www\./, ""); } catch { /* the server explains what is wrong */ } follow(name, url.trim()); }}>
          <label className="block space-y-1.5"><span className="font-medium">Or paste a calendar address</span>
            <span className="flex gap-2"><Input name="address" type="url" autoComplete="off" spellCheck={false} placeholder="https://example.com/calendar.ics" value={url} onChange={(e) => { setUrl(e.target.value); sub.reset(); }} /><Button type="submit" className="h-10" disabled={!url.trim() || sub.isPending}>Follow</Button></span>
          </label>
          {sub.error && <p role="alert" className="text-sm text-destructive">{errorText(sub.error)}</p>}
        </form>
        <label className="flex items-center gap-2.5"><Switch checked={quiet} onCheckedChange={setQuiet} /> Ignore reminders from it</label>
      </DialogContent>
    </Dialog>
  );
}

/** A look back at the past seven days. */
export function RecapDialog({ open, onOpenChange }: P) {
  const prefs = usePrefs();
  const tz = prefs.time_zone;
  const { data: calendars } = useCalendars();
  const today = todayKey(tz);
  const { data } = useEvents(open ? dayStart(shiftDay(today, -7), tz) : null, open ? dayStart(today, tz) : null);
  const s = useMemo(() => {
    const timed = (data ?? []).filter(isBusy);
    const mins = (e: (typeof timed)[number]) => (Date.parse(e.end_at!) - Date.parse(e.start_at!)) / 60_000;
    const per = (calendars ?? []).map((c) => ({ c, m: timed.filter((e) => e.calendar_id === c.id).reduce((n, e) => n + mins(e), 0) })).filter((x) => x.m > 0).sort((a, b) => b.m - a.m);
    const people = new Map<string, number>();
    for (const e of timed) for (const a of e.attendees) if (!a.is_self) people.set(a.name ?? a.email, (people.get(a.name ?? a.email) ?? 0) + 1);
    const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 7)).map((d) => ({ d, m: timed.filter((e) => dayKey(e.start_at!, tz) === d).reduce((n, e) => n + mins(e), 0) }));
    return { total: timed.reduce((n, e) => n + mins(e), 0), count: timed.length, per, top: [...people].sort((a, b) => b[1] - a[1])[0], busiest: [...days].sort((a, b) => b.m - a.m)[0], good: timed.filter((e) => e.outcome === "great") };
  }, [data, calendars, today, tz]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Your last seven days</DialogTitle><DialogDescription>{formatDateOnly(shiftDay(today, -7))} to {formatDateOnly(shiftDay(today, -1))}</DialogDescription></DialogHeader>
        {!data ? <RowsSkeleton /> : (
          <div className="space-y-5">
            <p className="text-lg text-pretty">You spent <strong className="tnum">{formatMinutes(Math.round(s.total))}</strong> in {s.count} events{s.busiest?.m ? `. ${capitalise(formatDateOnly(s.busiest.d, "long").split(" ")[0])} was the fullest day` : ""}{s.top ? `, and you saw ${s.top[0]} the most` : ""}.</p>
            <ul className="space-y-2.5">
              {s.per.map(({ c, m }) => (
                <li key={c.id} style={tone(c.color)} className="grid grid-cols-[6rem_1fr_5rem] items-center gap-3">
                  <span className="truncate">{c.name}</span>
                  <span className="h-3 rounded-full bg-muted"><span className="tone-dot block h-full rounded-full" style={{ width: `${(m / s.per[0].m) * 100}%` }} /></span>
                  <span className="tnum text-right text-sm text-muted-foreground">{formatMinutes(Math.round(m))}</span>
                </li>
              ))}
            </ul>
            {s.good.length > 0 && <p className="text-pretty text-muted-foreground">You marked {s.good.map((e) => e.title).join(" and ")} as great. Worth doing again?</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Shares a month as plain text, with names hidden unless asked for. */
export function ShareDialog({ open, onOpenChange, month }: P & { month: string }) {
  const prefs = usePrefs();
  const tz = prefs.time_zone;
  const { data: calendars } = useCalendars();
  const [names, setNames] = useState(false);
  const first = `${month.slice(0, 7)}-01`;
  const next = shiftDay(`${month.slice(0, 7)}-28`, 5).slice(0, 7) + "-01";
  const { data } = useEvents(open ? dayStart(first, tz) : null, open ? dayStart(next, tz) : null);
  const text = useMemo(() => {
    const days = new Map<string, string[]>();
    for (const e of data ?? []) {
      if (!calendars?.find((c) => c.id === e.calendar_id)?.visible || e.status !== "confirmed") continue;
      const day = e.all_day ? e.start_date! : dayKey(e.start_at!, tz);
      const line = `${e.all_day ? "all day" : `${formatTime(e.start_at!, prefs)}–${formatTime(e.end_at!, prefs)}`}${names ? ` ${e.title}` : ""}`;
      days.set(day, [...(days.get(day) ?? []), line]);
    }
    return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([d, l]) => `${formatDateOnly(d)}: ${l.join(", ")}`).join("\n");
  }, [data, calendars, names, prefs, tz]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Share {new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(`${first}T00:00Z`))}</DialogTitle><DialogDescription>A plain list of when you’re busy, ready to paste into a message.</DialogDescription></DialogHeader>
        <label className="flex items-center gap-2.5"><Switch checked={names} onCheckedChange={setNames} /> Show event names</label>
        <Textarea readOnly aria-label="What will be shared" rows={10} className={cn("tnum text-sm")} value={text || "Nothing planned this month."} />
        <Button onClick={() => void navigator.clipboard.writeText(text).then(() => toast("Copied. Paste it anywhere."))}><CopyIcon aria-hidden />Copy</Button>
      </DialogContent>
    </Dialog>
  );
}
