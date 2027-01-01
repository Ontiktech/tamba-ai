import type { Approval, CalendarEvent, Track } from "@/contracts";
import { call, expect, test } from "./demo";

test("one message adds an event and asks before inviting anyone", async ({ home: page }) => {
  await page.goto("/chat");
  const box = page.getByRole("textbox").last();
  await box.fill("Lunch with Theo tomorrow at 13:00 and invite him");
  await box.press("Enter");
  await expect(page.getByRole("button", { name: /send/i }).or(page.getByRole("link", { name: /read and decide/i })).or(page.getByRole("button", { name: /read and decide/i })).last()).toBeVisible({ timeout: 20_000 });
  const [event] = await call<CalendarEvent[]>(page, "GET", "/events/search?q=Lunch%20with%20Theo");
  expect(event.title).toBe("Lunch with Theo");
  const waiting = (await call<Approval[]>(page, "GET", "/approvals")).filter((a) => a.state === "waiting");
  expect(waiting.some((a) => a.title === "Invite Theo to Lunch with Theo")).toBe(true);
});

test("an edited draft goes out as edited, and its track moves on", async ({ home: page }) => {
  await page.goto("/review");
  await page.getByText("Send a nudge to Brightside Movers").first().click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Message").fill("Hi Nadia, are the photos enough for a price?");
  await page.getByRole("button", { name: "Send email" }).click();
  await expect(page.getByRole("button", { name: /stop/i }).first()).toBeVisible();
  await expect.poll(async () => (await call<Track>(page, "GET", "/tracks/trk_move")).state, { timeout: 20_000 }).toBe("waiting_others");
  const sent = (await call<Approval[]>(page, "GET", "/approvals")).find((a) => a.title.startsWith("Send a nudge"))!;
  expect(sent.state).toBe("done");
  expect(sent.args).toMatchObject({ body: "Hi Nadia, are the photos enough for a price?" });
});

test("approving can be stopped, and saying no takes a reason", async ({ home: page }) => {
  await page.goto("/review");
  await page.getByText("Add the cake order to the Family list").first().click();
  await page.getByRole("button", { name: "Add task" }).click();
  await page.getByRole("button", { name: /stop/i }).first().click();
  await page.getByRole("button", { name: "Don’t add" }).click();
  await page.getByLabel(/Why not/).fill("Theo is doing it");
  await page.getByRole("button", { name: "Don’t add" }).click();
  await expect.poll(async () => (await call<Approval[]>(page, "GET", "/approvals")).find((a) => a.title.startsWith("Add the cake"))).toMatchObject({ state: "declined", decline_reason: "Theo is doing it" });
});
