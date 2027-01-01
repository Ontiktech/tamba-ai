import type { Calendar, CalendarEvent, EventColor } from "@/contracts";
import { capitalise, dayStart, formatDateOnly, formatDayLong, formatMinutes, formatRange, relativeDateOnly, relativeDay, shiftDay, type TimePrefs } from "@/lib/time";

export const colorOf = (e: CalendarEvent, calendars: Calendar[] | undefined): EventColor => e.color ?? calendars?.find((c) => c.id === e.calendar_id)?.color ?? "berry";

export const startMs = (e: CalendarEvent, tz: string) => (e.all_day ? dayStart(e.start_date!, tz).getTime() : Date.parse(e.start_at!));
export const endMs = (e: CalendarEvent, tz: string) => (e.all_day ? dayStart(e.end_date!, tz).getTime() : Date.parse(e.end_at!));

/** Does this take up time the person can't use for something else? */
export const isBusy = (e: CalendarEvent) => !e.all_day && e.status === "confirmed" && !e.attendees.some((a) => a.is_self && a.response === "no");

/** Ids of events that overlap another one. */
export function clashes(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const list = events.filter(isBusy).sort((a, b) => a.start_at!.localeCompare(b.start_at!));
  const out = new Map<string, CalendarEvent[]>();
  const add = (a: CalendarEvent, b: CalendarEvent) => out.set(a.id, [...(out.get(a.id) ?? []), b]);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length && Date.parse(list[j].start_at!) < Date.parse(list[i].end_at!); j++) {
      add(list[i], list[j]);
      add(list[j], list[i]);
    }
  return out;
}

export function whenText(e: CalendarEvent, p: TimePrefs): { day: string; time: string } {
  if (e.all_day) {
    const last = shiftDay(e.end_date!, -1);
    return { day: `${capitalise(relativeDateOnly(e.start_date!, p.time_zone))}, ${formatDateOnly(e.start_date!, "long")}${last > e.start_date! ? ` to ${formatDateOnly(last, "long")}` : ""}`, time: "All day" };
  }
  const near = relativeDay(e.start_at!, p.time_zone);
  const long = formatDayLong(e.start_at!, p.time_zone);
  return {
    day: /today|tomorrow|yesterday/.test(near) ? `${capitalise(near)}, ${long}` : long,
    time: `${formatRange(e.start_at!, e.end_at!, p)}, ${formatMinutes(Math.round((Date.parse(e.end_at!) - Date.parse(e.start_at!)) / 60_000))}`,
  };
}
