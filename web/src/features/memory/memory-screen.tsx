"use client";

import { useState } from "react";
import { CalendarBlankIcon, ChatCircleIcon, CheckIcon, EnvelopeIcon, ListChecksIcon, PencilSimpleIcon, TrashIcon, UserIcon, type Icon } from "@phosphor-icons/react";
import type { Memory } from "@/contracts";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAccount, useAddMemory, useDeleteMemory, useMemory, usePatchAccount, usePatchMemory } from "@/lib/api/hooks";

const SOURCE: Record<Memory["source_kind"], Icon> = { mail: EnvelopeIcon, calendar: CalendarBlankIcon, chat: ChatCircleIcon, track: ListChecksIcon, you: UserIcon };
const KINDS: [Memory["kind"], string][] = [["me", "You"], ["person", "People"], ["place", "Places"], ["thing", "Things"]];

export function MemoryScreen() {
  const { data, error, refetch } = useMemory();
  const { data: account } = useAccount();
  const patchAccount = usePatchAccount();
  const add = useAddMemory();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const list = (data ?? []).filter((m) => `${m.subject} ${m.fact}`.toLowerCase().includes(q.trim().toLowerCase()));
  const unsure = list.filter((m) => !m.confirmed);
  return (
    <Screen title="Memory" lead="What Tamba knows, and where each fact came from. Change or remove any of them." width="max-w-3xl">
      <label className="mb-6 flex items-center justify-between gap-4 rounded-2xl bg-sage-wash px-4 py-3 text-sage-ink"><span><span className="block font-semibold">Use memory in replies</span><span className="text-sm">When this is off, Tamba keeps these facts but doesn’t use them or learn new ones.</span></span><Switch checked={account?.personalisation ?? true} onCheckedChange={(personalisation) => patchAccount.mutate({ personalisation })} /></label>
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { add.mutate({ kind: "me", subject: "You", fact: text.trim() }); setText(""); } }}>
        <Input name="fact" autoComplete="off" aria-label="Something Tamba should know about you" placeholder="Tell Tamba something: “I don’t drive”…" value={text} onChange={(e) => setText(e.target.value)} className="h-11" /><Button size="lg" type="submit" disabled={!text.trim()}>Remember</Button>
      </form>
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton rows={6} /> : !data.length ? <EmptyState title="Nothing remembered yet">Tamba only keeps facts it can point to a source for.</EmptyState> : (
        <>
          <Input type="search" name="find" aria-label="Find a fact" placeholder="Find a fact" value={q} onChange={(e) => setQ(e.target.value)} className="mb-7 max-w-64" />
          {!list.length && <p className="text-muted-foreground">No facts match “{q}”.</p>}
          {unsure.length > 0 && <section className="mb-8"><h2 className="text-lg">Is this right?</h2><ul className="divide-y">{unsure.map((m) => <Fact key={m.id} m={m} subject />)}</ul></section>}
          {KINDS.map(([kind, name]) => {
            const groups = Object.entries(Object.groupBy(list.filter((m) => m.kind === kind && m.confirmed), (m) => m.subject));
            return groups.length > 0 && (
              <section key={kind} className="mb-8"><h2 className="text-lg">{name}</h2>
                {groups.map(([subject, facts]) => <div key={subject} className="mt-1">{kind !== "me" && <h3 className="mt-3 font-sans font-semibold">{subject}</h3>}<ul className="divide-y">{facts!.map((m) => <Fact key={m.id} m={m} />)}</ul></div>)}
              </section>
            );
          })}
        </>
      )}
    </Screen>
  );
}

function Fact({ m, subject }: { m: Memory; subject?: boolean }) {
  const patch = usePatchMemory();
  const remove = useDeleteMemory();
  const [edit, setEdit] = useState<string | null>(null);
  const I = SOURCE[m.source_kind];
  if (edit !== null)
    return <li><form className="flex gap-2 py-2.5" onSubmit={(e) => { e.preventDefault(); if (edit.trim()) patch.mutate({ id: m.id, fact: edit.trim(), confirmed: true }); setEdit(null); }}><Input name="fact" autoFocus autoComplete="off" aria-label="Change this fact" value={edit} onChange={(e) => setEdit(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEdit(null)} /><Button type="submit" className="h-10">Save</Button></form></li>;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1"><p className="text-pretty">{subject && <strong className="font-semibold">{m.subject}: </strong>}{m.fact}</p><p className="flex items-center gap-1.5 text-sm text-muted-foreground"><I className="size-4 shrink-0" aria-hidden />{m.source_label}</p></div>
      {!m.confirmed && <Button size="sm" variant="outline" onClick={() => patch.mutate({ id: m.id, confirmed: true })}><CheckIcon weight="bold" aria-hidden />Yes</Button>}
      <Button size="icon-sm" variant="ghost" aria-label={`Change: ${m.fact}`} onClick={() => setEdit(m.fact)}><PencilSimpleIcon /></Button>
      <Button size="icon-sm" variant="ghost" aria-label={`Forget: ${m.fact}`} onClick={() => remove.mutate(m.id)}><TrashIcon /></Button>
    </li>
  );
}
