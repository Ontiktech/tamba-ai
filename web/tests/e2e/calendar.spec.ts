import type { Page } from "@playwright/test";
import type { CalendarEvent, Usage } from "@/contracts";
import { call, expect, test } from "./demo";

/** Three weeks from now, so sample events never get in the way. */
const day = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);

async function openDay(page: Page) {
  await page.goto(`/calendar?view=day&date=${day}`);
  const column = page.locator("[data-slot=event-calendar-day-column]").first();
  await column.waitFor();
  /** Scrolls an hour into view and returns where it is on screen. */
  return async (hour: number) => {
    await column.evaluate((el, h) => {
      const from = Number(el.getAttribute("data-ec-bounds-start")), to = Number(el.getAttribute("data-ec-bounds-end"));
      const mark = document.createElement("i");
      mark.style.cssText = `position:absolute;top:${(((h as number) * 60 - from) / (to - from)) * 100}%`;
      el.append(mark);
      mark.scrollIntoView({ block: "center" });
      mark.remove();
    }, 13);
    const box = (await column.boundingBox())!;
    const [from, to] = await column.evaluate((el) => [Number(el.getAttribute("data-ec-bounds-start")), Number(el.getAttribute("data-ec-bounds-end"))]);
    return { x: box.x + box.width / 2, y: box.y + ((hour * 60 - from) / (to - from)) * box.height };
  };
}
const find = async (page: Page, q: string) => (await call<CalendarEvent[]>(page, "GET", `/events/search?q=${encodeURIComponent(q)}`))[0];
const clock = (at: string | null) => new Date(at!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

async function drag(page: Page, a: { x: number; y: number }, b: { x: number; y: number }) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x, a.y + (b.y - a.y) / 2, { steps: 6 });
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}

test("dragging from 12:00 to 14:00 and typing a name adds an event, free of charge", async ({ home: page }) => {
  const at = await openDay(page);
  const before = (await call<Usage>(page, "GET", "/usage")).used;
  await at(12);
  await page.waitForTimeout(300);
  const [a, b] = [await at(12), await at(14)];
  await drag(page, { x: a.x, y: a.y + 3 }, { x: b.x, y: b.y - 3 });
  await page.getByRole("textbox", { name: "New event" }).fill("Paint the hallway");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-event-id]", { hasText: "Paint the hallway" })).toBeVisible();
  await expect.poll(() => find(page, "Paint the hallway")).toBeTruthy();
  const e = await find(page, "Paint the hallway");
  expect([clock(e.start_at), clock(e.end_at)]).toEqual(["12:00", "14:00"]);
  expect((await call<Usage>(page, "GET", "/usage")).used).toBe(before);
});

async function addOne(page: Page, title: string) {
  await call(page, "POST", "/events", { calendar_id: "cal_personal", title, all_day: false, start: `${day}T12:00`, end: `${day}T13:00`, time_zone: "Europe/London" });
  const at = await openDay(page);
  const chip = page.locator("[data-event-id]", { hasText: title });
  await expect(chip).toBeVisible();
  return { at, chip };
}

test("C opens a new event from any screen, and reads the words typed", async ({ home: page }) => {
  await page.goto("/review");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.keyboard.press("c");
  await page.getByRole("textbox", { name: "New event" }).fill("Swim tomorrow at 07:00 for 30 min");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await call<CalendarEvent[]>(page, "GET", "/events/search?q=Swim")).map((e) => [e.title, clock(e.start_at), clock(e.end_at)])).toEqual([["Swim", "07:00", "07:30"]]);
});

test("a moved event goes back with Ctrl+Z", async ({ home: page }) => {
  const { at, chip } = await addOne(page, "Fix the bike");
  await at(13);
  await page.waitForTimeout(300);
  const [a, b] = [await at(12.5), await at(15.5)];
  const box = (await chip.boundingBox())!;
  await drag(page, { x: box.x + 40, y: a.y }, { x: box.x + 40, y: b.y });
  await expect.poll(async () => clock((await find(page, "Fix the bike")).start_at)).toBe("15:00");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => clock((await find(page, "Fix the bike")).start_at)).toBe("12:00");
});

test("an event can be moved with the keyboard alone", async ({ home: page }) => {
  const { chip } = await addOne(page, "Water the garden");
  await chip.focus();
  for (const k of ["m", "ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(k);
  await expect.poll(async () => clock((await find(page, "Water the garden")).start_at)).toBe("12:30");
  await chip.focus();
  for (const k of ["m", "ArrowDown", "Escape"]) await page.keyboard.press(k);
  expect(clock((await find(page, "Water the garden")).start_at)).toBe("12:30");
});

test("changing one day of a repeating event asks how far the change goes", async ({ home: page }) => {
  await call(page, "POST", "/events", { calendar_id: "cal_personal", title: "Piano practice", all_day: false, start: `${day}T12:00`, end: `${day}T13:00`, time_zone: "Europe/London", rrule: "FREQ=DAILY;COUNT=3" });
  await openDay(page);
  await page.locator("[data-event-id]", { hasText: "Piano practice" }).focus();
  for (const k of ["m", "ArrowDown", "Enter"]) await page.keyboard.press(k);
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
  await expect(dialog).toContainText(/only this|this one|just this/i);
});
