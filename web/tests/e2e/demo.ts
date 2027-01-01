import { test as base, expect, type Page } from "@playwright/test";

/** Opens a page with the welcome steps already finished. */
async function onboard(page: Page) {
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Continue with Google" }).waitFor();
  await call(page, "PATCH", "/account", { onboarded_at: new Date().toISOString() });
}

/** Asks the API the way the app does, through the page. */
export const call = <T = unknown>(page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([m, p, b]) => {
      const r = await fetch(`/api${p}`, { method: m as string, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
      return (await r.json().catch(() => null)) as never;
    },
    [method, path, body] as const,
  ) as Promise<T>;

export const test = base.extend<{ home: Page }>({
  home: async ({ page }, run) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(String(e)));
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && problems.push(m.text()));
    await onboard(page);
    await run(page);
    expect(problems, "errors in the browser console").toEqual([]);
  },
});
export { expect };
