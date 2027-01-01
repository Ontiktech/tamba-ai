import type { Account, Connection } from "@/contracts";
import { call, expect, test } from "./demo";

test("the welcome steps end on Home, and mail can be refused", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("What should I call you?").fill("May");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Google Calendar" }).click();
  await page.getByRole("heading", { name: "Here’s your week" }).waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByText("Your calendar over the past three months")).toBeVisible();
  await expect(page.getByText("Email signature")).toHaveCount(0);
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("button", { name: "Open my day" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("May");
  const gmail = (await call<Connection[]>(page, "GET", "/connections")).find((c) => c.provider === "gmail");
  expect(gmail?.read_policy).toBe("never");
});

test("a visitor books, moves and cancels a time", async ({ home: page }) => {
  await page.goto("/book/maya-coffee");
  const time = () => page.getByRole("button", { name: /^\d{1,2}[:.]\d{2}( ?[ap]m)?$|^\d{1,2}\s?[ap]m$/ });
  await time().first().click();
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Add your name" })).toBeVisible();
  await page.getByLabel("Your name").fill("Sam Ortiz");
  await page.getByLabel("Email").fill("sam@post.example");
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(page.getByText("You’re booked")).toBeVisible();
  await page.getByRole("button", { name: "Change time" }).click();
  await time().nth(1).click();
  await page.getByRole("button", { name: "Move to this time" }).click();
  await expect(page.getByText("You’re booked")).toBeVisible();
  const events = await call<{ title: string }[]>(page, "GET", "/events/search?q=Sam%20Ortiz");
  expect(events.filter((e) => e.title === "Coffee chat with Sam Ortiz")).toHaveLength(1);
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  expect(await call<unknown[]>(page, "GET", "/events/search?q=Sam%20Ortiz")).toHaveLength(0);
});

test("a new booking link can be made and opened", async ({ home: page }) => {
  await page.goto("/booking");
  await page.getByRole("button", { name: "New link" }).click();
  await page.getByLabel("Name").fill("Portfolio review");
  await expect(page.getByLabel(/Address/)).toHaveValue("portfolio-review");
  await page.getByRole("button", { name: "Create link" }).click();
  await expect(page.getByRole("heading", { name: "Portfolio review" })).toBeVisible();
  await page.goto("/book/portfolio-review");
  await expect(page.getByRole("heading", { name: "Pick a time" })).toBeVisible();
});

test("a broken connection can be repaired", async ({ home: page }) => {
  await page.goto("/connections");
  await page.getByRole("button", { name: "Sign in again" }).click();
  await expect(page.getByText("Apple signed Tamba out")).toHaveCount(0);
  await page.goto("/calendar");
  await page.locator("[data-slot=event-calendar-day-column]").first().waitFor();
  await expect(page.getByText(/has not synced/)).toHaveCount(0);
});

test("resetting the demo puts everything back", async ({ home: page }) => {
  await call(page, "PATCH", "/account", { call_me: "Somebody" });
  await page.goto("/settings?tab=demo");
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reset demo" }).click();
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(await call<Account>(page, "GET", "/account")).toMatchObject({ call_me: "Maya", onboarded_at: null });
});

test("search opens with Ctrl+K and finds a track", async ({ home: page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("Harbour");
  await page.getByRole("option", { name: /Move to Harbour Street/ }).first().click();
  await expect(page).toHaveURL(/\/tracks\/trk_move/);
});
