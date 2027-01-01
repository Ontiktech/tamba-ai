"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, CheckCircleIcon, EnvelopeIcon, TrashIcon } from "@phosphor-icons/react";
import { Tamba, type TambaMood } from "@/components/mascot/tamba";
import { BrandLogo } from "@/components/brand-logo";
import { RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { colorOf } from "@/features/calendar/event-utils";
import { SuggestedTrack } from "@/features/tracks/track-row";
import { Wordmark } from "@/features/shell/sidebar";
import { useAccount, useCalendars, useConnect, useConnections, useDeleteMemory, useEvents, useMemory, usePatchAccount, usePatchConnection, useTracks, useUndoRunner } from "@/lib/api/hooks";
import { dayKey, dayStart, formatDateOnly, formatTime, shiftDay, todayKey } from "@/lib/time";
import { tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

const STEPS = ["hello", "calendar", "mail", "facts", "tracks"] as const;
type Step = (typeof STEPS)[number];
const DEMO = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** First visit. Each step is useful by itself, and every offer can be refused. */
export function WelcomeScreen() {
  const router = useRouter();
  const asked = useSearchParams().get("step") as Step | null;
  const { data: account } = useAccount();
  const [signedIn, setSignedIn] = useState(false);
  const [calendar, setCalendar] = useState<string | null>(null);
  const [mail, setMail] = useState<"yes" | "no" | null>(null);
  const [busy, setBusy] = useState(false);
  const patch = usePatchAccount();
  useUndoRunner();
  const title = useRef<HTMLHeadingElement>(null);
  // A link to a later step starts from the beginning until you have signed in
  const step: Step = signedIn && asked && STEPS.includes(asked) ? asked : "hello";
  const at = STEPS.indexOf(step);
  const go = (s: Step) => router.push(`/welcome?step=${s}`);

  const done = !!account?.onboarded_at;
  useEffect(() => { if (done) router.replace("/"); }, [done, router]);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else title.current?.focus(); }, [step]);

  const says: Record<Step, [TambaMood, string]> = {
    hello: [signedIn ? "happy" : "idle", signedIn ? "Good to meet you!" : "Hi, I’m Tamba. I keep your calendar, and I follow things up until they’re done."],
    calendar: [busy ? "thinking" : calendar ? "happy" : "listening", busy ? "One moment, I’m reading your week." : calendar ? "There it is. That’s a good-looking week." : "Your calendar is all I need to be useful."],
    mail: [busy ? "thinking" : "listening", busy ? "Looking for loose ends…" : "This one is up to you. I work fine without it."],
    facts: ["talking", "Here’s what I picked up. Throw out anything you don’t like."],
    tracks: ["happy", "I won’t start anything until you say so."],
  };
  const [mood, line] = says[step];
  const head = (text: string, lead?: ReactNode) => (
    <header className="mb-6"><h1 ref={title} tabIndex={-1} className="text-3xl text-balance outline-none sm:text-4xl">{text}</h1>{lead && <p className="mt-2 max-w-[54ch] text-pretty text-muted-foreground">{lead}</p>}</header>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-ground lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <aside className="flex flex-col px-6 pt-5 lg:sticky lg:top-0 lg:h-dvh lg:p-8">
        <Wordmark className="text-sidebar-foreground" />
        <div className="flex items-end gap-3 lg:my-auto lg:flex-col-reverse lg:items-center lg:gap-5">
          <Tamba mood={mood} className="w-24 shrink-0 lg:hidden" />
          <Tamba mood={mood} variant="full" className="w-[min(14rem,30dvh)] shrink-0 max-lg:hidden" />
          <p key={line} aria-live="polite" className="mb-6 rounded-3xl bg-card px-5 py-3.5 text-pretty shadow-float max-lg:rounded-bl-md lg:mb-0 lg:max-w-72 lg:rounded-b-3xl lg:text-center lg:text-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95">{line}</p>
        </div>
      </aside>

      <main className="flex flex-1 flex-col rounded-t-3xl bg-background px-5 py-7 sm:px-10 lg:my-2 lg:mr-2 lg:rounded-3xl lg:px-16 lg:py-10">
        <div className="mb-8 flex h-9 items-center gap-3 text-sm text-muted-foreground lg:mb-[8vh]">
          {at > 0 && <Button variant="ghost" size="icon" className="-ml-2" aria-label="Back" onClick={() => router.back()}><ArrowLeftIcon /></Button>}
          <span className="tnum">Step {at + 1} of {STEPS.length}</span>
          <span className="flex gap-1.5" aria-hidden>{STEPS.map((s, i) => <span key={s} className={cn("h-1.5 rounded-full transition-[width,background-color] duration-200", i === at ? "w-6 bg-primary" : i < at ? "w-1.5 bg-primary" : "w-1.5 bg-input")} />)}</span>
        </div>

        <div key={step} className="w-full max-w-2xl motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-right-3">
          {step === "hello" && (!signedIn ? (
            <>
              {head("Your week, with a helping hand", "Sign in to start. This only tells Tamba who you are, nothing else.")}
              <SignIn busy={busy} choose={async () => { setBusy(true); await pause(700); setBusy(false); setSignedIn(true); }} />
            </>
          ) : (
            <>
              {head("What should I call you?", `Signed in as ${account?.email}.`)}
              <form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("nickname")).trim(); if (v && v !== account?.call_me) patch.mutate({ call_me: v }); go("calendar"); }}><Input name="nickname" autoComplete="nickname" aria-label="What should I call you?" autoFocus defaultValue={account?.call_me} className="h-11" /><Button size="lg" type="submit">Continue</Button></form>
            </>
          ))}

          {step === "calendar" && (
            <>
              {head(calendar ? "Here’s your week" : "Connect a calendar", calendar ? "Drag to add, move or stretch anything. Doing it by hand never costs credits." : "Tamba shows your week, finds free time and warns you about clashes.")}
              {calendar ? <><Week /><Foot><Button size="lg" onClick={() => go("mail")}>Continue</Button></Foot></> : <ConnectCalendar busy={busy} setBusy={setBusy} done={setCalendar} skip={() => go("mail")} />}
            </>
          )}

          {step === "mail" && (
            <>
              {head("Shall I look for loose ends in your mail?", "Renewals, returns and questions you haven’t answered. Here’s exactly what you’d be agreeing to.")}
              <Mail busy={busy} setBusy={setBusy} answer={(a) => { setMail(a); go("facts"); }} />
            </>
          )}

          {step === "facts" && (
            <>
              {head("What I’ve learned so far", "Each fact shows where it came from. You can change these any time under Memory.")}
              <Facts mail={mail === "yes"} />
              <Foot><Button size="lg" onClick={() => go("tracks")}>Looks right</Button></Foot>
            </>
          )}

          {step === "tracks" && (
            <>
              {head("Want me to follow any of these up?", "A track is one thing Tamba keeps an eye on until it’s finished.")}
              <Suggestions mail={mail === "yes"} />
              <Foot note={DEMO ? "This demo also comes with sample tracks, some based on sample mail, so there’s something to explore." : undefined}>
                <Button size="lg" disabled={patch.isPending} onClick={() => patch.mutate({ onboarded_at: new Date().toISOString() })}>Open my day</Button>
              </Foot>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

const Foot = ({ children, note }: { children: ReactNode; note?: string }) => <div className="mt-8"><div className="flex flex-wrap items-center gap-2">{children}</div>{note && <p className="mt-4 max-w-[54ch] text-sm text-pretty text-muted-foreground">{note}</p>}</div>;

function SignIn({ busy, choose }: { busy: boolean; choose: () => void }) {
  return (
    <>
      <ul className="max-w-sm space-y-2.5">
        {[["google", "Google"], ["microsoft", "Microsoft"], ["apple", "Apple"]].map(([k, name]) => <li key={k}><Button variant="outline" size="lg" className="h-13 w-full justify-start gap-3 rounded-2xl pl-3" disabled={busy} onClick={choose}><BrandLogo provider={k} size="sm" />Continue with {name}</Button></li>)}
      </ul>
      {DEMO && <p className="mt-5 max-w-[46ch] text-sm text-pretty text-muted-foreground">This is a demo, so no real account is used. You’ll look around as Maya Chen, an invented person.</p>}
    </>
  );
}

function ConnectCalendar({ busy, setBusy, done, skip }: { busy: boolean; setBusy: (v: boolean) => void; done: (key: string) => void; skip: () => void }) {
  const { data: connections } = useConnections();
  const connect = useConnect();
  const choose = async (provider: string) => {
    setBusy(true);
    try {
      await Promise.all([pause(900), connections?.some((c) => c.provider === provider) ? null : connect.mutateAsync({ provider })]);
      done(provider);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-3">
        {[["google-calendar", "Google Calendar"], ["outlook", "Outlook"], ["icloud", "iCloud"]].map(([k, name]) => <li key={k}><button type="button" disabled={busy || !connections} onClick={() => void choose(k)} className="flex w-full items-center gap-3 rounded-2xl border border-input bg-card p-4 text-left font-semibold outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50 sm:flex-col sm:items-start sm:gap-5"><BrandLogo provider={k} />{name}</button></li>)}
      </ul>
      <Foot><Button variant="ghost" size="lg" className="-ml-3 px-3" disabled={busy} onClick={skip}>{busy ? "Connecting…" : "Skip this for now"}</Button></Foot>
    </>
  );
}

/** Real events from the connected calendar, shown straight away. */
function Week() {
  const { data: account } = useAccount();
  const tz = account?.time_zone ?? "UTC";
  const today = todayKey(tz);
  const days = Array.from({ length: 5 }, (_, i) => shiftDay(today, i));
  const { data: calendars } = useCalendars();
  const { data } = useEvents(dayStart(today, tz), dayStart(shiftDay(today, 5), tz));
  return (
    <ol className="grid gap-2 sm:grid-cols-5">
      {days.map((d, i) => {
        const list = (data ?? []).filter((e) => (e.all_day ? e.start_date! <= d && e.end_date! > d : dayKey(e.start_at!, tz) === d));
        return (
          <li key={d} style={{ animationDelay: `${i * 70}ms` }} className="min-w-0 rounded-2xl border bg-card p-2.5 fill-mode-backwards max-sm:flex max-sm:gap-3 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-2">
            <h2 className="w-20 shrink-0 font-sans text-sm font-semibold sm:mb-2 sm:w-auto">{i ? formatDateOnly(d).slice(0, 6) : "Today"}</h2>
            <ul className="min-w-0 flex-1 space-y-1.5">
              {list.slice(0, 4).map((e) => <li key={e.id} style={tone(colorOf(e, calendars))} className="tone-wash rounded-lg px-2 py-1 text-[13px] leading-tight"><span className="line-clamp-2 font-medium">{e.title}</span>{!e.all_day && <span className="tnum">{formatTime(e.start_at!, { time_zone: tz, hour_24: account?.hour_24 ?? true })}</span>}</li>)}
              {data && !list.length && <li className="text-sm text-muted-foreground">Free</li>}
              {list.length > 4 && <li className="px-1 text-sm text-muted-foreground">and {list.length - 4} more</li>}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

const TERMS = [
  ["What is read", "Subjects, senders and dates from the past 90 days. A full message only when it’s about something you’re tracking."],
  ["What is kept", "Short facts, like a return date, with the subject line they came from. Never the messages themselves."],
  ["For how long", "Until you delete a fact or disconnect. Disconnecting removes everything learned from mail."],
  ["What it can’t do", "Send, delete or reply without showing you first."],
];
function Mail({ busy, setBusy, answer }: { busy: boolean; setBusy: (v: boolean) => void; answer: (a: "yes" | "no") => void }) {
  const { data: connections } = useConnections();
  const connect = useConnect();
  const patch = usePatchConnection();
  const gmail = connections?.find((c) => c.provider === "gmail");
  const yes = async () => {
    setBusy(true);
    try {
      await Promise.all([pause(1100), gmail ? patch.mutateAsync({ id: gmail.id, read_policy: "allow", write_policy: "ask" }) : connect.mutateAsync({ provider: "gmail" })]);
      answer("yes");
    } finally {
      setBusy(false);
    }
  };
  const no = () => {
    if (gmail) patch.mutate({ id: gmail.id, read_policy: "never", write_policy: "never" });
    answer("no");
  };
  return (
    <>
      <dl className="divide-y rounded-2xl border bg-card px-5">{TERMS.map(([k, v]) => <div key={k} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{k}</dt><dd className="text-pretty text-muted-foreground">{v}</dd></div>)}</dl>
      <Foot note="You can change this later under Apps.">
        <Button size="lg" variant="outline" disabled={busy || !connections} onClick={() => void yes()}><BrandLogo provider="gmail" size="sm" className="-ml-2 size-6 rounded-md p-1" />{busy ? "Connecting…" : "Connect Gmail"}</Button>
        <Button size="lg" variant="outline" disabled={busy} onClick={no}>Not now</Button>
      </Foot>
    </>
  );
}

function Facts({ mail }: { mail: boolean }) {
  const { data } = useMemory();
  const remove = useDeleteMemory();
  // Things said in chat or found by a track come later, so they don't belong on a first visit
  const list = (data ?? []).filter((m) => m.source_kind === "calendar" || (mail && m.source_kind === "mail")).slice(0, 6);
  if (!data) return <RowsSkeleton rows={4} />;
  if (!list.length) return <p className="text-muted-foreground">Nothing yet. Tamba learns as you go, and always shows where a fact came from.</p>;
  return (
    <ul className="divide-y rounded-2xl border bg-card px-5">
      {list.map((m) => <li key={m.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="text-pretty">{m.kind !== "me" && <strong className="font-semibold">{m.subject}: </strong>}{m.fact}</p><p className="text-sm text-muted-foreground">{m.source_label}</p></div><Button size="icon" variant="ghost" aria-label={`Forget: ${m.fact}`} onClick={() => remove.mutate(m.id)}><TrashIcon /></Button></li>)}
    </ul>
  );
}

function Suggestions({ mail }: { mail: boolean }) {
  const { data } = useTracks();
  const [taken, setTaken] = useState<string[]>([]);
  if (!data) return <RowsSkeleton rows={2} />;
  const list = mail ? data.filter((t) => t.state === "suggested").slice(0, 3) : [];
  const mine = data.filter((t) => taken.includes(t.id));
  return (
    <div aria-live="polite">
      {mine.map((t) => <p key={t.id} className="mb-3 flex items-center gap-2 rounded-2xl bg-sage-wash px-4 py-3 text-sage-ink"><CheckCircleIcon weight="fill" className="size-5 shrink-0" aria-hidden /><span>Tamba is on it: <strong className="font-semibold">{t.title}</strong></span></p>)}
      {list.length > 0 ? <div className="grid gap-3 sm:grid-cols-2">{list.map((t) => <SuggestedTrack key={t.id} t={t} onAccepted={(id) => setTaken((x) => [...x, id])} />)}</div> : !mine.length && <p className="flex max-w-[54ch] gap-3 rounded-2xl bg-muted px-4 py-3.5 text-pretty"><EnvelopeIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />{mail ? "That’s everything for now." : "Without mail there’s nothing to suggest yet."} You can start one any time. Try “follow up with the landlord about the deposit”.</p>}
    </div>
  );
}
