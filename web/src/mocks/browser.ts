import { setupWorker } from "msw/browser";
import { browserZone, todayKey } from "@/lib/time";
import { db, nowIso } from "./db";
import { handlers } from "./handlers";
import { seed } from "./seed";
import { housekeeping } from "./services";

let started: Promise<void> | null = null;

export function startMocks(): Promise<void> {
  started ??= (async () => {
    db.init(seed, todayKey(browserZone()));
    await setupWorker(...handlers).start({ onUnhandledFrame: "bypass", quiet: true });
    housekeeping();
    setInterval(housekeeping, 60_000);
    setTimeout(fareDrop, 75_000);
  })();
  return started;
}

/** One background result arrives by itself, to show a watcher doing its job. */
function fareDrop() {
  const w = db.get("watchers", "wat_kyoto");
  if (!w || w.state !== "on" || db.flag("fare") || !db.account.onboarded_at) return;
  db.setFlag("fare");
  db.write("watchers", { ...w, state: "matched", last_result: { value: "£588", note: "Leaves Tuesday 30 March, one stop" }, history: [...w.history, { at: nowIso(), value: 588 }], last_run_at: nowIso(), next_run_at: null });
  db.emit({ type: "notice", title: "Kyoto fares fell to £588", detail: "That’s under your £600 limit. Tamba hasn’t booked anything.", href: "/watchers" });
}
