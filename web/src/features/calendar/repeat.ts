/** Plain words and previews for repeat rules. */
import { RRule } from "rrule";
import { formatDateOnly } from "@/lib/time";

const fake = (local: string) => new Date(`${local.length === 10 ? `${local}T00:00` : local}:00Z`);
export const WEEKDAYS = [["MO", "Monday"], ["TU", "Tuesday"], ["WE", "Wednesday"], ["TH", "Thursday"], ["FR", "Friday"], ["SA", "Saturday"], ["SU", "Sunday"]] as const;
const name = (code: string) => WEEKDAYS.find(([c]) => c === code.slice(-2))?.[1] ?? code;
const codeOf = (local: string) => WEEKDAYS[(fake(local).getUTCDay() + 6) % 7][0];

export interface Rule { freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"; interval: number; days: string[]; until: string | null; count: number | null }

export function readRule(rrule: string): Rule {
  const p = Object.fromEntries(rrule.split(";").map((x) => x.split("=") as [string, string]));
  return {
    freq: (p.FREQ as Rule["freq"]) ?? "WEEKLY", interval: Number(p.INTERVAL ?? 1), days: p.BYDAY ? p.BYDAY.split(",") : [],
    until: p.UNTIL ? `${p.UNTIL.slice(0, 4)}-${p.UNTIL.slice(4, 6)}-${p.UNTIL.slice(6, 8)}` : null, count: p.COUNT ? Number(p.COUNT) : null,
  };
}
export const writeRule = (r: Rule) =>
  [`FREQ=${r.freq}`, r.interval > 1 && `INTERVAL=${r.interval}`, r.freq === "WEEKLY" && r.days.length && `BYDAY=${r.days.join(",")}`, r.until && `UNTIL=${r.until.replace(/-/g, "")}T235900Z`, !r.until && r.count && `COUNT=${r.count}`].filter(Boolean).join(";");

export const presets = (start: string): { value: string; label: string }[] => [
  { value: "FREQ=DAILY", label: "Every day" },
  { value: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", label: "Every weekday" },
  { value: `FREQ=WEEKLY;BYDAY=${codeOf(start)}`, label: `Every ${name(codeOf(start))}` },
  { value: `FREQ=WEEKLY;INTERVAL=2;BYDAY=${codeOf(start)}`, label: `Every other ${name(codeOf(start))}` },
  { value: "FREQ=MONTHLY", label: `Every month on day ${Number(start.slice(8, 10))}` },
  { value: "FREQ=YEARLY", label: "Every year" },
];

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export function describeRule(rrule: string): string {
  const r = readRule(rrule);
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[r.freq];
  const weekdays = r.days.length === 5 && !r.days.some((d) => d === "SA" || d === "SU");
  const base = r.freq === "WEEKLY" && r.days.length && r.interval === 1 ? (weekdays ? "Every weekday" : `Every ${list(r.days.map(name))}`) : `Every ${r.interval === 1 ? unit : r.interval === 2 ? `other ${unit}` : `${r.interval} ${unit}s`}${r.freq === "WEEKLY" && r.days.length ? ` on ${list(r.days.map(name))}` : ""}`;
  return base + (r.until ? `, until ${formatDateOnly(r.until)}` : r.count ? `, ${r.count} times` : "");
}

/** The next few dates, so a rule can be checked before saving. */
export function nextDates(rrule: string, start: string, n = 4): string[] {
  try {
    const rule = new RRule({ ...RRule.parseString(rrule), dtstart: fake(start) });
    const out: string[] = [];
    rule.all((d, i) => (out.push(d.toISOString().slice(0, 10)), i < n - 1));
    return out;
  } catch {
    return [];
  }
}
