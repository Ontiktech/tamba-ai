/** Business rules shared by the request handlers and the simulated assistant. */
import type {
  Approval, ApprovalArgs, CalendarEvent, EventInput, EventPatch, LedgerEntry, Message, MessagePart, RepeatScope, Usage,
} from "@/contracts";
import { dayKey, dayStart, localToUtc, shiftDay, todayKey, utcToLocal } from "@/lib/time";
import { formatDay, formatTime } from "@/lib/time";
import { iconFor } from "@/lib/parse/event-phrase";
import type { Span } from "@/lib/time/free-slots";
import { db, nowIso, uid } from "./db";
import { hashArgs } from "./policy";
import { endBefore, expand, localStart, occurrenceOf, shiftRuleDays, splitOccurrenceId, strip, type EventRow } from "./recurrence";

export class Problem extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly action: string | null = null, readonly current?: unknown) {
    super(message);
  }
}
const missing = (what: string) => new Problem(404, "not_found", `That ${what} no longer exists.`, "Go back and refresh the list.");

/* ---------- Events ---------- */

export const eventsBetween = (from: number, to: number) => expand(db.all("events"), from, to);

export function findEvent(id: string): CalendarEvent | null {
  const row = db.get("events", id);
  if (row) return strip(row);
  const occ = splitOccurrenceId(id);
  const series = occ && db.get("events", occ.series);
  return series ? occurrenceOf(series, occ.local) : null;
}

const spanOf = (e: CalendarEvent): Span =>
  e.all_day
    ? { start: dayStart(e.start_date!, e.time_zone).getTime(), end: dayStart(e.end_date!, e.time_zone).getTime() }
    : { start: +new Date(e.start_at!), end: +new Date(e.end_at!) };

const isBusy = (e: CalendarEvent) =>
  !e.all_day && e.status === "confirmed" && !e.attendees.some((a) => a.is_self && a.response === "no") &&
  db.get("calendars", e.calendar_id)?.visible !== false;

export function conflictsFor(e: CalendarEvent): CalendarEvent[] {
  if (e.all_day) return [];
  const s = spanOf(e);
  return eventsBetween(s.start, s.end).filter((o) => o.id !== e.id && isBusy(o));
}

export const busySpans = (from: number, to: number): Span[] => eventsBetween(from, to).filter(isBusy).map(spanOf);

function timesFrom(input: { start?: string; end?: string; all_day?: boolean; time_zone?: string }, base: CalendarEvent) {
  const tz = input.time_zone ?? base.time_zone;
  const allDay = input.all_day ?? base.all_day;
  if (input.start === undefined && input.end === undefined && input.all_day === undefined) return {};
  const start = input.start ?? (allDay ? base.start_date! : utcToLocal(base.start_at!, tz));
  const end = input.end ?? (allDay ? base.end_date! : utcToLocal(base.end_at!, tz));
  if (allDay) {
    const s = start.slice(0, 10);
    const e = end.slice(0, 10);
    return { all_day: true, start_date: s, end_date: e > s ? e : shiftDay(s, 1), start_at: null, end_at: null, time_zone: tz };
  }
  const start_at = localToUtc(start, tz);
  const end_at = localToUtc(end, tz);
  if (end_at <= start_at) throw new Problem(422, "bad_range", "The end has to be after the start.", "Choose a later end time.");
  return { all_day: false, start_at, end_at, start_date: null, end_date: null, time_zone: tz };
}

const when = (e: CalendarEvent) =>
  e.all_day ? formatDay(dayStart(e.start_date!, e.time_zone), e.time_zone) : `${formatDay(e.start_at!, db.account.time_zone)}, ${formatTime(e.start_at!, db.account)}`;

type Actor = { actor: "user" | "assistant"; credits?: number; track_id?: string | null };
const byUser: Actor = { actor: "user" };

export function createEvent(input: EventInput, who: Actor = byUser) {
  const cal = db.get("calendars", input.calendar_id);
  if (!cal) throw missing("calendar");
  if (!cal.writable) throw new Problem(403, "read_only", `${cal.name} is read-only.`, "Choose another calendar.");
  const title = input.title.trim() || "Untitled";
  const blank: EventRow = {
    id: uid("ev"), calendar_id: cal.id, title, notes: null, location: null, meeting_url: null, color: null, icon: iconFor(title), all_day: false,
    start_at: null, end_at: null, start_date: null, end_date: null, time_zone: input.time_zone, rrule: null, series_id: null, original_start: null,
    status: "confirmed", outcome: null, attendees: [], reminders: [], track_id: who.track_id ?? null, recommended: false, version: 1, deleted_at: null, exdates: [],
  };
  const row: EventRow = {
    ...blank, notes: input.notes ?? null, location: input.location ?? null, meeting_url: input.meeting_url ?? null, color: input.color ?? null,
    icon: input.icon ?? blank.icon, rrule: input.rrule ?? null, attendees: input.attendees ?? [],
    reminders: (input.reminders ?? []).map((r) => ({ ...r, id: uid("rem") })), ...timesFrom({ ...input, all_day: input.all_day ?? false }, blank),
  };
  const entry = db.act({ tool: "event_create", summary: `Added ${title}, ${when(row)}`, ...who }, (tx) => tx.put("events", row));
  const event = row.rrule ? occurrenceOf(row, localStart(row)) : strip(row);
  return { event, conflicts: conflictsFor(event), undo_id: entry.id };
}

export function patchEvent(id: string, patch: EventPatch, who: Actor = byUser) {
  const scope: RepeatScope = patch.scope ?? "this";
  const occ = splitOccurrenceId(id);
  const own = db.get("events", id);
  const series = !own && occ ? db.get("events", occ.series) : undefined;
  const target = own ?? series;
  if (!target || target.deleted_at) throw missing("event");
  const current = own ? strip(own) : occurrenceOf(series!, occ!.local);
  if (patch.version !== target.version)
    throw new Problem(409, "stale", "This event changed somewhere else first.", "Look at the latest version, then save again.", current);
  if (!db.get("calendars", target.calendar_id)?.writable) throw new Problem(403, "read_only", "This calendar is read-only.", "Duplicate the event into your own calendar.");

  const { version: _v, scope: _s, start, end, all_day, time_zone, reminders, ...rest } = patch;
  void _v; void _s;
  const times = timesFrom({ start, end, all_day, time_zone }, current);
  const fields = {
    ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)),
    ...(reminders ? { reminders: reminders.map((r) => ({ ...r, id: r.id ?? uid("rem") })) } : {}),
  } as Partial<EventRow>;
  if (fields.title && !patch.icon) fields.icon = iconFor(fields.title);

  let result!: EventRow;
  const moved = "start_at" in times || "start_date" in times;
  const next = { ...current, ...fields, ...times } as CalendarEvent;
  const verb = moved ? "Moved" : "Changed";
  const entry = db.act({ tool: "event_update", summary: `${verb} ${next.title}${moved ? ` to ${when(next)}` : ""}`, ...who }, (tx) => {
    if (!series) {
      result = { ...own!, ...fields, ...times, version: own!.version + 1 };
      tx.put("events", result);
    } else if (scope === "this") {
      result = { ...current, ...fields, ...times, rrule: null, version: series.version + 1, exdates: [] };
      tx.put("events", { ...series, exdates: [...series.exdates, occ!.local] });
      tx.put("events", result);
    } else {
      const was = localStart(current);
      const nowLocal = localStart(next);
      const days = Math.round((Date.parse(nowLocal.slice(0, 10)) - Date.parse(was.slice(0, 10))) / 86_400_000);
      const rrule = fields.rrule !== undefined ? fields.rrule : shiftRuleDays(series.rrule!, days);
      if (scope === "all") {
        // Keep the first date, apply the new time of day and any day shift
        const first = shiftDay(localStart(series).slice(0, 10), days);
        const length = next.all_day ? 0 : +new Date(next.end_at!) - +new Date(next.start_at!);
        const startAt = next.all_day ? null : localToUtc(`${first}T${nowLocal.slice(11)}`, next.time_zone);
        result = {
          ...series, ...fields, rrule, version: series.version + 1, all_day: next.all_day, time_zone: next.time_zone,
          start_at: startAt, end_at: startAt && new Date(+new Date(startAt) + length).toISOString(),
          start_date: next.all_day ? first : null, end_date: next.all_day ? shiftDay(first, 1) : null,
          exdates: series.exdates.map((x) => (x.length > 10 && nowLocal.length > 10 ? `${shiftDay(x.slice(0, 10), days)}T${nowLocal.slice(11)}` : shiftDay(x.slice(0, 10), days))),
        };
        tx.put("events", result);
      } else {
        tx.put("events", { ...series, rrule: endBefore(series.rrule!, occ!.local), version: series.version + 1 });
        result = { ...series, ...fields, ...times, id: uid("ev"), rrule, series_id: null, original_start: null, version: 1, exdates: series.exdates.filter((x) => x > occ!.local) };
        tx.put("events", result);
      }
    }
  });
  const event = result.rrule ? occurrenceOf(result, scope === "all" ? localStart(next) : localStart(result)) : strip(result);
  return { event, conflicts: conflictsFor(event), undo_id: entry.id };
}

export function removeEvent(id: string, scope: RepeatScope = "this", who: Actor = byUser) {
  const occ = splitOccurrenceId(id);
  const own = db.get("events", id);
  const series = !own && occ ? db.get("events", occ.series) : undefined;
  const target = own ?? series;
  if (!target) throw missing("event");
  const shown = own ? strip(own) : occurrenceOf(series!, occ!.local);
  const entry = db.act({ tool: "event_delete", summary: `Moved ${target.title} to the bin`, ...who }, (tx) => {
    if (own) tx.put("events", { ...own, deleted_at: nowIso() });
    else if (scope === "all") tx.put("events", { ...series!, deleted_at: nowIso() });
    else if (scope === "following") tx.put("events", { ...series!, rrule: endBefore(series!.rrule!, occ!.local), version: series!.version + 1 });
    else {
      tx.put("events", { ...series!, exdates: [...series!.exdates, occ!.local] });
      tx.put("events", { ...shown, rrule: null, exdates: [], deleted_at: nowIso() });
    }
  });
  const inChat = db.all("messages").some((x) => x.track_id === null && x.parts.some((q) => q.type === "event" && q.event_id === id));
  if (who.actor === "user" && inChat) {
    // Tamba notices changes made by hand
    setTimeout(() => {
      if (!db.get("events", id)?.deleted_at) return;
      say({ text: `I saw you deleted **${target.title}**. It stays in the bin for 30 days if you change your mind.` });
    }, 11_000);
  }
  return { undo_id: entry.id, event: shown };
}

/* ---------- Messages ---------- */

interface Where { track_id?: string | null; event_id?: string | null }

/** Post a finished message from Tamba. */
export function say({ text, parts = [], track_id = null, event_id = null, credits = 0 }: { text: string; parts?: MessagePart[]; credits?: number } & Where): Message {
  const msg: Message = {
    id: uid("msg"), track_id, event_id, reply_to: null, author: "assistant", parts: [{ type: "text", text }, ...parts],
    reaction: null, streaming: false, credits, created_at: nowIso(),
  };
  db.write("messages", msg, false);
  db.emit({ type: "message", message: msg });
  const track = track_id && db.get("tracks", track_id);
  if (track) db.write("tracks", { ...track, unread: track.unread + 1, updated_at: nowIso() });
  return msg;
}

/* ---------- Usage ---------- */

export const ALLOWANCE = { free: 700, plus: 20_000, pro: 60_000 } as const;

export function usage(): Usage {
  const tz = db.account.time_zone;
  const today = todayKey(tz);
  const plan = db.account.plan;
  const period = plan === "free" ? "day" : "week";
  const daily = Array.from({ length: 7 }, (_, i) => ({ date: shiftDay(today, i - 6), credits: 0 }));
  const entries = db.all("ledger");
  for (const e of entries) {
    const slot = daily.find((x) => x.date === dayKey(e.created_at, tz));
    if (slot) slot.credits += e.credits;
  }
  return {
    plan, period, allowance: ALLOWANCE[plan], used: period === "day" ? daily[6].credits : daily.reduce((s, x) => s + x.credits, 0),
    resets_at: dayStart(shiftDay(today, period === "day" ? 1 : 7), tz).toISOString(), daily,
    entries: entries.filter((e) => e.credits > 0 && e.tool !== "daily_total").sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 60).map(publicEntry),
  };
}
export const publicEntry = ({ undo: _u, ...e }: LedgerEntry & { undo?: unknown }): LedgerEntry => (void _u, e);

/* ---------- Approvals ---------- */

const UNDO_MS = 10_000;

export function propose(a: Pick<Approval, "tool" | "risk" | "provider" | "title" | "reason" | "read" | "consequence"> & { args: ApprovalArgs } & Partial<Approval>): Approval {
  const conn = db.all("connections").find((c) => c.provider === a.provider);
  const row: Approval = {
    id: uid("apr"), run_id: uid("run"), track_id: null, account_label: conn?.account_label ?? db.account.email, widen: null, state: "waiting",
    created_at: nowIso(), expires_at: new Date(Date.now() + 72 * 3_600_000).toISOString(), decided_at: null, undo_until: null, decline_reason: null, result: null,
    ...a, args_hash: hashArgs(a.args),
  };
  db.write("approvals", row);
  if (row.track_id) setTrack(row.track_id, { state: "waiting_you", status_line: `Waiting for you: ${row.title.charAt(0).toLowerCase()}${row.title.slice(1)}.` });
  return row;
}

export function setTrack(id: string, x: Partial<import("@/contracts").Track>) {
  const t = db.get("tracks", id);
  if (t) db.write("tracks", { ...t, ...x, updated_at: nowIso() });
}

const DONE_TEXT: Record<ApprovalArgs["kind"], (a: ApprovalArgs) => string> = {
  email: (a) => `Sent to ${(a as { to_name: string }).to_name}`,
  task: (a) => `Added to ${(a as { list: string }).list} in ${(a as { app: string }).app}`,
  event_move: () => "Moved, and the guests were told",
  post: (a) => `Posted in ${(a as { channel: string }).channel}`,
};

function execute(id: string) {
  const a = db.get("approvals", id);
  if (!a || a.state !== "approved") return;
  // The world may have changed since it was approved
  const fail = (why: string) => {
    db.write("approvals", { ...a, state: "failed", undo_until: null, result: why });
    db.emit({ type: "notice", title: "That didn’t go through", detail: why, href: `/review?id=${id}` });
  };
  if (hashArgs(a.args) !== a.args_hash) return fail("What was about to run didn’t match what you approved, so Tamba stopped.");
  const conn = db.all("connections").find((c) => c.provider === a.provider);
  if (conn && (conn.status !== "ok" || conn.write_policy === "never")) return fail(`${a.account_label} isn’t allowed to do this yet. Fix it in Connections, then try again.`);

  db.write("approvals", { ...a, state: "running", undo_until: null });
  setTimeout(() => {
    const args = a.args;
    if (args.kind === "event_move") {
      const row = db.get("events", args.event_id);
      if (!row || row.deleted_at) return fail("The event is no longer in your calendar.");
      const tz = row.time_zone;
      patchEvent(row.id, { version: row.version, start: utcToLocal(args.to_start, tz), end: utcToLocal(args.to_end, tz) }, { actor: "assistant" });
    }
    const result = DONE_TEXT[args.kind](args);
    db.write("approvals", { ...a, state: "done", undo_until: null, result });
    db.act({ tool: a.tool, summary: `${result}`, actor: "assistant", approval_id: a.id, track_id: a.track_id, credits: 6, undoable: false }, () => {});
    if (a.track_id) {
      if (args.kind === "email") {
        setTrack(a.track_id, { state: "waiting_others", status_line: `Waiting for ${args.to_name} to reply.` });
        tickTask(a.track_id, /follow up|nudge|chase/i);
      } else {
        setTrack(a.track_id, { state: "active", status_line: `${result}. Nothing needed from you.` });
        tickTask(a.track_id, /cake|order|add/i);
      }
      say({ text: `${result}. ${args.kind === "email" ? "I’ll look for a reply at the next check." : "I’ve updated the page."}`, track_id: a.track_id });
    }
    db.emit({ type: "notice", title: result, detail: a.title, href: a.track_id ? `/tracks/${a.track_id}` : null });
  }, 900);
}

/** Tick the first open checklist item that matches, and keep a page version. */
function tickTask(trackId: string, re: RegExp) {
  const page = db.all("pages").find((x) => x.track_id === trackId);
  if (!page) return;
  const body = structuredClone(page.body);
  let hit = false;
  const walk = (n: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }) => {
    if (hit) return;
    if (n.type === "taskItem" && !n.attrs?.checked && re.test(JSON.stringify(n))) {
      n.attrs = { ...n.attrs, checked: true };
      hit = true;
    }
    (n.content as (typeof n)[] | undefined)?.forEach(walk);
  };
  walk(body as never);
  if (hit) savePage(page.id, { body }, "assistant", "Ticked off a finished step");
}

export function savePage(id: string, x: { body?: Record<string, unknown>; title?: string }, author: "user" | "assistant", note: string) {
  const page = db.get("pages", id);
  if (!page) throw missing("page");
  const next = { ...page, ...x, version: page.version + 1, author, updated_at: nowIso() };
  db.write("pages", next);
  // Edits by the same hand within two minutes are one version
  const last = db.all("page_versions").filter((v) => v.page_id === id).sort((a, b) => b.version - a.version)[0];
  const merge = author === "user" && last?.author === "user" && Date.now() - +new Date(last.created_at) < 120_000;
  if (merge) db.write("page_versions", { ...last, body: next.body, created_at: nowIso() });
  else db.write("page_versions", { id: `${id}_v${next.version}`, page_id: id, version: next.version, body: next.body, author, note, created_at: nowIso() });
  return next;
}

export function decideApproval(id: string, input: { decision: "approve" | "decline" | "stop"; args?: ApprovalArgs; args_hash: string; widen?: boolean; reason?: string }): Approval {
  const a = db.get("approvals", id);
  if (!a) throw missing("request");
  if (input.decision === "stop") {
    if (a.state !== "approved") throw new Problem(409, "too_late", "It has already gone.", null, a);
    db.write("approvals", { ...a, state: "waiting", decided_at: null, undo_until: null });
    return db.get("approvals", id)!;
  }
  if (a.state !== "waiting") throw new Problem(409, "decided", "This was already decided.", "Refresh to see what happened.", a);
  if (new Date(a.expires_at).getTime() < Date.now()) throw new Problem(410, "expired", "This request has expired.", "Ask Tamba to prepare it again.");
  if (input.args_hash !== a.args_hash) throw new Problem(409, "stale", "Tamba changed this while you were reading.", "Read the new version, then decide.", a);
  if (input.decision === "decline") {
    const next: Approval = { ...a, state: "declined", decided_at: nowIso(), decline_reason: input.reason?.trim() || null };
    db.write("approvals", next);
    if (a.track_id) {
      setTrack(a.track_id, { state: "active", status_line: "You said no to the last step. Looking for another way." });
      say({ text: `Understood, nothing was ${a.args.kind === "email" ? "sent" : "changed"}.${next.decline_reason ? ` I’ve noted why: “${next.decline_reason}”` : ""}`, track_id: a.track_id });
    }
    return next;
  }
  const args = input.args ?? a.args;
  const next: Approval = { ...a, args, args_hash: hashArgs(args), state: "approved", decided_at: nowIso(), undo_until: new Date(Date.now() + UNDO_MS).toISOString() };
  db.write("approvals", next);
  if (input.widen && a.widen && a.track_id)
    db.write("grants", { id: uid("gr"), track_id: a.track_id, tool: a.tool, recipients: a.widen.recipients, remaining: a.widen.max, expires_at: a.widen.until });
  setTimeout(() => execute(id), UNDO_MS);
  return next;
}

/** Runs on start and every minute: finish approved work, expire old requests. */
export function housekeeping() {
  const now = Date.now();
  for (const a of db.all("approvals")) {
    if (a.state === "approved" && a.undo_until && +new Date(a.undo_until) < now) execute(a.id);
    if (a.state === "running" && a.decided_at && now - +new Date(a.decided_at) > 30_000) db.write("approvals", { ...a, state: "approved", undo_until: nowIso() });
    if (a.state === "waiting" && +new Date(a.expires_at) < now) {
      db.write("approvals", { ...a, state: "expired" });
      if (a.track_id) setTrack(a.track_id, { state: "active", status_line: "A request expired before you decided. Ask for it again if you still want it." });
    }
  }
  const month = 30 * 86_400_000;
  for (const t of ["events", "tracks"] as const)
    for (const r of db.all(t)) if (r.deleted_at && now - +new Date(r.deleted_at) > month) db.erase(t, r.id);
  const bump = (iso: string) => {
    let next = +new Date(iso);
    while (next < now) next += 86_400_000;
    return new Date(next).toISOString();
  };
  for (const t of db.all("tracks")) if (t.next_check_at && +new Date(t.next_check_at) < now) db.write("tracks", { ...t, next_check_at: bump(t.next_check_at) });
  for (const w of db.all("watchers")) if (w.next_run_at && +new Date(w.next_run_at) < now) db.write("watchers", { ...w, last_run_at: w.next_run_at, next_run_at: bump(w.next_run_at) });
}
