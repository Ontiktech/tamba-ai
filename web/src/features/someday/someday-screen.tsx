"use client";

import { useState } from "react";
import { CalendarPlusIcon, TrashIcon } from "@phosphor-icons/react";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { ThingTile } from "@/components/shared/thing-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAddSomeday, useDeleteSomeday, useSomeday } from "@/lib/api/hooks";
import { iconFor } from "@/lib/parse/event-phrase";
import { COLORS } from "@/lib/tone";
import { useUi } from "@/lib/ui-store";

export function SomedayScreen() {
  const { data, error, refetch } = useSomeday();
  const add = useAddSomeday();
  const remove = useDeleteSomeday();
  const openForm = useUi((s) => s.openForm);
  const [text, setText] = useState("");
  return (
    <Screen title="Someday" lead="Plans without a date. Tamba brings one up when your calendar has room for it." width="max-w-3xl">
      <form className="mb-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; const i = iconFor(text); add.mutate({ title: text.trim(), icon: i === "calendar" ? "star" : i }); setText(""); }}>
        <Input name="plan" autoComplete="off" aria-label="A plan for someday" placeholder="Something you’d like to do one day…" value={text} onChange={(e) => setText(e.target.value)} className="h-11" />
        <Button type="submit" size="lg" disabled={!text.trim() || add.isPending}>Keep it</Button>
      </form>
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton /> : !data.length ? <EmptyState mood="happy" title="A clean slate">Write down a small dream above. No date needed.</EmptyState> : (
        <ul className="divide-y">
          {data.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
              <ThingTile name={s.icon} color={COLORS[(i * 3) % COLORS.length]} />
              <div className="min-w-0 flex-1 basis-52"><h2 className="font-sans text-base font-semibold">{s.title}</h2><p className="text-sm text-pretty text-muted-foreground">{s.note} Comes back: {s.bring_back.charAt(0).toLowerCase() + s.bring_back.slice(1)}.</p></div>
              <div className="flex gap-1"><Button size="sm" variant="outline" onClick={() => openForm({ mode: "new", draft: { title: s.title, icon: s.icon, notes: s.note } })}><CalendarPlusIcon aria-hidden />Pick a date</Button><Button size="icon-sm" variant="ghost" aria-label={`Remove ${s.title}`} onClick={() => remove.mutate({ id: s.id, title: s.title })}><TrashIcon /></Button></div>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
