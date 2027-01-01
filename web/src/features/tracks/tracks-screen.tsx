"use client";

import { useState } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import type { Track, TrackState } from "@/contracts";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BinDialog } from "@/features/calendar/dialogs";
import { useTracks } from "@/lib/api/hooks";
import { useUi } from "@/lib/ui-store";
import { SuggestedTrack, TrackRow } from "./track-row";

const GROUPS: [TrackState, string][] = [["waiting_you", "Waiting for you"], ["active", "Active"], ["waiting_others", "Waiting for others"], ["paused", "Paused"]];

export function TracksScreen() {
  const { data, error, refetch } = useTracks();
  const ask = useUi((s) => s.ask);
  const [topic, setTopic] = useState("");
  const [bin, setBin] = useState(false);
  const of = (s: TrackState): Track[] => data?.filter((t) => t.state === s && !t.built_in) ?? [];
  const log = data?.filter((t) => t.built_in) ?? [];
  const suggested = of("suggested");
  const finished = of("finished");
  const none = data && !GROUPS.some(([s]) => of(s).length);
  return (
    <Screen title="Tracks" lead="Things that take more than one step. Tamba keeps a page for each, checks on it, and tells you when it needs you." actions={<Button variant="outline" onClick={() => setBin(true)}>Bin</Button>} width="max-w-3xl">
      <form className="mb-9 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (topic.trim()) { ask(`Follow up: ${topic.trim()}`); setTopic(""); } }}>
        <Input name="topic" autoComplete="off" aria-label="What should Tamba follow through?" placeholder="What should Tamba follow through? A refund, a trip, a repair…" value={topic} onChange={(e) => setTopic(e.target.value)} className="h-11" />
        <Button type="submit" size="lg" disabled={!topic.trim()}><PlusIcon weight="bold" aria-hidden />Start</Button>
      </form>
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton /> : (
        <div className="space-y-8">
          {suggested.length > 0 && <section><h2 className="mb-3 text-lg">Shall I follow these up?</h2><div className="grid gap-3 sm:grid-cols-2">{suggested.map((t) => <SuggestedTrack key={t.id} t={t} />)}</div></section>}
          {none && <EmptyState mood="happy" title="Nothing on the go">Start one above, or tell Tamba in chat.</EmptyState>}
          {GROUPS.map(([s, name]) => of(s).length > 0 && <section key={s}><h2 className="mb-1 text-lg">{name}</h2>{of(s).map((t) => <TrackRow key={t.id} t={t} />)}</section>)}
          {finished.length > 0 && <section><h2 className="mb-1 text-lg">Finished</h2>{finished.map((t) => <TrackRow key={t.id} t={t} />)}</section>}
          {log.length > 0 && <section><h2 className="mb-1 text-lg">Always on</h2>{log.map((t) => <TrackRow key={t.id} t={t} />)}</section>}
        </div>
      )}
      <BinDialog open={bin} onOpenChange={setBin} />
    </Screen>
  );
}
