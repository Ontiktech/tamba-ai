/**
 * Repeats are stored as one row plus RRULE text, and expanded when a range is
 * read. Expansion happens in the event's own zone, so 09:00 stays 09:00 when
 * the clocks change.
 */
import { RRule } from "rrule";
import type { CalendarEvent } from "@/contracts";
import { localToUtc, shiftDay, utcToLocal } from "@/lib/time";

export type EventRow = CalendarEvent & {
  /** Local starts that were changed or removed, so the series skips them. */
  exdates: string[];
};

const fake = (local: string) => new Date(`${local.length === 10 ? `${local}T00:00` : local}:00Z`);
const unfake = (d: Date, dateOnly: boolean) => d.toISOString().slice(0, dateOnly ? 10 : 16);
const DAY = 86_400_000;

export const localStart = (e: CalendarEvent) => (e.all_day ? e.start_date! : utcToLocal(e.start_at!, e.time_zone));
export const occurrenceId = (seriesId: string, local: string) => `${seriesId}~${local.replace(/[-:]/g, "")}`;

export function splitOccurrenceId(id: string): { series: string; local: string } | null {
  const i = id.indexOf("~");
  if (i < 0) return null;
  const r = id.slice(i + 1);
  const d = `${r.slice(0, 4)}-${r.slice(4, 6)}-${r.slice(6, 8)}`;
  return { series: id.slice(0, i), local: r.length > 8 ? `${d}T${r.slice(9, 11)}:${r.slice(11, 13)}` : d };
}

export function occurrenceOf(row: EventRow, local: string): CalendarEvent {
  const { exdates: _skip, ...base } = row;
  void _skip;
  const common = { ...base, id: occurrenceId(row.id, local), series_id: row.id };
  if (row.all_day) {
    const span = Math.round((fake(row.end_date!).getTime() - fake(row.start_date!).getTime()) / DAY);
    return { ...common, start_date: local, end_date: shiftDay(local, span), original_start: fake(local).toISOString() };
  }
  const start = localToUtc(local, row.time_zone);
  const length = new Date(row.end_at!).getTime() - new Date(row.start_at!).getTime();
  return { ...common, start_at: start, end_at: new Date(new Date(start).getTime() + length).toISOString(), original_start: start };
}

export function ruleFor(row: EventRow): RRule {
  return new RRule({ ...RRule.parseString(row.rrule!), dtstart: fake(localStart(row)) });
}

const spanOf = (e: CalendarEvent): [number, number] =>
  e.all_day
    ? [new Date(localToUtc(e.start_date!, e.time_zone)).getTime(), new Date(localToUtc(e.end_date!, e.time_zone)).getTime()]
    : [new Date(e.start_at!).getTime(), new Date(e.end_at!).getTime()];

export function expand(rows: EventRow[], from: number, to: number): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const row of rows) {
    if (row.deleted_at) continue;
    if (!row.rrule) {
      const [a, b] = spanOf(row);
      if (a < to && b > from) out.push(strip(row));
      continue;
    }
    for (const d of ruleFor(row).between(new Date(from - 2 * DAY), new Date(to + 2 * DAY), true)) {
      const local = unfake(d, row.all_day);
      if (row.exdates.includes(local)) continue;
      const occ = occurrenceOf(row, local);
      const [a, b] = spanOf(occ);
      if (a < to && b > from) out.push(occ);
    }
  }
  return out.sort((a, b) => spanOf(a)[0] - spanOf(b)[0]);
}

export function strip(row: EventRow): CalendarEvent {
  const { exdates: _skip, ...e } = row;
  void _skip;
  return e;
}

/** End a series just before the given local start. */
export function endBefore(rrule: string, local: string): string {
  const d = new Date(fake(local).getTime() - 60_000);
  const until = d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return [...rrule.split(";").filter((p) => !/^(UNTIL|COUNT)=/.test(p)), `UNTIL=${until}`].join(";");
}

const WD = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
/** Move the weekdays of a rule along with the event. */
export function shiftRuleDays(rrule: string, days: number): string {
  if (!days) return rrule;
  return rrule.replace(/BYDAY=([^;]+)/, (_, list: string) => {
    const moved = list.split(",").map((d) => WD[(((WD.indexOf(d) + days) % 7) + 7) % 7] ?? d);
    return `BYDAY=${moved.join(",")}`;
  });
}
