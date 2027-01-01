"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CaretRightIcon } from "@phosphor-icons/react";
import { Tamba } from "@/components/mascot/tamba";
import { RowsSkeleton } from "@/components/shared/states";
import { ApprovalCard } from "@/features/review/approval-card";
import { AskBar } from "@/features/shell/ask-bar";
import { useNow } from "@/features/shell/providers";
import { useAnimate, useMood } from "@/features/shell/use-mood";
import { SuggestedTrack, TrackRow } from "@/features/tracks/track-row";
import { useAccount, useApprovals, usePrefs, useTracks, useUsage } from "@/lib/api/hooks";
import { formatTime, zoned } from "@/lib/time";
import { DayColumn } from "./day-column";
import { Todos } from "./todos";

const Section = ({ title, href, more, children }: { title: string; href?: string; more?: string; children: ReactNode }) => (
  <section className="mt-9">
    <div className="mb-2 flex items-baseline justify-between">
      <h2 className="text-xl">{title}</h2>
      {href && <Link href={href} className="flex items-center gap-0.5 text-sm font-semibold text-primary underline-offset-4 hover:underline">{more}<CaretRightIcon weight="bold" className="size-3.5" aria-hidden /></Link>}
    </div>
    {children}
  </section>
);

const count = (n: number) => ["no", "one", "two", "three", "four", "five", "six"][n] ?? String(n);

export function HomeScreen() {
  const { data: account } = useAccount();
  const prefs = usePrefs();
  const now = useNow();
  const { data: approvals } = useApprovals();
  const { data: tracks } = useTracks();
  const mood = useMood();
  const animate = useAnimate();
  // Requests decided on this visit stay in place, so the undo button is still there
  const [seen, setSeen] = useState<string[]>([]);
  const waiting = approvals?.filter((a) => a.state === "waiting") ?? [];
  const fresh = waiting.filter((a) => !seen.includes(a.id)).map((a) => a.id);
  if (fresh.length) setSeen([...seen, ...fresh]);
  const needs = (approvals ?? []).filter((a) => a.state === "waiting" || (seen.includes(a.id) && ["approved", "running"].includes(a.state)));
  const order = { waiting_you: 0, active: 1, waiting_others: 2, paused: 3, suggested: 4, finished: 5 } as const;
  const running = (tracks ?? []).filter((t) => !t.built_in && ["waiting_you", "active", "waiting_others"].includes(t.state)).sort((a, b) => order[a.state] - order[b.state]).slice(0, 5);
  const suggested = (tracks ?? []).filter((t) => t.state === "suggested").slice(0, 2);
  const hour = zoned(now, prefs.time_zone).getHours();
  const hello = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-3xl px-4 pt-6 pb-16 sm:px-8 sm:pt-9">
          <header className="flex items-end gap-4">
            <div className="min-w-0 flex-1 pb-4">
              <h1 className="text-[30px] leading-tight sm:text-[38px]">{hello}, {account?.call_me}</h1>
              <p className="mt-1 text-lg text-pretty text-muted-foreground">{!approvals ? "\u00a0" : waiting.length ? `${count(waiting.length)[0].toUpperCase()}${count(waiting.length).slice(1)} ${waiting.length === 1 ? "thing needs" : "things need"} your say. The rest is under way.` : "Nothing needs you right now. I’ll say when something does."}</p>
            </div>
            <Tamba mood={mood === "idle" && waiting.length ? "alert" : mood} still={!animate} className="w-24 shrink-0 sm:w-32" />
          </header>
          <AskBar big />
          <LowCredits />
          {(needs.length > 0 || !approvals) && (
            <Section title="Needs you" href="/review" more="Review all">
              {!approvals ? <RowsSkeleton rows={2} /> : <div className="gap-3 min-[1180px]:columns-2">{needs.slice(0, 4).map((a) => <ApprovalCard key={a.id} approval={a} className="mb-3 break-inside-avoid" />)}</div>}
            </Section>
          )}
          <DayColumn className="mt-9 h-[26rem] overflow-hidden rounded-2xl border xl:hidden" />
          <Section title="Under way" href="/tracks" more="All tracks">
            {!tracks ? <RowsSkeleton rows={3} /> : running.length ? running.map((t) => <TrackRow key={t.id} t={t} dense />) : <p className="text-muted-foreground">No tracks yet. Ask Tamba to follow something up, like “find me a plumber”.</p>}
          </Section>
          <Section title="To do"><Todos /></Section>
          {suggested.length > 0 && <Section title="Shall I follow these up?"><div className="grid gap-3 sm:grid-cols-2">{suggested.map((t) => <SuggestedTrack key={t.id} t={t} />)}</div></Section>}
        </div>
      </div>
      <DayColumn className="w-[340px] shrink-0 border-l max-xl:hidden" />
    </div>
  );
}

/** Said once at 80 percent and once at the limit, then not again that day. */
function LowCredits() {
  const { data } = useUsage();
  const prefs = usePrefs();
  const [hidden, setHidden] = useState<string | null>(() => localStorage.getItem("tamba-credit-note"));
  if (!data) return null;
  const level = data.used >= data.allowance ? "out" : data.used >= data.allowance * 0.8 ? "low" : null;
  const key = `${level}-${data.resets_at.slice(0, 10)}`;
  if (!level || hidden === key) return null;
  return (
    <div role="status" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-needs-wash px-4 py-3 text-needs-ink">
      <p className="flex-1 basis-64 text-pretty">{level === "out" ? "You’re out of credits. Your calendar still works, and Tamba picks up again" : "You’ve used most of today’s credits. They refill"} at {formatTime(data.resets_at, prefs)}.</p>
      <Link href="/settings?tab=plan" className="font-semibold underline underline-offset-4">See plans</Link>
      <button type="button" className="font-semibold" onClick={() => { localStorage.setItem("tamba-credit-note", key); setHidden(key); }}>Hide</button>
    </div>
  );
}
