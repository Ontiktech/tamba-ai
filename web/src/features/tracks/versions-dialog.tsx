"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { PageBody } from "@/contracts";
import { RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePageVersions, usePrefs, useRestoreVersion } from "@/lib/api/hooks";
import { timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";

type Node = { type: string; text?: string; attrs?: Record<string, unknown>; content?: Node[] };
/** One line of text for each block, which is enough to see what changed. */
export function linesOf(body: PageBody): string[] {
  const text = (n: Node): string => n.text ?? (n.content ?? []).map(text).join("");
  const walk = (n: Node): string[] => {
    if (n.type === "taskItem") return [`${n.attrs?.checked ? "☑" : "☐"} ${text(n)}`];
    if (n.type === "listItem") return [`• ${text(n)}`];
    if (n.type === "tableRow") return [(n.content ?? []).map(text).filter(Boolean).join(", ")];
    if (n.type === "heading" || n.type === "paragraph") return [text(n)];
    return (n.content ?? []).flatMap(walk);
  };
  return walk(body as Node).filter(Boolean);
}
/** Longest common run of lines; what is left over was added or removed. */
export function diff(a: string[], b: string[]): { kind: "same" | "added" | "removed"; text: string }[] {
  const n = a.length, m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: ReturnType<typeof diff> = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push({ kind: "same", text: a[i] }); i++; j++; }
    else if (i < n && (j >= m || t[i + 1][j] >= t[i][j + 1])) out.push({ kind: "removed", text: a[i++] });
    else out.push({ kind: "added", text: b[j++] });
  }
  return out;
}

export function VersionsDialog({ pageId, open, onOpenChange }: { pageId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data } = usePageVersions(open ? pageId : null);
  const prefs = usePrefs();
  const restore = useRestoreVersion();
  const [picked, setPicked] = useState<number | null>(null);
  const current = data?.find((v) => v.version === picked) ?? data?.[0];
  const before = current && data?.find((v) => v.version < current.version);
  const lines = useMemo(() => (current ? diff(before ? linesOf(before.body) : [], linesOf(current.body)) : []), [current, before]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>Earlier versions</DialogTitle><DialogDescription>Pick one to see what changed in it.</DialogDescription></DialogHeader>
        {!data || !current ? <RowsSkeleton rows={3} /> : (
          <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
            <ul className="max-h-40 space-y-0.5 overflow-y-auto sm:max-h-96">
              {data.map((v) => <li key={v.version}><button type="button" aria-current={v === current || undefined} onClick={() => setPicked(v.version)} className={cn("w-full rounded-xl px-3 py-2 text-left", v === current ? "bg-berry-wash text-berry-ink" : "hover:bg-muted")}><span className="block font-medium">{v.note}</span><span className={cn("text-sm", v !== current && "text-muted-foreground")}>{v.author === "user" ? "You" : "Tamba"}, {timeAgo(v.created_at, prefs)}</span></button></li>)}
            </ul>
            <div className="min-w-0">
              <div tabIndex={0} role="region" aria-label="What changed" className="max-h-80 space-y-0.5 overflow-y-auto rounded-2xl border p-3 text-sm">
                {lines.map((l, i) => l.kind === "same" ? <p key={i} className="px-2 text-muted-foreground">{l.text}</p> : l.kind === "added" ? <ins key={i} className="block rounded-md bg-sage-wash px-2 text-sage-ink no-underline"><span className="sr-only">Added: </span><span aria-hidden>+ </span>{l.text}</ins> : <del key={i} className="block rounded-md bg-berry-wash px-2 text-berry-ink"><span className="sr-only">Removed: </span>{l.text}</del>)}
              </div>
              {current !== data[0] && <Button className="mt-3" variant="outline" disabled={restore.isPending} onClick={() => restore.mutate({ page_id: pageId, version: current.version }, { onSuccess: () => { onOpenChange(false); setPicked(null); toast("The page is back to that version"); } })}>Go back to this version</Button>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
