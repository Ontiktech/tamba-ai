"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon, DesktopIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Account, AccountPatch, Personality } from "@/contracts";
import { Tamba } from "@/components/mascot/tamba";
import { TimeField } from "@/components/shared/date-time";
import { DayBars } from "@/components/shared/mini-charts";
import { Screen } from "@/components/shared/screen";
import { Segmented } from "@/components/shared/segmented";
import { ErrorState, RowsSkeleton } from "@/components/shared/states";
import { ZoneField } from "@/components/shared/zone-field";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAccount, useCalendars, usePatchAccount, useResetDemo, useTracks, useUsage } from "@/lib/api/hooks";
import { useNow } from "@/features/shell/providers";
import { browserZone, formatTime, relativeDateTime, timeAgo, zoneName } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { Group, Row, SavedText, SwitchRow } from "./parts";

const TABS = [
  ["profile", "You"], ["preferences", "Time and display"], ["personality", "Tamba"], ["notifications", "Notifications"], ["plan", "Plan"], ["usage", "Usage"], ["demo", "Demo"],
] as const;
type Tab = (typeof TABS)[number][0];
const DEMO = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

interface PaneProps { a: Account; save: (p: AccountPatch) => void }
const PANES: Record<Tab, (p: PaneProps) => React.ReactNode> = { profile: Profile, preferences: Preferences, personality: TambaPane, notifications: Notifications, plan: Plan, usage: UsagePane, demo: Demo };

export function SettingsScreen() {
  const asked = useSearchParams().get("tab");
  const tabs = TABS.filter(([k]) => k !== "demo" || DEMO);
  const tab = tabs.find(([k]) => k === asked)?.[0] ?? "profile";
  const { data, error, refetch } = useAccount();
  const patch = usePatchAccount();
  const Pane = PANES[tab];
  return (
    <Screen title="Settings" width="max-w-5xl">
      <div className="grid gap-x-12 gap-y-6 md:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Settings" className="max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1">
          <ul className="flex gap-1 md:sticky md:top-0 md:flex-col">
            {tabs.map(([k, name]) => (
              <li key={k}><Link href={`/settings?tab=${k}`} replace scroll={false} aria-current={k === tab ? "page" : undefined} className={cn("flex h-9 items-center rounded-full px-3.5 font-medium whitespace-nowrap transition-colors pointer-coarse:h-11", k === tab ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>{name}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 max-w-2xl">{error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton rows={6} /> : <Pane key={tab} a={data} save={(p) => patch.mutate(p)} />}</div>
      </div>
    </Screen>
  );
}

function Profile({ a, save }: PaneProps) {
  const need = (v: string) => (v ? null : "This can’t be empty.");
  return (
    <>
      <Group title="You">
        <Row label="Name" hint="On invitations and your booking pages."><SavedText name="name" autoComplete="name" label="Name" value={a.name} check={need} onSave={(name) => save({ name })} /></Row>
        <Row label="What Tamba calls you"><SavedText name="nickname" autoComplete="nickname" label="What Tamba calls you" value={a.call_me} check={need} onSave={(call_me) => save({ call_me })} /></Row>
        <Row label="Email" hint="From the account you sign in with."><p className="text-muted-foreground">{a.email}</p></Row>
      </Group>
      <Group title="Phone" lead="For reminders you can’t miss. This demo saves the number but never calls or texts it.">
        <Row label="Number"><SavedText name="tel" type="tel" inputMode="tel" autoComplete="tel" label="Phone number" placeholder="+44 7700 900123" value={a.phone ?? ""} check={(v) => (!v || /^\+\d[\d\s]{7,17}$/.test(v) ? null : "Start with + and the country code, like +44.")} onSave={(v) => save({ phone: v || null, phone_verified: false })} /></Row>
      </Group>
      <Group title="Your information">
        <Row label="What Tamba remembers" hint="Every fact, its source, and a way to remove it."><Button variant="outline" nativeButton={false} render={<Link href="/memory" />}>Open memory</Button></Row>
        <Row label="Connected apps" hint="What each app may read and change."><Button variant="outline" nativeButton={false} render={<Link href="/connections" />}>Open apps</Button></Row>
      </Group>
    </>
  );
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function Preferences({ a, save }: PaneProps) {
  const { theme, setTheme } = useTheme();
  const { data: calendars } = useCalendars();
  const mine = (calendars ?? []).filter((c) => c.writable).map((c) => ({ value: c.id, label: c.name }));
  const starts = [1, 6, 0].map((d) => ({ value: String(d), label: DAYS[d] }));
  const here = browserZone();
  const now = useNow();
  return (
    <>
      <Group title="Time">
        <Row label="Time zone" hint={here !== a.time_zone ? <>This computer is set to {zoneName(here)}. <button type="button" className="font-medium text-primary underline underline-offset-4" onClick={() => save({ time_zone: here })}>Use that</button></> : `It’s ${formatTime(now, a)} there now.`}><ZoneField value={a.time_zone} hour_24={a.hour_24} onChange={(time_zone) => save({ time_zone })} className="w-full sm:w-72" /></Row>
        <Row label="Clock"><Segmented label="Clock" value={a.hour_24 ? "24" : "12"} onChange={(v) => save({ hour_24: v === "24" })} options={[{ value: "24", label: "17:30" }, { value: "12", label: "5:30 pm" }]} /></Row>
        <Row label="Week starts on">
          <Select items={starts} value={String(a.week_start)} onValueChange={(v) => v && save({ week_start: Number(v) })}><SelectTrigger aria-label="Week starts on" className="w-44"><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}>{starts.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
        </Row>
        <Row label="Working hours" hint="Tamba offers free time inside these hours."><div className="flex items-center gap-2"><TimeField label="Work starts" value={a.working_hours.start} onChange={(start) => (start < a.working_hours.end ? save({ working_hours: { ...a.working_hours, start } }) : toast.error("Work has to start before it ends."))} /><span>to</span><TimeField label="Work ends" value={a.working_hours.end} onChange={(end) => (end > a.working_hours.start ? save({ working_hours: { ...a.working_hours, end } }) : toast.error("Work has to end after it starts."))} /></div></Row>
        <Row label="New events go to">
          <Select items={mine} value={a.default_calendar_id} onValueChange={(v) => v && save({ default_calendar_id: v })}><SelectTrigger aria-label="Calendar for new events" className="w-44"><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}>{mine.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
        </Row>
      </Group>
      <Group title="Display">
        <Row label="Theme"><Segmented label="Theme" value={theme ?? "system"} onChange={setTheme} options={[{ value: "light", label: <><SunIcon aria-hidden />Light</> }, { value: "dark", label: <><MoonIcon aria-hidden />Dark</> }, { value: "system", label: <><DesktopIcon aria-hidden />Automatic</> }]} /></Row>
        <Row label="Units" hint="For distances and weather in Tamba’s answers."><Segmented label="Units" value={a.units} onChange={(units) => save({ units })} options={[{ value: "metric", label: "km, °C" }, { value: "imperial", label: "miles, °F" }]} /></Row>
        <Row label="Keyboard shortcuts"><Button variant="outline" onClick={() => useUi.getState().setHelpOpen(true)}>Show all</Button></Row>
      </Group>
    </>
  );
}

const STYLES: { key: Personality; name: string; line: string }[] = [
  { key: "warm", name: "Warm", line: "Lovely, that’s in for Thursday at 15:00. You’ll have half an hour to get there." },
  { key: "brief", name: "Brief", line: "Added. Thursday, 15:00." },
  { key: "cheerful", name: "Cheerful", line: "Done! Thursday at 15:00 is all yours. This one will be fun!" },
  { key: "calm", name: "Calm", line: "That’s on Thursday at 15:00. Nothing else needs you today." },
  { key: "coach", name: "Coach", line: "Booked for Thursday at 15:00. What would make that hour a good one?" },
  { key: "dry", name: "Dry", line: "Thursday, 15:00. I’ve told your other plans the news. They took it well." },
];
function TambaPane({ a, save }: PaneProps) {
  const style = STYLES.find((s) => s.key === a.personality)!;
  const [spoke, setSpoke] = useState(0);
  return (
    <>
      <div className="mb-8 flex items-end gap-2">
        <Tamba mood={spoke ? "happy" : "idle"} still={!a.animate_assistant} className="w-28 shrink-0 sm:w-32" />
        <p key={spoke} aria-live="polite" className="mb-6 rounded-3xl rounded-bl-md bg-berry-wash px-4 py-3 text-pretty text-berry-ink motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-2">{style.line}</p>
      </div>
      <Group title="How Tamba talks" lead="This changes the tone. It never changes what Tamba may do.">
        <div className="py-4"><Segmented label="How Tamba talks" value={a.personality} onChange={(personality) => { save({ personality }); setSpoke((n) => n + 1); }} options={STYLES.map((s) => ({ value: s.key, label: s.name }))} className="rounded-3xl" /></div>
      </Group>
      <Group title="Presence">
        <SwitchRow label="Let Tamba move" hint="Blinking, thinking and waving. It also stops when your device asks for less motion." checked={a.animate_assistant} onChange={(animate_assistant) => save({ animate_assistant })} />
        <SwitchRow label="Use memory in replies" hint="When this is off, Tamba doesn’t use what it remembers or learn anything new." checked={a.personalisation} onChange={(personalisation) => save({ personalisation })} />
      </Group>
    </>
  );
}

function Notifications({ a, save }: PaneProps) {
  const n = a.notifications;
  const set = (p: Partial<Account["notifications"]>) => save({ notifications: { ...n, ...p } });
  const browser = async (on: boolean) => {
    if (!on) return set({ browser: false });
    if (!("Notification" in window)) return void toast.error("This browser can’t show notifications.");
    const answer = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (answer === "granted") set({ browser: true });
    else toast.error("Your browser is blocking notifications.", { description: "Allow them for this site in the address bar, then try again." });
  };
  return (
    <Group title="When Tamba may interrupt" lead="You get one message per decision or result, never a running commentary.">
      <SwitchRow label="Browser notifications" hint="When something needs you and Tamba isn’t on screen." checked={n.browser} onChange={(v) => void browser(v)} />
      <SwitchRow label="Morning summary" hint="Today’s plan, conflicts and anything waiting for you." checked={n.morning_summary} onChange={(morning_summary) => set({ morning_summary })} />
      <SwitchRow label="Evening summary" hint="What got done, and a look at tomorrow." checked={n.evening_summary} onChange={(evening_summary) => set({ evening_summary })} />
    </Group>
  );
}

const PLANS: { key: Account["plan"]; name: string; credits: string; points: string[] }[] = [
  { key: "free", name: "Free", credits: "700 credits a day", points: ["All your calendars and apps", "Tracks and watchers, checked daily", "Enough for about ten requests a day"] },
  { key: "plus", name: "Plus", credits: "20,000 credits a week", points: ["Everything in Free", "Checks as often as every hour", "Room for several tracks at once"] },
  { key: "pro", name: "Pro", credits: "60,000 credits a week", points: ["Everything in Plus", "Checks as often as every 15 minutes", "Longer research"] },
];
function Plan({ a, save }: PaneProps) {
  const cheer = useUi((s) => s.cheer);
  return (
    <section>
      <h2 className="text-lg">Plan</h2>
      <p className="mt-0.5 max-w-[60ch] text-pretty text-muted-foreground">Credits pay for Tamba’s work. Anything you do by hand costs nothing, on every plan.</p>
      <ul className="mt-5 space-y-3">
        {PLANS.map((p) => {
          const on = p.key === a.plan;
          return (
            <li key={p.key} className={cn("flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border bg-card p-5", on && "border-primary shadow-[inset_0_0_0_1px_var(--primary)]")}>
              <div className="basis-40"><h3 className="text-xl">{p.name}</h3><p className="text-sm text-muted-foreground">{p.credits}</p></div>
              <ul className="flex-1 basis-52 space-y-1 text-sm">{p.points.map((x) => <li key={x} className="flex gap-2"><CheckIcon weight="bold" className="mt-0.5 size-4 shrink-0 text-sage-ink" aria-hidden />{x}</li>)}</ul>
              {on ? <p className="flex items-center gap-1.5 text-sm font-semibold"><CheckIcon weight="bold" className="size-4" aria-hidden />Your plan</p> : <Button variant="outline" onClick={() => { save({ plan: p.key }); cheer(); toast(`You’re on ${p.name}`); }}>Switch to {p.name}</Button>}
            </li>
          );
        })}
      </ul>
      {DEMO && <p className="mt-4 max-w-[60ch] text-sm text-pretty text-muted-foreground">Prices aren’t set yet, and switching here charges nothing. The allowances are examples.</p>}
    </section>
  );
}

function UsagePane({ a }: PaneProps) {
  const { data, error, refetch } = useUsage();
  const { data: tracks } = useTracks();
  const [all, setAll] = useState(false);
  if (error) return <ErrorState error={error} retry={() => void refetch()} />;
  if (!data) return <RowsSkeleton rows={6} />;
  const left = Math.max(0, data.allowance - data.used);
  const share = Math.min(1, data.used / data.allowance);
  const n = (v: number) => v.toLocaleString("en-GB");
  const rows = all ? data.entries : data.entries.slice(0, 10);
  return (
    <>
      <section className="mb-10">
        <h2 className="text-lg">{data.period === "day" ? "Today" : "This week"}</h2>
        <p className="tnum mt-1 font-heading text-4xl font-medium">{n(left)} <span className="font-sans text-base font-normal text-muted-foreground">of {n(data.allowance)} credits left</span></p>
        <div role="meter" aria-label="Credits used" aria-valuemin={0} aria-valuemax={data.allowance} aria-valuenow={data.used} className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", share >= 0.8 ? "bg-needs" : "bg-(--ev-sage)")} style={{ width: `${share * 100}%` }} /></div>
        <p className="mt-2 text-muted-foreground">Refills {relativeDateTime(data.resets_at, a)}. {share >= 1 ? "Your calendar and reminders still work." : "Editing by hand never uses credits."} {a.plan !== "pro" && <Link href="/settings?tab=plan" className="font-medium text-primary underline underline-offset-4">Compare plans</Link>}</p>
      </section>
      <section className="mb-10"><h2 className="mb-4 text-lg">Credits used in the past seven days</h2><DayBars days={data.daily} unit="credits" /></section>
      <section>
        <h2 className="text-lg">What they went on</h2>
        {!data.entries.length ? <p className="mt-1 text-muted-foreground">Nothing yet. Work Tamba does for you is listed here with its cost.</p> : (
          <table className="mt-2 w-full text-left">
            <thead className="sr-only"><tr><th>Work</th><th>When</th><th>Credits</th></tr></thead>
            <tbody className="divide-y">{rows.map((e) => <tr key={e.id}><td className="py-3 pr-4"><span className="block">{e.summary}</span><span className="text-sm text-muted-foreground">{e.track_id ? <Link href={`/tracks/${e.track_id}`} className="underline-offset-4 hover:underline">{tracks?.find((t) => t.id === e.track_id)?.title ?? "A deleted track"}</Link> : "Chat"}<span className="sm:hidden">, {timeAgo(e.created_at, a)}</span></span></td><td className="py-3 pr-4 text-right text-sm whitespace-nowrap text-muted-foreground max-sm:hidden">{timeAgo(e.created_at, a)}</td><td className="tnum py-3 text-right font-medium">{e.credits}</td></tr>)}</tbody>
          </table>
        )}
        {!all && data.entries.length > 10 && <Button variant="ghost" className="mt-2" onClick={() => setAll(true)}>Show all {data.entries.length}</Button>}
      </section>
    </>
  );
}

function Demo() {
  const [asking, setAsking] = useState(false);
  const reset = useResetDemo();
  const qc = useQueryClient();
  const router = useRouter();
  const go = () =>
    reset.mutate(undefined, {
      onSuccess: () => {
        for (const k of Object.keys(localStorage)) if (k.startsWith("tamba-") && k !== "tamba-demo") localStorage.removeItem(k);
        router.replace("/welcome");
        qc.clear();
      },
    });
  return (
    <Group title="Demo" lead="Everything here is sample data about an invented person, Maya Chen. It’s kept in this browser and never sent anywhere.">
      <Row label="Start again" hint="Puts the sample data back and returns to the welcome steps. What you changed is lost."><Button variant="destructive" onClick={() => setAsking(true)}>Reset demo</Button></Row>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Reset the demo?</AlertDialogTitle><AlertDialogDescription>Events, tracks and chats you added will be removed. This can’t be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep my changes</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={reset.isPending} onClick={go}>Reset demo</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Group>
  );
}
