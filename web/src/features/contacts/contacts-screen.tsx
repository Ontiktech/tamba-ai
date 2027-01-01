"use client";

import { useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import { CakeIcon, CalendarPlusIcon, EnvelopeIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Contact, ContactInput } from "@/contracts";
import { DateField } from "@/components/shared/date-time";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useContacts, useDeleteContact, useMemory, useSaveContact } from "@/lib/api/hooks";
import { formatDateOnly } from "@/lib/time";
import { COLORS, tone } from "@/lib/tone";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export const Face = ({ c, big }: { c: Pick<Contact, "name" | "color">; big?: boolean }) => <span style={tone(c.color)} className={cn("tone-wash tone-ink grid shrink-0 place-items-center rounded-full font-heading", big ? "size-16 text-xl" : "size-10 text-sm")} aria-hidden>{initials(c.name)}</span>;
const BLANK: ContactInput = { name: "", nickname: null, emails: [], birthday: null, group: null, note: null, color: "sky" };

export function ContactsScreen() {
  const { data, error, refetch } = useContacts();
  const [id, setId] = useQueryState("id", parseAsString);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ id: string | null; data: ContactInput } | null>(null);
  const list = (data ?? []).filter((c) => [c.name, c.nickname, c.group, ...c.emails].some((x) => x?.toLowerCase().includes(q.trim().toLowerCase())));
  const groups = Object.entries(Object.groupBy(list, (c) => c.group ?? "Everyone else")).sort(([a], [b]) => (a === "Everyone else" ? 1 : b === "Everyone else" ? -1 : a.localeCompare(b)));
  const picked = data?.find((c) => c.id === id);
  return (
    <Screen title="People" lead="Names Tamba can use, so “lunch with Theo” finds the right Theo." actions={<Button onClick={() => setForm({ id: null, data: BLANK })}><PlusIcon weight="bold" aria-hidden />Add a person</Button>} width="max-w-5xl">
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton rows={6} /> : !data.length ? <EmptyState title="No people yet">Add someone, or connect mail and Tamba will suggest people you write to.</EmptyState> : (
        <div className="grid items-start gap-10 md:grid-cols-[1fr_340px]">
          <div>
            <Input type="search" name="find" aria-label="Find a person" placeholder="Find a person" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4" />
            {!list.length && <p className="text-muted-foreground">No one matches “{q}”.</p>}
            {groups.map(([g, people]) => (
              <section key={g} className="mb-5"><h2 className="mb-1 text-base">{g}</h2>
                <ul>{people!.map((c) => <li key={c.id}><button type="button" aria-current={c.id === id || undefined} onClick={() => void setId(c.id)} className={cn("-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl p-2 text-left transition-colors", c.id === id ? "bg-berry-wash" : "hover:bg-muted")}><Face c={c} /><span className="min-w-0"><span className="block truncate font-medium">{c.name}{c.nickname && <span className="text-muted-foreground"> ({c.nickname})</span>}</span><span className="block truncate text-sm text-muted-foreground">{c.emails[0] ?? "No email"}</span></span></button></li>)}</ul>
              </section>
            ))}
          </div>
          {picked ? <Card c={picked} edit={() => { const { id: cid, ...rest } = picked; setForm({ id: cid, data: rest }); }} gone={() => void setId(null)} /> : <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground max-md:hidden">Choose someone to see what Tamba knows about them.</p>}
        </div>
      )}
      {form && <ContactForm start={form} close={() => setForm(null)} saved={(c) => void setId(c.id)} />}
    </Screen>
  );
}

function Card({ c, edit, gone }: { c: Contact; edit: () => void; gone: () => void }) {
  const { data: memory } = useMemory();
  const remove = useDeleteContact();
  const { openForm, ask } = useUi();
  const facts = memory?.filter((m) => m.subject === c.name) ?? [];
  return (
    <article className="rounded-2xl border bg-card p-5 max-md:order-first md:sticky md:top-4">
      <div className="flex items-start justify-between"><Face c={c} big /><div className="flex gap-0.5"><Button size="icon-sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={edit}><PencilSimpleIcon /></Button><Button size="icon-sm" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => remove.mutate({ id: c.id, name: c.name }, { onSuccess: gone })}><TrashIcon /></Button></div></div>
      <h2 className="mt-3 text-xl">{c.name}</h2>
      {c.emails.map((e) => <p key={e} className="break-all text-muted-foreground">{e}</p>)}
      {c.birthday && <p className="mt-1 flex items-center gap-1.5"><CakeIcon className="size-4.5 text-muted-foreground" aria-hidden />{formatDateOnly(c.birthday, "long").replace(/^\w+ /, "")}</p>}
      {c.note && <p className="mt-3 text-pretty">{c.note}</p>}
      {facts.length > 0 && <div className="mt-4 border-t pt-3"><h3 className="font-sans text-sm font-semibold">Tamba remembers</h3><ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">{facts.map((m) => <li key={m.id}>{m.fact}</li>)}</ul></div>}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={!c.emails[0]} onClick={() => openForm({ mode: "new", draft: { title: `Catch up with ${c.name.split(" ")[0]}`, attendees: [{ email: c.emails[0], name: c.name, role: "guest", response: "none", is_self: false }] } })}><CalendarPlusIcon aria-hidden />Plan something</Button>
        <Button size="sm" variant="ghost" disabled={!c.emails[0]} onClick={() => ask(`Email ${c.name} to say hello`)}><EnvelopeIcon aria-hidden />Draft an email</Button>
      </div>
    </article>
  );
}

function ContactForm({ start, close, saved }: { start: { id: string | null; data: ContactInput }; close: () => void; saved: (c: Contact) => void }) {
  const save = useSaveContact();
  const [d, setD] = useState(start.data);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (x: Partial<ContactInput>) => { setProblem(null); setD({ ...d, ...x }); };
  const field = "block space-y-1.5 text-sm font-medium";
  const submit = () => {
    const emails = d.emails.map((e) => e.trim()).filter(Boolean);
    if (!d.name.trim()) return setProblem("Add a name.");
    if (emails.some((e) => !/^\S+@\S+\.\S+$/.test(e))) return setProblem("That email address isn’t complete.");
    save.mutate({ id: start.id, data: { ...d, name: d.name.trim(), emails } }, { onSuccess: (c) => { saved(c); close(); } });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{start.id ? "Edit person" : "Add a person"}</DialogTitle></DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="grid gap-4 sm:grid-cols-2"><label className={field}>Name<Input name="name" autoComplete="off" autoFocus value={d.name} onChange={(e) => set({ name: e.target.value })} /></label><label className={field}>What you call them<Input name="nickname" autoComplete="off" placeholder="Mum, Omi…" value={d.nickname ?? ""} onChange={(e) => set({ nickname: e.target.value || null })} /></label></div>
          <div className="grid gap-4 sm:grid-cols-2">{[0, 1].map((i) => <label key={i} className={field}>{i ? "Second email" : "Email"}<Input name={`email${i}`} type="email" autoComplete="off" spellCheck={false} value={d.emails[i] ?? ""} onChange={(e) => { const emails = [d.emails[0] ?? "", d.emails[1] ?? ""]; emails[i] = e.target.value; set({ emails }); }} /></label>)}</div>
          <div className="grid gap-4 sm:grid-cols-2"><div className={field}>Birthday<div><DateField label="Birthday" value={d.birthday} onChange={(birthday) => set({ birthday })} clearable className="w-full" /></div></div><label className={field}>Group<Input name="group" autoComplete="off" placeholder="Family, Work…" value={d.group ?? ""} onChange={(e) => set({ group: e.target.value || null })} /></label></div>
          <label className={field}>Note<Textarea name="note" rows={2} value={d.note ?? ""} onChange={(e) => set({ note: e.target.value || null })} /></label>
          <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-1.5">{COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={d.color === c} aria-label={c} style={tone(c)} onClick={() => set({ color: c })} className={cn("tone-dot size-7 rounded-full ring-offset-2 ring-offset-popover", d.color === c && "ring-2 ring-foreground")} />)}</div>
          {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={save.isPending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
