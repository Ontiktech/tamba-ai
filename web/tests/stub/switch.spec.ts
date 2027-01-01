import { expect, test } from "@playwright/test";

/** The app was built with mocking off and points at tests/stub/server.mjs. */
test("every screen runs on another backend, without the demo code", async ({ page }) => {
  const scripts: string[] = [], problems: string[] = [];
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sam");
  for (const [route, text] of [["/calendar", ""], ["/tracks", "Tracks"], ["/review", "Nothing"], ["/watchers", "Watchers"], ["/someday", "Someday"], ["/memory", "Memory"], ["/contacts", "People"], ["/connections", "Apps"], ["/booking", "No links yet"], ["/settings?tab=usage", "credits left"]]) {
    await page.goto(route);
    await expect(page.locator("main")).toContainText(text || /\d{4}/);
  }
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("tamba-demo"))).toBeNull();
  expect(problems).toEqual([]);

  await page.goto("/calendar?new=1");
  await page.getByRole("textbox", { name: "New event" }).fill("Meet the real server tomorrow at 10:00");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-event-id]", { hasText: "Meet the real server" }).first()).toBeVisible();

  await page.goto("/chat");
  await page.getByRole("textbox").last().fill("Hello there");
  await page.keyboard.press("Enter");
  await expect(page.getByText("The stub server heard: Hello there")).toBeVisible();
});
