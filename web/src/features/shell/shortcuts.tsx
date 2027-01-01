"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Kbd } from "@/components/shared/screen";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { undoLast } from "@/lib/undo";
import { useUi } from "@/lib/ui-store";

/** True when a single letter should be typed, not treated as a command. */
export function isBusy(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (e.defaultPrevented || e.isComposing) return true;
  if (t?.closest("input, textarea, select, [contenteditable=true]")) return true;
  return !!document.querySelector('[role="dialog"]:not([data-closed]), [role="alertdialog"]:not([data-closed]), [role="menu"]:not([data-closed]), [role="listbox"]:not([data-closed])');
}

export function useGlobalShortcuts() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUi.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        return ui.setCommandOpen(!ui.commandOpen);
      }
      if (isBusy(e)) return;
      if (mod && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (undoLast()) e.preventDefault();
        return;
      }
      if (mod || e.altKey) return;
      if (e.key === "?") ui.setHelpOpen(true);
      else if (e.key === "/") ui.setCommandOpen(true);
      else if (e.key.toLowerCase() === "c") router.push("/calendar?new=1");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
}

const GROUPS: [string, [string[], string][]][] = [
  ["Anywhere", [[["Ctrl", "K"], "Search and commands"], [["/"], "Search"], [["C"], "New event"], [["Ctrl", "Z"], "Undo the last change"], [["?"], "This list"]]],
  ["In the calendar", [[["T"], "Today"], [["J"], "Next"], [["K"], "Previous"], [["D"], "Day"], [["3"], "Three days"], [["W"], "Week"], [["M"], "Month"], [["A"], "Agenda"]]],
  ["On an event", [[["Enter"], "Open it"], [["M"], "Pick it up, then use the arrows"], [["Shift", "↑ ↓"], "Make it shorter or longer"], [["Enter"], "Put it down"], [["Esc"], "Leave it where it was"]]],
];

export function ShortcutHelp() {
  const { helpOpen, setHelpOpen } = useUi();
  return (
    <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Keyboard shortcuts</DialogTitle></DialogHeader>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {GROUPS.map(([name, rows]) => (
            <section key={name}>
              <h3 className="text-base">{name}</h3>
              <dl className="mt-2 space-y-1.5">
                {rows.map(([keys, what]) => (
                  <div key={what} className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">{what}</dt>
                    <dd className="flex gap-1">{keys.map((k) => <Kbd key={k} className="h-6 min-w-6 text-xs">{k}</Kbd>)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
