import { describe, expect, it } from "vitest";
import { iconFor, parseEventPhrase } from "@/lib/parse/event-phrase";

const TZ = "Europe/London";
const NOW = Date.parse("2027-01-13T09:00:00Z"); // a Wednesday
const read = (s: string, tz = TZ, now = NOW) => parseEventPhrase(s, tz, now);

describe("reading event phrases", () => {
  const cases: [string, string, string, string][] = [
    ["Lunch with Sam Friday 1pm", "Lunch with Sam", "2027-01-15T13:00", "2027-01-15T14:00"],
    ["Coffee tomorrow at 10:30", "Coffee", "2027-01-14T10:30", "2027-01-14T11:00"],
    ["add Dentist on 21 January at 08:20 for 40 min", "Dentist", "2027-01-21T08:20", "2027-01-21T09:00"],
    ["Team planning tomorrow 2pm to 3:30pm", "Team planning", "2027-01-14T14:00", "2027-01-14T15:30"],
    ["schedule a call with Omar today at 4", "Call with Omar", "2027-01-13T16:00", "2027-01-13T16:30"],
    ["Gym 7am", "Gym", "2027-01-14T07:00", "2027-01-14T08:00"],
    ["Dinner Saturday 19:30 for 2 hours", "Dinner", "2027-01-16T19:30", "2027-01-16T21:30"],
  ];
  it.each(cases)("%s", (text, title, start, end) => {
    const x = read(text);
    expect([x.title, x.start, x.end]).toEqual([title, start, end]);
  });
  it("treats a date without a time as all day", () => {
    expect(read("Mum visits on 20 January")).toMatchObject({ title: "Mum visits", all_day: true, start: "2027-01-20", end: "2027-01-21" });
  });
  it("finds the place", () => expect(read("Lunch with Priya tomorrow 12:30 at Oak & Fig")).toMatchObject({ title: "Lunch with Priya", location: "Oak & Fig", people: ["Priya"] }));
  it("reads repeats", () => {
    expect(read("Yoga every Tuesday 6pm")).toMatchObject({ title: "Yoga", rrule: "FREQ=WEEKLY;BYDAY=TU", start: "2027-01-19T18:00" });
    expect(read("Stand-up every weekday at 9:30")).toMatchObject({ title: "Stand-up", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" });
  });
  it("reads reminders", () => {
    expect(read("Flight Friday 6am, remind me 2 hours before").reminders).toEqual([120]);
    expect(read("Call Friday 2pm with a 10-minute reminder").reminders).toEqual([10]);
  });
  it("asks about next Friday on a Wednesday", () => expect(read("Drinks next Friday 7pm").ambiguous?.options).toEqual(["2027-01-15", "2027-01-22"]));
  it("uses the person's zone for today", () => {
    // 20:00 UTC is already tomorrow in Dhaka
    expect(read("Breakfast at 8:30", "Asia/Dhaka", Date.parse("2027-01-13T20:00:00Z")).start).toBe("2027-01-14T08:30");
    expect(read("Lunch tomorrow 1pm", "America/Los_Angeles", Date.parse("2027-01-14T02:00:00Z")).start).toBe("2027-01-14T13:00");
  });
  it("leaves plain titles alone", () => expect(read("Plan the garden")).toMatchObject({ start: null, title: "Plan the garden" }));
  it("picks a fitting icon", () => {
    expect(iconFor("Flight to Lisbon")).toBe("airplane");
    expect(iconFor("Something else")).toBe("calendar");
  });
});
