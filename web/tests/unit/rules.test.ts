import { describe, expect, it } from "vitest";
import { freeSlots } from "@/lib/time/free-slots";
import { formatTime, localToUtc, utcToLocal } from "@/lib/time";
import { decide, hashArgs, type Grant } from "@/mocks/policy";
import { endBefore, expand, shiftRuleDays, type EventRow } from "@/mocks/recurrence";

const at = (t: string) => Date.parse(`2027-01-13T${t}:00Z`);

describe("finding free time", () => {
  it("matches the worked example in the specification", () => {
    const slots = freeSlots(
      [{ start: at("15:00"), end: at("16:00") }, { start: at("10:00"), end: at("11:20") }],
      { start: at("09:00"), end: at("18:00") }, 60, 10, 30,
    );
    // The specification lists these times with a 10 minute buffer and half-hour steps
    expect(slots.map((s) => new Date(s).toISOString().slice(11, 16))).toEqual(["11:30", "12:00", "12:30", "13:00", "13:30", "16:30", "17:00"]);
  });
  it("copes with meetings that overlap each other", () => {
    const slots = freeSlots([{ start: at("09:00"), end: at("11:00") }, { start: at("10:00"), end: at("10:30") }], { start: at("09:00"), end: at("12:00") }, 60);
    expect(slots).toEqual([at("11:00")]);
  });
});

describe("policy", () => {
  const now = Date.parse("2027-01-13T09:00:00Z");
  const grant: Grant = { id: "g", track_id: "t", tool: "mail_send", recipients: ["dana@example.com"], remaining: 1, expires_at: "2027-01-20T00:00:00Z" };
  const mail = { tool: "mail_send", risk: "outreach" as const, recipients: ["dana@example.com"] };
  it("never spends money", () => expect(decide({ tool: "pay", risk: "money" }, [grant], now)).toBe("block"));
  it("runs changes to the person's own data", () => expect(decide({ tool: "event_create", risk: "own" }, [], now)).toBe("run"));
  it("asks when guests are involved", () => expect(decide({ tool: "event_create", risk: "own", has_guests: true }, [], now)).toBe("ask"));
  it("asks before sending mail", () => expect(decide(mail, [], now)).toBe("ask"));
  it("honours a standing grant", () => expect(decide(mail, [grant], now, ["dana@example.com"])).toBe("run"));
  it("ignores an expired grant", () => expect(decide(mail, [grant], Date.parse("2027-02-01T00:00:00Z"))).toBe("ask"));
  it("ignores a used-up grant", () => expect(decide(mail, [{ ...grant, remaining: 0 }], now)).toBe("ask"));
  it("asks when there is an extra recipient", () => expect(decide({ ...mail, recipients: ["dana@example.com", "x@example.com"] }, [grant], now)).toBe("ask"));
  it("asks when a third party's content was read", () => expect(decide(mail, [grant], now, ["stranger.example"])).toBe("ask"));
  it("hashes the same content the same way, whatever the key order", () => {
    expect(hashArgs({ a: 1, b: { c: 2, d: 3 } })).toBe(hashArgs({ b: { d: 3, c: 2 }, a: 1 }));
    expect(hashArgs({ a: 1 })).not.toBe(hashArgs({ a: 2 }));
  });
});

const row = (x: Partial<EventRow>): EventRow => ({
  id: "ev", calendar_id: "c", title: "T", notes: null, location: null, meeting_url: null, color: null, icon: null, all_day: false, start_at: null, end_at: null, start_date: null, end_date: null,
  time_zone: "Europe/London", rrule: null, series_id: null, original_start: null, status: "confirmed", outcome: null, attendees: [], reminders: [], track_id: null, recommended: false, version: 1, deleted_at: null, exdates: [], ...x,
});

describe("repeating events", () => {
  const weekly = row({ start_at: localToUtc("2027-03-22T09:00", "Europe/London"), end_at: localToUtc("2027-03-22T10:00", "Europe/London"), rrule: "FREQ=WEEKLY;BYDAY=MO" });
  const list = (r: EventRow) => expand([r], Date.parse("2027-03-20T00:00Z"), Date.parse("2027-04-13T00:00Z"));
  it("stays at 09:00 London time when the clocks change", () => {
    const got = list(weekly);
    expect(got.map((e) => utcToLocal(e.start_at!, "Europe/London"))).toEqual(["2027-03-22T09:00", "2027-03-29T09:00", "2027-04-05T09:00", "2027-04-12T09:00"]);
    // and moves by an hour for someone in Dhaka
    expect(got.map((e) => formatTime(e.start_at!, { time_zone: "Asia/Dhaka", hour_24: true })).slice(0, 2)).toEqual(["15:00", "14:00"]);
  });
  it("skips occurrences that were changed or removed", () => expect(list({ ...weekly, exdates: ["2027-03-29T09:00"] })).toHaveLength(3));
  it("ends a series before a given occurrence", () => expect(list({ ...weekly, rrule: endBefore(weekly.rrule!, "2027-04-05T09:00") })).toHaveLength(2));
  it("moves weekdays with the event", () => {
    expect(shiftRuleDays("FREQ=WEEKLY;BYDAY=MO,SU", 1)).toBe("FREQ=WEEKLY;BYDAY=TU,MO");
    expect(shiftRuleDays("FREQ=WEEKLY;BYDAY=MO", -1)).toBe("FREQ=WEEKLY;BYDAY=SU");
  });
  it("keeps all-day events on their dates", () => {
    const got = expand([row({ all_day: true, start_date: "2027-03-27", end_date: "2027-03-28", rrule: "FREQ=DAILY;COUNT=3" })], Date.parse("2027-03-20T00:00Z"), Date.parse("2027-04-13T00:00Z"));
    expect(got.map((e) => e.start_date)).toEqual(["2027-03-27", "2027-03-28", "2027-03-29"]);
  });
});
