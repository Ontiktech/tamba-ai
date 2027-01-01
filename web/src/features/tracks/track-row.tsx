"use client";

import Link from "next/link";
import type { Track } from "@/contracts";
import { ThingTile } from "@/components/shared/thing-icon";
import { TrackStateLabel } from "@/components/shared/track-state";
import { Button } from "@/components/ui/button";
import { useAcceptTrack, useDeleteTrack, usePrefs } from "@/lib/api/hooks";
import { relativeDateTime, timeAgo } from "@/lib/time";

export function TrackRow({ t, dense }: { t: Track; dense?: boolean }) {
  const prefs = usePrefs();
  return (
    <Link href={`/tracks/${t.id}`} className="-mx-3 flex items-start gap-3.5 rounded-2xl px-3 py-3 transition-colors hover:bg-muted">
      <ThingTile name={t.icon} color={t.color} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="truncate font-semibold">{t.title}</span>
          {t.unread > 0 && <span className="tnum rounded-full bg-primary px-1.5 text-xs leading-5 font-bold text-primary-foreground">{t.unread}<span className="sr-only"> new</span></span>}
          {!t.built_in && <TrackStateLabel state={t.state} className="ml-auto" />}
        </span>
        <span className="mt-0.5 line-clamp-2 text-pretty text-muted-foreground">{t.status_line}</span>
        {(t.next_check_at || !dense) && !t.built_in && <span className="tnum mt-0.5 block text-sm text-muted-foreground">{t.next_check_at && t.state !== "paused" ? `Next check ${relativeDateTime(t.next_check_at, prefs)}` : `Changed ${timeAgo(t.finished_at ?? t.updated_at, prefs)}`}</span>}
      </span>
    </Link>
  );
}

/** Something Tamba noticed. It does nothing until the person says yes. */
export function SuggestedTrack({ t, onAccepted }: { t: Track; onAccepted?: (id: string) => void }) {
  const accept = useAcceptTrack();
  const drop = useDeleteTrack();
  const prefs = usePrefs();
  return (
    <article className="flex flex-col rounded-2xl border border-dashed border-input p-4">
      <div className="flex gap-3">
        <ThingTile name={t.icon} color={t.color} />
        <div className="min-w-0">
          <h3 className="font-sans text-[15px] font-semibold">{t.title}</h3>
          <p className="text-sm text-pretty text-muted-foreground">{t.brief} {t.status_line}</p>
        </div>
      </div>
      {t.evidence.map((e) => <p key={e.title} className="mt-3 text-sm text-muted-foreground">Seen in {e.source}: “{e.title}” from {e.from}, {timeAgo(e.at, prefs)}</p>)}
      <div className="mt-auto flex gap-2 pt-4">
        <Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(t.id, { onSuccess: () => onAccepted?.(t.id) })}>Follow this up</Button>
        <Button size="sm" variant="ghost" onClick={() => drop.mutate({ id: t.id, title: t.title })}>No thanks</Button>
      </div>
    </article>
  );
}
