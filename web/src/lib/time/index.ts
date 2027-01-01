/**
 * Every date and time shown or parsed in the app goes through this file.
 * Instants are stored in UTC and shown in the person's zone and clock style.
 */
import { TZDate } from "@date-fns/tz";
import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";

export interface TimePrefs {
  time_zone: string;
  hour_24: boolean;
}

export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export const zoned = (at: string | number | Date, tz: string) => new TZDate(new Date(at).getTime(), tz);

/** 2027-01-13T12:00 in a zone, to a UTC instant. */
export function localToUtc(local: string, tz: string): string {
  const [d, t = "00:00"] = local.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, dd, hh, mm, 0, tz).getTime()).toISOString();
}

/** A UTC instant to 2027-01-13T12:00 in a zone. */
export const utcToLocal = (at: string | Date, tz: string) => format(zoned(at, tz), "yyyy-MM-dd'T'HH:mm");

export const dayKey = (at: string | number | Date, tz: string) => format(zoned(at, tz), "yyyy-MM-dd");

export const todayKey = (tz: string, now: number = Date.now()) => dayKey(now, tz);

/** Midnight at the start of a calendar date, in a zone. */
export function dayStart(date: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(new TZDate(y, m - 1, d, tz).getTime());
}

export const shiftDay = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return format(addDays(new Date(y, m - 1, d), n), "yyyy-MM-dd");
};

const cache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = tz + JSON.stringify(options);
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...options })));
  return f;
}

export function formatTime(at: string | number | Date, p: TimePrefs): string {
  const d = zoned(at, p.time_zone);
  if (p.hour_24) return format(d, "HH:mm");
  return format(d, d.getMinutes() ? "h:mm a" : "h a").toLowerCase().replace(" ", "\u00a0");
}

export const formatRange = (a: string, b: string, p: TimePrefs) => `${formatTime(a, p)} to ${formatTime(b, p)}`;

export const formatDay = (at: string | number | Date, tz: string) =>
  dtf(tz, { weekday: "short", day: "numeric", month: "short" }).format(new Date(at)).replace(",", "");

export const formatDayLong = (at: string | number | Date, tz: string) =>
  dtf(tz, { weekday: "long", day: "numeric", month: "long" }).format(new Date(at)).replace(",", "");

export const formatDate = (at: string | number | Date, tz: string) =>
  dtf(tz, { day: "numeric", month: "short", year: "numeric" }).format(new Date(at));

/** Date-only values never pass through a time zone. */
export const formatDateOnly = (date: string, style: "short" | "long" = "short") => {
  const [y, m, d] = date.split("-").map(Number);
  const at = Date.UTC(y, m - 1, d);
  return style === "long" ? formatDayLong(at, "UTC") : formatDay(at, "UTC");
};

export function dayDiff(at: string | number | Date, tz: string, now: number = Date.now()): number {
  return differenceInCalendarDays(startOfDay(zoned(at, tz)), startOfDay(zoned(now, tz)));
}

/** "today", "tomorrow", "Monday", then a date. */
export function relativeDay(at: string | number | Date, tz: string, now?: number): string {
  const n = dayDiff(at, tz, now);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  if (n > 1 && n < 7) return dtf(tz, { weekday: "long" }).format(new Date(at));
  return formatDay(at, tz);
}

export const relativeDateOnly = (date: string, tz: string, now?: number) => relativeDay(dayStart(date, tz), tz, now);

export const relativeDateTime = (at: string, p: TimePrefs, now?: number) =>
  `${relativeDay(at, p.time_zone, now)} at ${formatTime(at, p)}`;

/** "just now", "12 min ago", "3 h ago", then a day. */
export function timeAgo(at: string, p: TimePrefs, now: number = Date.now()): string {
  const mins = Math.round((now - new Date(at).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}\u00a0min ago`;
  if (mins < 60 * 12) return `${Math.round(mins / 60)}\u00a0h ago`;
  return relativeDateTime(at, p, now);
}

export function timeLeft(at: string, now: number = Date.now()): string {
  const mins = Math.round((new Date(at).getTime() - now) / 60000);
  if (mins <= 0) return "now";
  if (mins < 60) return `in ${mins}\u00a0min`;
  if (mins < 60 * 48) return `in ${Math.round(mins / 60)}\u00a0hours`;
  return `in ${Math.round(mins / 1440)}\u00a0days`;
}

export function formatMinutes(mins: number): string {
  if (mins < 60) return `${mins}\u00a0min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h >= 24 && mins % 1440 === 0) return mins === 1440 ? "1 day" : `${mins / 1440} days`;
  return m ? `${h}\u00a0h ${m}\u00a0min` : `${h}\u00a0h`;
}

export const reminderLabel = (mins: number) =>
  mins === 0 ? "At the start" : mins === 60 ? "1 hour before" : mins === 120 ? "2 hours before" : mins === 1440 ? "1 day before" : `${mins} min before`;

export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "America/New_York" to "New York, America". */
export function zoneName(tz: string): string {
  const parts = tz.replace(/_/g, " ").split("/");
  return parts.length > 1 ? `${parts.at(-1)}, ${parts[0]}` : tz;
}
