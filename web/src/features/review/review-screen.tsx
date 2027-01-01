"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { EyeIcon, PencilSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Approval, ApprovalArgs } from "@/contracts";
import { BrandLogo } from "@/components/brand-logo";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "@/features/shell/providers";
import { useApprovals, useDecide, usePrefs, useTracks } from "@/lib/api/hooks";
import { capitalise, relativeDateTime, timeAgo, timeLeft } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { ApprovalEditor, ApprovalOutcome, ApprovalPreview, DECLINE, VERB } from "./approval-parts";

export function ReviewScreen() {
  const { data, error, refetch } = useApprovals();
  const [id, setId] = useQueryState("id", parseAsString);
  const waiting = data?.filter((a) => a.state === "waiting") ?? [];
  const moving = data?.filter((a) => a.state === "approved" || a.state === "running") ?? [];
  const past = (data ?? []).filter((a) => !["waiting", "approved", "running"].includes(a.state)).sort((a, b) => (b.decided_at ?? b.expires_at).localeCompare(a.decided_at ?? a.expires_at));
  const queue = [...waiting, ...moving];
  const picked = data?.find((a) => a.id === id) ?? queue[0] ?? null;
  return (
    <Screen title="Review" lead="Anything that leaves Tamba under your name waits here until you say yes." width="max-w-6xl">
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton /> : (
        <div className="grid items-start gap-8 lg:grid-cols-[300px_1fr]">
          <div>
            {queue.length > 0 && (
              <ul className="space-y-1" aria-label="Waiting for you">
                {queue.map((a) => (
                  <li key={a.id}>
                    <button type="button" aria-current={picked?.id === a.id || undefined} onClick={() => void setId(a.id)} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", picked?.id === a.id ? "bg-berry-wash text-berry-ink" : "hover:bg-muted")}>
                      <BrandLogo provider={a.provider} size="sm" />
                      <span className="min-w-0"><span className="block leading-snug font-semibold">{a.title}</span><span className={cn("tnum text-sm", picked?.id !== a.id && "text-muted-foreground")}>{a.state === "waiting" ? `Expires ${timeLeft(a.expires_at)}` : "Going now"}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {past.length > 0 && (
              <section className={cn(queue.length > 0 && "mt-7")}>
                <h2 className="px-3 text-base">Decided</h2>
                <ul className="mt-1 space-y-0.5">{past.slice(0, 12).map((a) => <Past key={a.id} a={a} here={picked?.id === a.id} pick={() => void setId(a.id)} />)}</ul>
              </section>
            )}
          </div>
          {picked ? <Detail key={picked.id} a={picked} next={() => void setId(null)} /> : <EmptyState mood="happy" title="Nothing waiting">When Tamba wants to send, post or change something outside your own calendar, you’ll read it here first.</EmptyState>}
        </div>
      )}
    </Screen>
  );
}

const WORD = { done: "Done", declined: "You said no", failed: "Didn’t go through", expired: "Expired", approved: "", running: "", waiting: "" };
function Past({ a, here, pick }: { a: Approval; here: boolean; pick: () => void }) {
  const prefs = usePrefs();
  return (
    <li><button type="button" onClick={pick} aria-current={here || undefined} className={cn("w-full rounded-xl px-3 py-1.5 text-left transition-colors", here ? "bg-muted" : "hover:bg-muted")}><span className="block truncate font-medium">{a.title}</span><span className={cn("text-sm", a.state === "failed" ? "text-destructive" : "text-muted-foreground")}>{WORD[a.state]}, {timeAgo(a.decided_at ?? a.expires_at, prefs)}</span></button></li>
  );
}

function Detail({ a, next }: { a: Approval; next: () => void }) {
  const prefs = usePrefs();
  useNow();
  const decide = useDecide();
  const cheer = useUi((s) => s.cheer);
  const { data: tracks } = useTracks();
  const track = tracks?.find((t) => t.id === a.track_id);
  const [args, setArgs] = useState<ApprovalArgs>(a.args);
  const [editing, setEditing] = useState(false);
  const [widen, setWiden] = useState(false);
  const [no, setNo] = useState(false);
  const [why, setWhy] = useState("");
  const [was, setWas] = useState(a.args_hash);
  // Tamba may redraft while this is open. Show the new text, never approve the old one unseen.
  if (was !== a.args_hash) { setWas(a.args_hash); setArgs(a.args); setEditing(false); }
  const changed = JSON.stringify(args) !== JSON.stringify(a.args);
  const waiting = a.state === "waiting";
  const bad = args.kind === "email" ? !/^\S+@\S+\.\S+$/.test(args.to) || !args.body.trim() : args.kind === "task" ? !args.title.trim() : args.kind === "post" ? !args.body.trim() : false;
  useEffect(() => { if (a.state === "done") cheer(); }, [a.state, cheer]);

  return (
    <article aria-label={a.title} className="min-w-0">
      <header className="flex items-start gap-4">
        <BrandLogo provider={a.provider} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl leading-tight">{a.title}</h2>
          <p className="mt-1 text-pretty text-muted-foreground">{a.reason}</p>
          {track && <Link href={`/tracks/${track.id}`} className="mt-1 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">{track.title}</Link>}
        </div>
      </header>
      <div className="mt-5 rounded-2xl border bg-card p-5">
        {editing ? <ApprovalEditor args={args} onChange={setArgs} /> : <ApprovalPreview args={args} />}
        {waiting && (
          <div className="mt-4 flex items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => setEditing(!editing)}>{editing ? <EyeIcon aria-hidden /> : <PencilSimpleIcon aria-hidden />}{editing ? "See it as it goes out" : "Edit"}</Button>
            {changed && <><span className="text-sm text-muted-foreground">You changed this</span><Button size="sm" variant="ghost" onClick={() => setArgs(a.args)}>Undo changes</Button></>}
          </div>
        )}
      </div>
      <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        <div><dt className="font-semibold">What happens</dt><dd className="text-muted-foreground">{a.consequence}. Uses {a.account_label}</dd></div>
        <div><dt className="font-semibold">What Tamba read</dt><dd className="text-muted-foreground">{a.read.join("; ")}</dd></div>
        <div><dt className="font-semibold">Expires</dt><dd className="tnum text-muted-foreground">{capitalise(relativeDateTime(a.expires_at, prefs))}. After that nothing happens.</dd></div>
      </dl>
      {waiting ? (
        <div className="mt-6 border-t pt-5">
          {a.widen && !no && (
            <label className="mb-5 flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={widen} onChange={(e) => setWiden(e.target.checked)} />
              <span><span className="block font-medium">{a.widen.label}</span><span className="text-sm text-muted-foreground">Up to {a.widen.max}, until {relativeDateTime(a.widen.until, prefs)}. Nothing else changes.</span></span>
            </label>
          )}
          {no ? (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); decide.mutate({ id: a.id, decision: "decline", args_hash: a.args_hash, reason: why }, { onSuccess: next }); }}>
              <label className="block space-y-1.5"><span className="font-medium">Why not? <span className="font-normal text-muted-foreground">You can leave this empty. It helps next time.</span></span><Textarea name="reason" rows={2} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Too soon, I’ll call them instead…" /></label>
              <div className="flex gap-2"><Button type="submit" disabled={decide.isPending}>{DECLINE[a.args.kind]}</Button><Button type="button" variant="ghost" onClick={() => setNo(false)}>Back</Button></div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="lg" disabled={decide.isPending || bad} onClick={() => decide.mutate({ id: a.id, decision: "approve", args: changed ? args : undefined, args_hash: a.args_hash, widen }, { onSuccess: () => setEditing(false) })}>{VERB[a.args.kind]}</Button>
              <Button size="lg" variant="outline" onClick={() => setNo(true)}>{DECLINE[a.args.kind]}</Button>
              {bad && <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive"><WarningCircleIcon aria-hidden className="size-4" />{args.kind === "email" ? "Check the address and the message." : "This can’t be empty."}</p>}
              <p className="text-sm text-muted-foreground sm:ml-2">You have ten seconds to stop it afterwards.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-5"><ApprovalOutcome approval={a} className="flex-1" /><Button size="sm" variant="ghost" onClick={next}>Next one</Button></div>
      )}
    </article>
  );
}
