import type { WeekHours } from "@/contracts";

export type DayKey = keyof WeekHours;
export const WEEK: [DayKey, string][] = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];

/** "Monday to Thursday", "Tuesday and Friday". */
export function daysText(hours: WeekHours): string {
  const on = WEEK.map(([k], i) => ((hours[k]?.length ?? 0) > 0 ? i : -1)).filter((i) => i >= 0);
  if (!on.length) return "No days yet";
  const name = (i: number) => WEEK[i][1];
  if (on.length > 2 && on.at(-1)! - on[0] === on.length - 1) return on.length === 7 ? "Every day" : `${name(on[0])} to ${name(on.at(-1)!)}`;
  return new Intl.ListFormat("en-GB").format(on.map(name));
}

/** The first thing wrong with a set of hours, in plain words. */
export function hoursProblem(hours: WeekHours, minutes: number): string | null {
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  let any = false;
  for (const [k, name] of WEEK) {
    const ranges = [...(hours[k] ?? [])].sort((a, b) => a[0].localeCompare(b[0]));
    for (const [i, [from, to]] of ranges.entries()) {
      any = true;
      if (to <= from) return `${name}: the end has to be after the start.`;
      if (mins(to) - mins(from) < minutes) return `${name}: the time between ${from} and ${to} is shorter than the meeting.`;
      if (i && from < ranges[i - 1][1]) return `${name}: two of the times overlap.`;
    }
  }
  return any ? null : "Pick at least one day.";
}

export const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
