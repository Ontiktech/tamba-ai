/**
 * Reads phrases such as "Lunch with Sam Friday 1pm at Nopi for 90 min".
 * Runs on the device: no AI, no credits. Used by the quick-create form and,
 * in the demo, by the simulated assistant.
 */
import * as chrono from "chrono-node";
import { format } from "date-fns";
import { shiftDay, zoned } from "@/lib/time";

export interface EventPhrase {
  title: string;
  /** Local times: 2027-01-13T12:00, or 2027-01-13 when all_day. */
  start: string | null;
  end: string | null;
  all_day: boolean;
  has_time: boolean;
  has_date: boolean;
  location: string | null;
  rrule: string | null;
  reminders: number[];
  /** People named after "with". */
  people: string[];
  /** Set when the phrase has two likely dates, such as "next Friday". */
  ambiguous: { phrase: string; options: string[] } | null;
  /** The words that were read as a date, for highlighting. */
  matched: string | null;
}

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const DEFAULT_MINUTES: [RegExp, number][] = [
  [/\b(stand-?up|check-?in)\b/i, 15],
  [/\b(call|coffee|catch-?up|haircut)\b/i, 30],
  [/\b(dinner|party|concert|film|movie|workshop)\b/i, 120],
  [/\b(lunch|brunch|gym|class)\b/i, 60],
];

const unitMinutes = (n: number, unit: string) => Math.round(n * (/^(h|hour|hr)/i.test(unit) ? 60 : /^d/i.test(unit) ? 1440 : 1));

const tidy = (s: string) =>
  s
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "")
    .trim();

const FILLER_START =
  /^(?:please\s+|can you\s+|could you\s+|hey,?\s+|tamba,?\s+)*(?:add|create|schedule|set up|put(?: in)?|book(?: in)?|plan|make|new|block(?: out)?|hold)?\s*(?:an?\s+|the\s+|my\s+|some\s+)?(?:new\s+)?(?:(?:event|meeting|appointment|entry)\s*(?:called|named|for|:)\s*)?/i;

export function parseEventPhrase(input: string, tz: string, now: number = Date.now()): EventPhrase {
  let text = ` ${input.trim()} `;
  const out: EventPhrase = {
    title: "", start: null, end: null, all_day: false, has_time: false, has_date: false,
    location: null, rrule: null, reminders: [], people: [], ambiguous: null, matched: null,
  };
  const ref = zoned(now, tz);
  const today = format(ref, "yyyy-MM-dd");

  // Reminders: "remind me 30 min before", "with a 10-minute reminder"
  text = text.replace(
    /[,;]?\s*(?:and\s+)?(?:with\s+(?:an?\s+)?|remind me\s+|(?:an?\s+)?reminder\s+)(\d+|an?|one|two)[\s-]*(min(?:ute)?s?|h(?:ou)?rs?|days?)(?:[\s-]+(?:reminder|before(?:hand)?|ahead|early))\b/gi,
    (_, n: string, unit: string) => {
      const num = /^\d+$/.test(n) ? Number(n) : n.toLowerCase() === "two" ? 2 : 1;
      out.reminders.push(unitMinutes(num, unit));
      return " ";
    },
  );

  // Repeats
  const repeat = text.match(
    /\b(every\s+(?:other\s+)?(?:week ?days?|days?|weeks?|months?|years?|(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?:\s*(?:,|and|&)\s*(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day))*)|daily|weekly|monthly|yearly)\b/i,
  );
  let repeatDay: string | null = null;
  if (repeat) {
    const r = repeat[1].toLowerCase();
    const every = r.includes("other") ? ";INTERVAL=2" : "";
    const named = DAY_NAMES.flatMap((d, i) => (r.includes(d) ? [i] : []));
    if (/week ?days?$/.test(r) && !/weeks?$/.test(r)) out.rrule = "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
    else if (named.length) {
      out.rrule = `FREQ=WEEKLY${every};BYDAY=${named.map((i) => DAYS[i]).join(",")}`;
      const first = named.map((i) => (i - ref.getDay() + 7) % 7).sort((a, b) => a - b)[0];
      repeatDay = shiftDay(today, first);
    } else if (/day|daily/.test(r)) out.rrule = `FREQ=DAILY${every}`;
    else if (/week/.test(r)) out.rrule = `FREQ=WEEKLY${every}`;
    else if (/month/.test(r)) out.rrule = `FREQ=MONTHLY${every}`;
    else out.rrule = `FREQ=YEARLY${every}`;
    text = text.replace(repeat[0], " ");
  }

  // Length: "for 90 min", "for 2 hours"
  let minutes = null as number | null;
  text = text.replace(/\bfor\s+(\d+(?:\.\d+)?|an?|half an?)\s*[\s-]?(min(?:ute)?s?|h(?:ou)?rs?|h|m)\b/i, (_, n: string, unit: string) => {
    minutes = unitMinutes(/^\d/.test(n) ? Number(n) : n.startsWith("half") ? 0.5 : 1, unit);
    return " ";
  });

  const allDay = /\ball[\s-]day\b/i.test(text);
  if (allDay) text = text.replace(/\ball[\s-]day\b/i, " ");

  // "next Friday" can mean this week's or the one after
  const next = text.match(/\bnext\s+((?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i);

  const offset = -new Date(now).getTimezoneOffset();
  const zoneOffset = -ref.getTimezoneOffset();
  const [hit] = chrono.en.GB.parse(text, { instant: new Date(now), timezone: zoneOffset ?? offset }, { forwardDate: true });

  if (hit) {
    const s = hit.start;
    const pad = (n: number) => String(n).padStart(2, "0");
    let date = `${s.get("year")}-${pad(s.get("month")!)}-${pad(s.get("day")!)}`;
    out.has_date = s.isCertain("day") || s.isCertain("weekday");
    out.has_time = s.isCertain("hour");
    out.matched = hit.text.trim();
    if (!out.has_date && out.has_time) {
      // Only a time was given: today, or tomorrow if that time has gone
      const local = `${pad(s.get("hour")!)}:${pad(s.get("minute") ?? 0)}`;
      date = local <= format(ref, "HH:mm") ? shiftDay(today, 1) : today;
    }
    if (repeatDay && !out.has_date) date = repeatDay;
    if (next) {
      const want = DAY_NAMES.indexOf(next[1].toLowerCase());
      const gap = (want - ref.getDay() + 7) % 7 || 7;
      const near = shiftDay(today, gap);
      if (gap >= 2) out.ambiguous = { phrase: next[0], options: [near, shiftDay(near, 7)] };
      date = near;
    }
    if (out.has_time && !allDay) {
      let h = s.get("hour")!;
      const m = s.get("minute") ?? 0;
      // "at 3" for daytime things means the afternoon
      if (!s.isCertain("meridiem") && h >= 1 && h <= 6 && !/\d{1,2}:\d{2}/.test(hit.text)) h += 12;
      out.start = `${date}T${pad(h)}:${pad(m)}`;
      let len = minutes as number | null;
      if (len === null && hit.end?.isCertain("hour")) {
        let eh = hit.end.get("hour")!;
        const em = hit.end.get("minute") ?? 0;
        if (eh * 60 + em <= h * 60 + m && eh + 12 < 24) eh += 12;
        len = eh * 60 + em - (h * 60 + m);
        if (len <= 0) len += 1440;
      }
      len ??= DEFAULT_MINUTES.find(([re]) => re.test(input))?.[1] ?? 60;
      const total = h * 60 + m + len;
      out.end = `${shiftDay(date, Math.floor(total / 1440))}T${pad(Math.floor((total % 1440) / 60))}:${pad(total % 60)}`;
    } else {
      out.all_day = true;
      out.start = date;
      const last = hit.end ? `${hit.end.get("year")}-${pad(hit.end.get("month")!)}-${pad(hit.end.get("day")!)}` : date;
      out.end = shiftDay(last, 1);
    }
    text = text.slice(0, hit.index) + " " + text.slice(hit.index + hit.text.length);
    if (next) text = text.replace(/\bnext\s*$/i, " ");
  } else if (repeatDay) {
    out.all_day = true;
    out.has_date = true;
    out.start = repeatDay;
    out.end = shiftDay(repeatDay, 1);
  }

  // What is left: title, then "at Place"
  text = tidy(text.replace(/\b(?:on|at|from|by|starting)\s*(?=$|[,.;]|\s{2,}|\s+(?:at|in|on|with|for)\b)/gi, " "));
  text = tidy(text.replace(/\b(?:to|in|on)\s+(?:my|the)\s+(?:calendar|diary|schedule)\b/i, ""));
  const place = text.match(/\s(?:at|in)\s+((?:the\s+)?[A-Z0-9][\w’'&.-]*(?:\s+(?:[A-Z0-9&][\w’'&.-]*|of|and|the))*)\s*$/);
  if (place) {
    out.location = place[1];
    text = tidy(text.slice(0, place.index));
  }
  // Without a date this is just a title, so leave its words alone
  if (out.start) text = tidy(text.replace(FILLER_START, ""));
  text = tidy(text.replace(/\b(?:on|at|from|for|and|by)$/i, ""));
  const withWho = text.match(/\bwith\s+((?:[A-Z][\w’'-]+)(?:\s+[A-Z][\w’'-]+)*(?:\s*(?:,|and|&)\s*[A-Z][\w’'-]+(?:\s+[A-Z][\w’'-]+)*)*)/);
  if (withWho) out.people = withWho[1].split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);
  out.title = text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  return out;
}

const ICONS: [RegExp, string][] = [
  [/\b(flight|fly|airport|boarding)\b/i, "airplane"],
  [/\b(train|station|rail)\b/i, "train"],
  [/\b(drive|car|garage|mot)\b/i, "car"],
  [/\b(coffee|tea)\b/i, "coffee"],
  [/\b(lunch|dinner|brunch|breakfast|restaurant|meal)\b/i, "fork"],
  [/\b(drinks?|bar|pub|wine)\b/i, "wine"],
  [/\b(gym|workout|training|pilates|yoga|climbing)\b/i, "barbell"],
  [/\b(run|running|parkrun|walk|hike)\b/i, "run"],
  [/\b(physio|doctor|gp|clinic|hospital|blood)\b/i, "heart"],
  [/\b(dentist|hygienist|tooth)\b/i, "tooth"],
  [/\b(birthday|party|anniversary)\b/i, "cake"],
  [/\b(call|phone)\b/i, "phone"],
  [/\b(film|movie|cinema)\b/i, "film"],
  [/\b(concert|gig|music|rehearsal)\b/i, "music"],
  [/\b(keys?|move|movers|flat|house|viewing)\b/i, "house"],
  [/\b(review|planning|roadmap|sync|stand-?up|meeting|1:1|retro)\b/i, "users"],
  [/\b(design|crit|sketch)\b/i, "palette"],
  [/\b(focus|deep work|write|writing)\b/i, "focus"],
  [/\b(deliver|parcel|package|return)\b/i, "package"],
  [/\b(haircut|barber)\b/i, "scissors"],
  [/\b(school|class|lesson|course|exam)\b/i, "book"],
  [/\b(holiday|beach|trip|getaway)\b/i, "suitcase"],
  [/\b(vet|dog|cat)\b/i, "paw"],
  [/\b(tax|invoice|bank|insurance|rent)\b/i, "receipt"],
];

export const iconFor = (title: string): string => ICONS.find(([re]) => re.test(title))?.[1] ?? "calendar";
