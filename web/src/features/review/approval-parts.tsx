"use client";

import { useEffect, useState } from "react";
import { ArrowRightIcon, CalendarBlankIcon, UsersIcon } from "@phosphor-icons/react";
import type { Approval, ApprovalArgs } from "@/contracts";
import { DateField, TimeField } from "@/components/shared/date-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDecide, usePrefs } from "@/lib/api/hooks";
import { formatDateOnly, formatDay, formatRange, localToUtc, utcToLocal } from "@/lib/time";
import { cn } from "@/lib/utils";

/** The button names the act, so nobody has to guess what "Approve" does. */
export const VERB: Record<ApprovalArgs["kind"], string> = { email: "Send email", task: "Add task", event_move: "Move event", post: "Post message" };
export const DECLINE: Record<ApprovalArgs["kind"], string> = { email: "Don’t send", task: "Don’t add", event_move: "Leave it", post: "Don’t post" };

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex gap-3 text-sm">
    <dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
    <dd className="min-w-0 flex-1 break-words">{children}</dd>
  </div>
);

/** Shows exactly what would happen, in the shape it would have. */
export function ApprovalPreview({ args, short }: { args: ApprovalArgs; short?: boolean }) {
  const prefs = usePrefs();
  switch (args.kind) {
    case "email":
      return (
        <div>
          <dl className="space-y-1">
            {!short && <Row label="From">{args.from}</Row>}
            <Row label="To">{args.to_name}{!short && <span className="text-muted-foreground"> ({args.to})</span>}</Row>
            <Row label="Subject"><span className="font-semibold">{args.subject}</span></Row>
          </dl>
          <p className={cn("mt-3 border-t pt-3 whitespace-pre-line text-pretty", short && "line-clamp-3 text-sm text-muted-foreground")}>{args.body}</p>
        </div>
      );
    case "post":
      return (
        <div>
          <dl><Row label="Channel"><span className="font-semibold">{args.channel}</span> in {args.app}</Row></dl>
          <p className={cn("mt-3 border-t pt-3 whitespace-pre-line", short && "line-clamp-3 text-sm text-muted-foreground")}>{args.body}</p>
        </div>
      );
    case "task":
      return (
        <div className="flex gap-3">
          <span className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-input" aria-hidden />
          <div className="min-w-0">
            <p className="font-semibold">{args.title}</p>
            {args.notes && <p className="mt-0.5 text-sm text-pretty text-muted-foreground">{args.notes}</p>}
            <p className="mt-1.5 text-sm text-muted-foreground">{args.list} list in {args.app}{args.due_date && `, due ${formatDateOnly(args.due_date)}`}</p>
          </div>
        </div>
      );
    case "event_move":
      return (
        <div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <When label="Now" a={args.from_start} b={args.from_end} old prefs={prefs} />
            <ArrowRightIcon weight="bold" className="size-4 text-muted-foreground" aria-label="moves to" />
            <When label="New time" a={args.to_start} b={args.to_end} prefs={prefs} />
          </div>
          {args.guests.length > 0 && !short && (
            <div className="mt-3 border-t pt-3">
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><UsersIcon className="size-4" aria-hidden /> {args.guests.join(", ")} will get this note</p>
              <p className="mt-2 text-pretty">{args.message}</p>
            </div>
          )}
        </div>
      );
  }
}

function When({ label, a, b, old, prefs }: { label: string; a: string; b: string; old?: boolean; prefs: { time_zone: string; hour_24: boolean } }) {
  return (
    <div className={cn("flex items-center gap-2.5", old && "text-muted-foreground")}>
      <CalendarBlankIcon weight={old ? "regular" : "duotone"} className={cn("size-6", !old && "text-primary")} aria-hidden />
      <div>
        <p className="sr-only">{label}</p>
        <p className={cn("leading-tight", old ? "line-through decoration-1" : "font-semibold")}>{formatDay(a, prefs.time_zone)}</p>
        <p className="tnum text-sm">{formatRange(a, b, prefs)}</p>
      </div>
    </div>
  );
}

/** Every part of the proposal can be changed before it runs. */
export function ApprovalEditor({ args, onChange }: { args: ApprovalArgs; onChange: (a: ApprovalArgs) => void }) {
  const { time_zone } = usePrefs();
  const field = "block space-y-1.5 text-sm font-medium";
  switch (args.kind) {
    case "email":
      return (
        <div className="space-y-4">
          <label className={field}>To<Input type="email" name="to" autoComplete="off" spellCheck={false} value={args.to} onChange={(e) => onChange({ ...args, to: e.target.value, to_name: e.target.value })} /></label>
          <label className={field}>Subject<Input name="subject" autoComplete="off" value={args.subject} onChange={(e) => onChange({ ...args, subject: e.target.value })} /></label>
          <label className={field}>Message<Textarea name="message" rows={10} className="leading-relaxed" value={args.body} onChange={(e) => onChange({ ...args, body: e.target.value })} /></label>
        </div>
      );
    case "post":
      return <label className={field}>Message for {args.channel}<Textarea name="message" rows={6} value={args.body} onChange={(e) => onChange({ ...args, body: e.target.value })} /></label>;
    case "task":
      return (
        <div className="space-y-4">
          <label className={field}>Task<Input name="task" autoComplete="off" value={args.title} onChange={(e) => onChange({ ...args, title: e.target.value })} /></label>
          <div className={field}>Due<div><DateField label="Due" value={args.due_date} onChange={(due_date) => onChange({ ...args, due_date })} clearable /></div></div>
          <label className={field}>Notes<Textarea name="notes" rows={3} value={args.notes ?? ""} onChange={(e) => onChange({ ...args, notes: e.target.value || null })} /></label>
        </div>
      );
    case "event_move": {
      const length = Date.parse(args.to_end) - Date.parse(args.to_start);
      const local = utcToLocal(args.to_start, time_zone);
      const move = (to: string) => {
        const to_start = localToUtc(to, time_zone);
        onChange({ ...args, to_start, to_end: new Date(Date.parse(to_start) + length).toISOString() });
      };
      return (
        <div className="space-y-4">
          <div className={field}>
            New start
            <div className="flex gap-2">
              <DateField label="New date" value={local.slice(0, 10)} onChange={(d) => d && move(`${d}T${local.slice(11)}`)} />
              <TimeField label="New start time" value={local.slice(11)} onChange={(t) => move(`${local.slice(0, 10)}T${t}`)} />
            </div>
          </div>
          <label className={field}>Note to guests<Textarea name="note" rows={3} value={args.message} onChange={(e) => onChange({ ...args, message: e.target.value })} /></label>
        </div>
      );
    }
  }
}

/** What happened after the decision, with the ten seconds to change your mind. */
export function ApprovalOutcome({ approval: a, className }: { approval: Approval; className?: string }) {
  const decide = useDecide();
  const [now, setNow] = useState(() => Date.now());
  const ticking = a.state === "approved" && !!a.undo_until;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [ticking]);
  if (a.state === "waiting") return null;
  const left = a.undo_until ? Math.max(0, Math.ceil((Date.parse(a.undo_until) - now) / 1000)) : 0;
  const doing = { email: "Sending", task: "Adding", event_move: "Moving", post: "Posting" }[a.args.kind];
  return (
    <div role="status" className={cn("flex min-h-9 flex-wrap items-center justify-between gap-2 text-sm", className)}>
      {a.state === "approved" && (
        <>
          <span className="tnum font-semibold">{left > 0 ? `${doing} in ${left} s` : `${doing}…`}</span>
          <Button size="sm" variant="outline" disabled={left === 0 || decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: "stop", args_hash: a.args_hash })}>Stop it</Button>
        </>
      )}
      {a.state === "running" && <span className="font-semibold">{doing}…</span>}
      {a.state === "done" && <span className="font-semibold text-sage-ink">{a.result}</span>}
      {a.state === "failed" && <span className="font-semibold text-destructive">Didn’t go through. {a.result}</span>}
      {a.state === "declined" && <span className="text-muted-foreground">You said no{a.decline_reason ? `: “${a.decline_reason}”` : ". Nothing was changed."}</span>}
      {a.state === "expired" && <span className="text-muted-foreground">Expired before you decided. Nothing was changed.</span>}
    </div>
  );
}
