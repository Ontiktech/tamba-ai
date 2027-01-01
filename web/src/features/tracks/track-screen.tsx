"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { ArrowLeftIcon, CheckCircleIcon, ClockCounterClockwiseIcon, DotsThreeIcon, HandPalmIcon, PauseIcon, PlayIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import type { Track } from "@/contracts";
import { ErrorState, RowsSkeleton } from "@/components/shared/states";
import { ThingTile } from "@/components/shared/thing-icon";
import { TrackStateLabel } from "@/components/shared/track-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrackConversation } from "@/features/chat/conversation";
import { Todos } from "@/features/home/todos";
import { useApprovals, useDeleteTrack, usePage, usePatchTrack, usePrefs, useTrack, useTrackLedger } from "@/lib/api/hooks";
import { relativeDateTime, timeAgo } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { PageEditor } from "./page-editor";
import { SuggestedTrack } from "./track-row";
import { VersionsDialog } from "./versions-dialog";

export function TrackScreen({ id }: { id: string }) {
  const { data: t, error, refetch } = useTrack(id);
  const { data: page } = usePage(id, !!t?.page_id);
  const { data: approvals } = useApprovals();
  const [versions, setVersions] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const router = useRouter();
  const [wide] = useState(() => window.innerWidth >= 1024);
  const [tab, setTab] = useState(wide ? "chat" : "page");

  if (error) return <ErrorState error={error} retry={() => void refetch()} className="pt-24" />;
  if (!t) return <RowsSkeleton className="mx-auto max-w-3xl p-8" />;
  if (t.state === "suggested")
    return <div className="mx-auto max-w-xl px-6 py-16"><h1 className="mb-4 text-3xl">A suggestion from Tamba</h1><SuggestedTrack t={t} /></div>;
  const waiting = approvals?.filter((a) => a.track_id === id && a.state === "waiting") ?? [];

  const pageView = (
    <>
      {waiting.map((a) => (
        <div key={a.id} className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-needs-wash py-2.5 pr-2.5 pl-4 text-needs-ink">
          <HandPalmIcon weight="fill" className="size-5 shrink-0" aria-hidden />
          <p className="flex-1 basis-52 font-medium">{a.title}</p>
          <Link href={`/review?id=${a.id}`} className={buttonVariants({ size: "sm" })}>Read and decide</Link>
        </div>
      ))}
      {page ? <PageEditor key={page.id} page={page} trackId={id} onReady={setEditor} /> : <div className="space-y-3"><Skeleton className="h-7 w-1/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /></div>}
    </>
  );
  return (
    <div className="flex h-full flex-col">
      <Header t={t} onVersions={() => setVersions(true)} onGone={() => router.push("/tracks")} />
      <div className="flex min-h-0 flex-1 border-t">
        {wide && <Outline editor={editor} />}
        {wide && <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain"><div className="mx-auto max-w-[760px] px-8 pt-4 pb-20">{pageView}</div></div>}
        <Tabs value={tab} onValueChange={(v) => setTab(v as string)} className={cn("flex min-h-0 flex-col gap-0", wide ? "w-[380px] shrink-0 border-l" : "w-full")}>
          <TabsList className="mx-4 mt-3 self-stretch">
            {!wide && <TabsTrigger value="page">Page</TabsTrigger>}
            <TabsTrigger value="chat">Chat</TabsTrigger><TabsTrigger value="activity">Activity</TabsTrigger><TabsTrigger value="about">About</TabsTrigger>
          </TabsList>
          {!wide && <TabsContent value="page" className="min-h-0 overflow-y-auto px-4 pt-3 pb-16">{pageView}</TabsContent>}
          <TabsContent value="chat" className="flex min-h-0 flex-col"><TrackConversation trackId={id} placeholder="Say something about this…" starters={["Any news?", "What do you need from me?"]} emptyTitle="Talk about this track" /></TabsContent>
          <TabsContent value="activity" className="min-h-0 overflow-y-auto px-5 py-4"><Activity id={id} /></TabsContent>
          <TabsContent value="about" className="min-h-0 overflow-y-auto px-5 py-4"><About t={t} /></TabsContent>
        </Tabs>
      </div>
      {page && <VersionsDialog pageId={page.id} open={versions} onOpenChange={setVersions} />}
    </div>
  );
}

function Header({ t, onVersions, onGone }: { t: Track; onVersions: () => void; onGone: () => void }) {
  const patch = usePatchTrack();
  const remove = useDeleteTrack();
  const prefs = usePrefs();
  const cheer = useUi((s) => s.cheer);
  const set = (state: Track["state"]) => patch.mutate({ id: t.id, patch: { state } }, { onSuccess: () => state === "finished" && cheer() });
  const resting = t.state === "paused" || t.state === "finished";
  return (
    <header className="px-4 pt-4 pb-4 sm:px-6">
      <div className="flex items-center gap-3">
        <Link href="/tracks" aria-label="All tracks" className={cn(buttonVariants({ size: "icon", variant: "ghost" }), "-ml-2")}><ArrowLeftIcon /></Link>
        <ThingTile name={t.icon} color={t.color} className="max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className="truncate text-2xl">{t.title}</h1>{!t.built_in && <TrackStateLabel state={t.state} />}</div>
          <p className="text-pretty text-muted-foreground max-sm:hidden">{t.status_line}{t.next_check_at && !resting && <span className="tnum"> Next check {relativeDateTime(t.next_check_at, prefs)}.</span>}</p>
        </div>
        {!t.built_in && (resting
          ? <Button variant="outline" disabled={patch.isPending} onClick={() => set("active")}><PlayIcon weight="fill" aria-hidden />{t.state === "paused" ? "Resume" : "Open again"}</Button>
          : <Button variant="outline" disabled={patch.isPending} onClick={() => set("finished")} className="max-sm:hidden"><CheckCircleIcon aria-hidden />Finish</Button>)}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label="Track actions" />}><DotsThreeIcon weight="bold" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {t.page_id && <DropdownMenuItem onClick={onVersions}><ClockCounterClockwiseIcon />Earlier versions</DropdownMenuItem>}
            {!t.built_in && !resting && <DropdownMenuItem onClick={() => set("paused")}><PauseIcon />Pause</DropdownMenuItem>}
            {!t.built_in && !resting && <DropdownMenuItem className="sm:hidden" onClick={() => set("finished")}><CheckCircleIcon />Finish</DropdownMenuItem>}
            {!t.built_in && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={() => remove.mutate({ id: t.id, title: t.title }, { onSuccess: onGone })}><TrashIcon />Move to bin</DropdownMenuItem></>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="mt-2 text-sm text-pretty text-muted-foreground sm:hidden">{t.status_line}{t.next_check_at && !resting && <span className="tnum"> Next check {relativeDateTime(t.next_check_at, prefs)}.</span>}</p>
    </header>
  );
}

function Outline({ editor }: { editor: Editor | null }) {
  const heads = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const out: { text: string; pos: number }[] = [];
      e?.state.doc.descendants((n, pos) => { if (n.type.name === "heading") out.push({ text: n.textContent, pos }); return false; });
      return out;
    },
  });
  if (!heads || heads.length < 2) return null;
  return (
    <nav aria-label="On this page" className="w-44 shrink-0 overflow-y-auto py-7 pl-6 max-2xl:hidden">
      <ul className="space-y-0.5 text-sm">{heads.map((h) => <li key={h.pos}><button type="button" className="w-full truncate rounded-lg px-2 py-1 text-left text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => (editor!.view.nodeDOM(h.pos) as HTMLElement | null)?.scrollIntoView({ behavior: "smooth", block: "start" })}>{h.text || "Untitled"}</button></li>)}</ul>
    </nav>
  );
}

function Activity({ id }: { id: string }) {
  const { data, error } = useTrackLedger(id);
  const prefs = usePrefs();
  if (error) return <ErrorState error={error} />;
  if (!data) return <RowsSkeleton rows={4} />;
  if (!data.length) return <p className="text-muted-foreground">Nothing has happened here yet.</p>;
  return (
    <ul className="divide-y">
      {data.map((e) => <li key={e.id} className="flex items-baseline justify-between gap-4 py-2.5"><span><span className={cn("block", e.undone_at && "text-muted-foreground line-through")}>{e.summary}</span><span className="text-sm text-muted-foreground">{e.actor === "user" ? "You" : "Tamba"}, {timeAgo(e.created_at, prefs)}</span></span>{e.credits > 0 && <span className="tnum shrink-0 text-sm text-muted-foreground">{e.credits} credits</span>}</li>)}
    </ul>
  );
}

function About({ t }: { t: Track }) {
  const patch = usePatchTrack();
  const [rule, setRule] = useState("");
  const share = useMemo(() => Math.min(1, t.credits_this_week / Math.max(1, t.weekly_cap)), [t]);
  return (
    <div className="space-y-7">
      <section><h2 className="text-base">What this is for</h2><p className="mt-1 text-pretty text-muted-foreground">{t.brief}</p>{t.check_rule && <p className="mt-2 text-muted-foreground">Checks: {t.check_rule.charAt(0).toLowerCase() + t.check_rule.slice(1)}</p>}</section>
      <section>
        <h2 className="text-base">Ground rules</h2>
        <ul className="mt-1.5 space-y-1">{t.rules.map((r) => <li key={r} className="flex items-center justify-between gap-2 rounded-xl bg-muted py-1 pr-1 pl-3"><span>{r}</span>{!t.built_in && <Button size="icon-xs" variant="ghost" aria-label={`Remove rule: ${r}`} onClick={() => patch.mutate({ id: t.id, patch: { rules: t.rules.filter((x) => x !== r) } })}><XIcon /></Button>}</li>)}</ul>
        {!t.built_in && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (rule.trim()) { patch.mutate({ id: t.id, patch: { rules: [...new Set([...t.rules, rule.trim()])] } }); setRule(""); } }}><Input name="rule" autoComplete="off" aria-label="Add a rule" placeholder="Add a rule" value={rule} onChange={(e) => setRule(e.target.value)} /><Button type="submit" variant="outline" className="h-10" disabled={!rule.trim()}>Add</Button></form>}
      </section>
      <section><h2 className="text-base">To do</h2><Todos trackId={t.id} /></section>
      {!t.built_in && (
        <section>
          <h2 className="text-base">Credits this week</h2>
          <p className="tnum mt-1 text-muted-foreground">{t.credits_this_week} of {t.weekly_cap}. Tamba stops and asks when it reaches the limit.</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-sage" style={{ width: `${share * 100}%` }} /></div>
          <div className="mt-2.5 flex items-center gap-1.5" role="group" aria-label="Weekly limit">{[150, 300, 600].map((n) => <Button key={n} size="xs" variant={t.weekly_cap === n ? "secondary" : "outline"} aria-pressed={t.weekly_cap === n} onClick={() => patch.mutate({ id: t.id, patch: { weekly_cap: n } })}>{n}</Button>)}</div>
        </section>
      )}
    </div>
  );
}
