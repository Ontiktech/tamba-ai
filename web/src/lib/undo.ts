"use client";

import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";

/**
 * Anything the person changes by hand can be taken back: a button for ten
 * seconds, and Ctrl+Z for as long as the page is open.
 */
type Entry = { id: string; label: string };
const stack: Entry[] = [];
let run: ((id: string) => Promise<unknown>) | null = null;

export const setUndoRunner = (fn: typeof run) => void (run = fn);

async function undo(entry: Entry) {
  const i = stack.findIndex((e) => e.id === entry.id);
  if (i >= 0) stack.splice(i, 1);
  toast.dismiss(entry.id);
  await run?.(entry.id);
  toast("Undone", { description: entry.label, duration: 2500 });
}

export function pushUndo(id: string | null, label: string) {
  if (!id) return void toast(label);
  const entry = { id, label };
  stack.push(entry);
  if (stack.length > 30) stack.shift();
  toast(label, { id, duration: 10_000, action: { label: "Undo", onClick: () => void undo(entry) } });
}

/** Returns false when there is nothing to take back. */
export function undoLast(): boolean {
  const entry = stack.at(-1);
  if (!entry) return false;
  void undo(entry);
  return true;
}

export function showError(e: unknown) {
  if (e instanceof ApiError) toast.error(e.message, { description: e.action ?? undefined });
  else toast.error("Something went wrong.", { description: "Try again in a moment." });
}
