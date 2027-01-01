import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import type { Approval } from "@/contracts";
import { call, expect, test } from "./demo";

const ROUTES = ["/", "/chat", "/calendar", "/tracks", "/tracks/trk_move", "/review", "/watchers", "/someday", "/memory", "/contacts", "/connections", "/booking", "/settings?tab=preferences", "/settings?tab=usage", "/book/maya-coffee"];

async function check(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.failureSummary?.split("\n")[1]?.trim().slice(0, 170)}`).join(" | ")}`)).toEqual([]);
}

for (const theme of ["light", "dark"] as const)
  test.describe(theme, () => {
    test.use({ colorScheme: theme });
    for (const route of ROUTES)
      test(`${route} has no known accessibility problems`, async ({ home: page }) => {
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.goto(route);
        await page.locator("main h1, main h2, main form").first().waitFor();
        await page.waitForTimeout(700);
        await check(page);
      });
  });

/** Things that open on top of a screen. */
const OPEN: [string, string, (p: Page) => Promise<void>][] = [
  ["the short event form", "/calendar?new=1", async (p) => p.getByRole("textbox", { name: "New event" }).waitFor()],
  ["the full event form", "/calendar?new=1", async (p) => { await p.getByRole("button", { name: "More options" }).click(); await p.getByRole("dialog").waitFor(); }],
  ["an event", "/calendar", async (p) => { await p.locator("[data-event-id]").first().click({ delay: 100 }); await p.getByRole("dialog").waitFor(); }],
  ["the booking link form", "/booking", async (p) => { await p.getByRole("button", { name: "New link" }).click(); await p.getByRole("dialog").waitFor(); }],
  ["search", "/tracks", async (p) => { await p.getByRole("heading", { level: 1 }).waitFor(); await p.keyboard.press("Control+k"); await p.getByRole("combobox").waitFor(); }],
  ["connecting an app", "/connections", async (p) => { await p.getByRole("button", { name: "Connect Notion" }).click(); await p.getByRole("dialog").waitFor(); }],
  ["a visitor’s details", "/book/maya-coffee", async (p) => { await p.getByRole("button", { name: /^\d{1,2}([:.]\d{2})?( ?[ap]m)?$/ }).first().click(); await p.getByLabel("Your name").waitFor(); }],
];
for (const [name, route, open] of OPEN)
  test(`${name} has no known accessibility problems`, async ({ home: page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route);
    await open(page);
    await page.waitForTimeout(500);
    await check(page);
  });

test("the welcome steps have no known accessibility problems", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  await check(page);
});

test("a request can be read and approved with the keyboard alone", async ({ home: page }) => {
  await page.goto("/review");
  const button = page.getByRole("button", { name: "Move event" });
  await button.waitFor();
  for (let i = 0; i < 60 && !(await button.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await call<Approval[]>(page, "GET", "/approvals")).find((a) => a.title.startsWith("Move physio"))?.state).not.toBe("waiting");
});
