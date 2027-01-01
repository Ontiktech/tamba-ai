/** Small helpers for writing page documents (ProseMirror JSON). */
import type { PageBody } from "@/contracts";

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string; marks?: { type: string }[] };

/** Use **bold** inside strings. */
const inline = (s: string): Node[] =>
  s.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) =>
    t.startsWith("**") ? { type: "text", text: t.slice(2, -2), marks: [{ type: "bold" }] } : { type: "text", text: t },
  );

export const h = (text: string, level = 2): Node => ({ type: "heading", attrs: { level }, content: inline(text) });
export const p = (text: string): Node => ({ type: "paragraph", content: text ? inline(text) : [] });
export const ul = (...items: string[]): Node => ({
  type: "bulletList",
  content: items.map((t) => ({ type: "listItem", content: [p(t)] })),
});
export const tasks = (...items: [text: string, done: boolean, owner: "Tamba" | "You" | "Others"][]): Node => ({
  type: "taskList",
  content: items.map(([t, checked, owner]) => ({ type: "taskItem", attrs: { checked, owner }, content: [p(t)] })),
});
export const table = (head: string[], ...rows: string[][]): Node => ({
  type: "table",
  content: [
    { type: "tableRow", content: head.map((t) => ({ type: "tableHeader", content: [p(t)] })) },
    ...rows.map((r) => ({ type: "tableRow", content: r.map((t) => ({ type: "tableCell", content: [p(t)] })) })),
  ],
});
export const doc = (...content: Node[]): PageBody => ({ type: "doc", content });
