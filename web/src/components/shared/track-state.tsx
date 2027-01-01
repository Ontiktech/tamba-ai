"use client";

import { CheckCircleIcon, HandPalmIcon, HourglassMediumIcon, LightbulbIcon, PauseCircleIcon, PlayCircleIcon, type Icon } from "@phosphor-icons/react";
import type { TrackState } from "@/contracts";
import { cn } from "@/lib/utils";

export const TRACK_STATES: Record<TrackState, { label: string; icon: Icon; tone: string }> = {
  waiting_you: { label: "Waiting for you", icon: HandPalmIcon, tone: "bg-needs-wash text-needs-ink" },
  active: { label: "Active", icon: PlayCircleIcon, tone: "bg-sage-wash text-sage-ink" },
  waiting_others: { label: "Waiting for others", icon: HourglassMediumIcon, tone: "bg-muted text-muted-foreground" },
  paused: { label: "Paused", icon: PauseCircleIcon, tone: "bg-muted text-muted-foreground" },
  finished: { label: "Finished", icon: CheckCircleIcon, tone: "bg-sage-wash text-sage-ink" },
  suggested: { label: "Suggested", icon: LightbulbIcon, tone: "bg-berry-wash text-berry-ink" },
};

export function TrackStateLabel({ state, className }: { state: TrackState; className?: string }) {
  const s = TRACK_STATES[state];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full pr-2.5 pl-1.5 text-xs font-semibold whitespace-nowrap", s.tone, className)}>
      <s.icon weight="fill" className="size-4" aria-hidden />
      {s.label}
    </span>
  );
}
