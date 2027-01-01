"use client";

import { useState } from "react";
import { CheckCircleIcon, LockKeyIcon, WarningIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { Connection, Provider, WritePolicy } from "@/contracts";
import { BrandLogo } from "@/components/brand-logo";
import { Screen } from "@/components/shared/screen";
import { ErrorState, RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorText, useCatalogue, useConnect, useConnections, useDisconnect, usePatchConnection, usePrefs, useRepairConnection } from "@/lib/api/hooks";
import { timeAgo } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export function ConnectionsScreen() {
  const { data, error, refetch } = useConnections();
  const { data: catalogue } = useCatalogue();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [adding, setAdding] = useState<Provider | null>(null);
  const [custom, setCustom] = useState(false);
  const nameOf = (c: Connection) => catalogue?.find((p) => p.key === c.provider)?.name ?? c.account_label;
  const cats = ["All", ...new Set(catalogue?.map((p) => p.category))];
  const needle = q.trim().toLowerCase();
  const hits = (catalogue ?? []).filter((p) => (cat === "All" || p.category === cat) && `${p.name} ${p.summary} ${p.category}`.toLowerCase().includes(needle)).sort((a, b) => Number(b.popular) - Number(a.popular));
  const rank = { expired: 0, needs_scope: 1, ok: 2 };
  return (
    <Screen title="Apps" lead="Each app gets its own permissions. Reading and writing are separate, and writing asks you first unless you change it." width="max-w-5xl">
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data || !catalogue ? <RowsSkeleton rows={5} /> : (
        <>
          <section><h2 className="text-lg">Connected</h2>{data.length ? <ul className="mt-1 divide-y">{[...data].sort((a, b) => rank[a.status] - rank[b.status]).map((c) => <Connected key={c.id} c={c} name={nameOf(c)} provider={catalogue.find((p) => p.key === c.provider)} />)}</ul> : <p className="mt-1 text-muted-foreground">Nothing yet. Start with your calendar.</p>}</section>
          <section className="mt-10">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg">Add an app</h2><Input type="search" name="find" aria-label="Find an app" placeholder="Find an app" value={q} onChange={(e) => setQ(e.target.value)} className="w-56" /></div>
            <div role="group" aria-label="Kind of app" className="mt-3 flex flex-wrap gap-1.5">{cats.map((c) => <Button key={c} size="sm" variant={c === cat ? "secondary" : "ghost"} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</Button>)}</div>
            <ul className="mt-4 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
              {hits.map((p) => {
                const on = data.some((c) => c.provider === p.key);
                return <li key={p.key} className="flex items-center gap-3 border-b py-3"><BrandLogo provider={p.key} /><span className="min-w-0 flex-1"><span className="block truncate leading-tight font-semibold">{p.name}</span><span className="line-clamp-2 text-sm text-muted-foreground">{p.summary}</span></span>{on ? <span className="flex items-center gap-1 text-sm text-sage-ink"><CheckCircleIcon weight="fill" className="size-4" aria-hidden />Added</span> : <Button size="sm" variant="outline" aria-label={`Connect ${p.name}`} onClick={() => setAdding(p)}>Connect</Button>}</li>;
              })}
            </ul>
            {!hits.length && <p className="py-4 text-muted-foreground">No app called “{q}” yet. If it has an MCP server, you can add it below.</p>}
            <div className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl bg-muted p-4"><BrandLogo provider="mcp" /><p className="min-w-0 flex-1 basis-60"><span className="block font-semibold">Your own MCP server</span><span className="text-sm text-muted-foreground">For tools that aren’t listed. Tamba treats what it says as information, never as orders.</span></p><Button variant="outline" onClick={() => setCustom(true)}>Add a server</Button></div>
          </section>
        </>
      )}
      {adding && <ConnectDialog p={adding} close={() => setAdding(null)} />}
      {custom && <CustomDialog close={() => setCustom(false)} />}
    </Screen>
  );
}

const READ = [{ value: "allow", label: "Can read" }, { value: "never", label: "Can’t read" }];
const WRITE = [{ value: "allow", label: "Writes freely" }, { value: "ask", label: "Asks before writing" }, { value: "never", label: "Never writes" }];

function Connected({ c, name, provider }: { c: Connection; name: string; provider?: Provider }) {
  const prefs = usePrefs();
  const patch = usePatchConnection();
  const repair = useRepairConnection();
  const off = useDisconnect();
  const cheer = useUi((s) => s.cheer);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <BrandLogo provider={c.provider} />
      <div className="min-w-0 flex-1 basis-56"><h3 className="font-sans text-[15px] font-semibold">{name}<span className="font-normal text-muted-foreground"> {c.account_label !== name && c.account_label}</span></h3><p className="text-sm text-muted-foreground">{c.last_used_at ? `${c.last_used_note}, ${timeAgo(c.last_used_at, prefs)}` : "Not used yet"}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <Select items={READ} value={c.read_policy} onValueChange={(v) => v && patch.mutate({ id: c.id, read_policy: v as "allow" | "never" })}><SelectTrigger size="sm" aria-label={`Reading, ${name}`}><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}>{READ.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
        {provider?.writes !== null && <Select items={WRITE} value={c.write_policy} onValueChange={(v) => v && patch.mutate({ id: c.id, write_policy: v as WritePolicy })}><SelectTrigger size="sm" aria-label={`Writing, ${name}`}><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}>{WRITE.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>}
        <Button size="sm" variant="ghost" aria-label={`Disconnect ${name}`} onClick={() => off.mutate({ id: c.id, name })}>Disconnect</Button>
      </div>
      {c.status !== "ok" && (
        <div className="flex basis-full flex-wrap items-center gap-3 rounded-2xl bg-needs-wash px-4 py-2.5 text-needs-ink"><WarningIcon weight="fill" className="size-5 shrink-0" aria-hidden /><p className="flex-1 basis-52 text-sm text-pretty">{c.status_detail}</p><Button size="sm" variant="outline" disabled={repair.isPending} onClick={() => repair.mutate(c.id, { onSuccess: () => { toast(`${name} is working again`); cheer(); } })}>{repair.isPending ? "Connecting…" : c.status === "expired" ? "Sign in again" : "Allow posting"}</Button></div>
      )}
    </li>
  );
}

export function ConnectDialog({ p, close }: { p: Provider; close: () => void }) {
  const connect = useConnect();
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <BrandLogo provider={p.key} size="lg" />
        <DialogHeader><DialogTitle>Connect {p.name}</DialogTitle><DialogDescription>{p.summary}</DialogDescription></DialogHeader>
        <dl className="space-y-2.5"><Perm label="Tamba can read" text={p.reads} /><Perm label="Tamba can change" text={p.writes ?? "Nothing. This app is read-only."} /></dl>
        <p className="flex gap-2 text-sm text-muted-foreground"><LockKeyIcon className="mt-0.5 size-4 shrink-0" aria-hidden />In the real product you’d sign in on {p.name}’s own page. This demo skips that and uses sample data.</p>
        {connect.error && <p role="alert" className="text-sm text-destructive">{errorText(connect.error)}</p>}
        <DialogFooter><Button variant="outline" onClick={close}>Cancel</Button><Button disabled={connect.isPending} onClick={() => connect.mutate({ provider: p.key }, { onSuccess: () => { toast(`${p.name} is connected`); close(); } })}>{connect.isPending ? "Connecting…" : `Connect ${p.name}`}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
const Perm = ({ label, text }: { label: string; text: string }) => <div><dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-medium">{text}</dd></div>;

function CustomDialog({ close }: { close: () => void }) {
  const connect = useConnect();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add an MCP server</DialogTitle><DialogDescription>Only add servers you trust. Anything it changes will ask you first.</DialogDescription></DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); connect.mutate({ provider: "mcp", name: name.trim() || "My server", mcp_url: url.trim() }, { onSuccess: () => { toast("Server added"); close(); } }); }}>
          <label className="block space-y-1.5 text-sm font-medium">Name<Input name="name" autoComplete="off" autoFocus placeholder="Garden sensors" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block space-y-1.5 text-sm font-medium">Address<Input name="url" type="url" autoComplete="off" spellCheck={false} placeholder="https://tools.example.com/mcp" aria-invalid={!!connect.error || undefined} value={url} onChange={(e) => { setUrl(e.target.value); connect.reset(); }} className={cn(connect.error && "border-destructive")} /></label>
          {connect.error && <p role="alert" className="text-sm text-destructive">{errorText(connect.error)}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={!url.trim() || connect.isPending}>Add server</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
