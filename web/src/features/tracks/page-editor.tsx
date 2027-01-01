"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import { CheckSquareIcon, ListBulletsIcon, TableIcon, TextBIcon, TextHTwoIcon, TextItalicIcon, type Icon } from "@phosphor-icons/react";
import type { Page } from "@/contracts";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError } from "@/lib/api/client";
import { useSavePage } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";

/** Checklist items say who does them: Tamba, you, or someone else. */
const OwnedTask = TaskItem.extend({
  addAttributes() {
    return { ...this.parent?.(), owner: { default: null, parseHTML: (el) => el.getAttribute("data-owner"), renderHTML: (a) => (a.owner ? { "data-owner": a.owner as string } : {}) } };
  },
}).configure({ nested: true });

export const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }),
  TaskList, OwnedTask, TableKit.configure({ table: { resizable: false } }),
  Placeholder.configure({ placeholder: "Write anything Tamba should know…" }),
];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function PageEditor({ page, trackId, onReady }: { page: Page; trackId: string; onReady?: (e: Editor | null) => void }) {
  const save = useSavePage(trackId);
  const { mutate } = save;
  const base = useRef(page);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [status, setStatus] = useState<"" | "Saving…" | "Saved">("");
  const [theirs, setTheirs] = useState<Page | null>(null);

  const push = useCallback((editor: Editor, version = base.current.version) => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    setStatus("Saving…");
    dirty.current = false;
    mutate({ id: base.current.id, body: editor.getJSON(), version }, {
      onSuccess: (p) => { base.current = p; setTheirs(null); setStatus("Saved"); },
      onError: (e) => { dirty.current = true; setStatus(""); if (e instanceof ApiError && e.status === 409 && e.current) setTheirs(e.current as Page); },
    });
  }, [mutate]);

  const editor = useEditor({
    extensions, content: page.body as JSONContent, immediatelyRender: false,
    editorProps: { attributes: { class: "tamba-page outline-none min-h-60", "aria-label": `Page for ${page.title}`, role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => {
      dirty.current = true;
      setStatus("");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => push(e), 900);
    },
    onBlur: ({ editor: e }) => push(e),
  });
  useEffect(() => onReady?.(editor), [editor, onReady]);

  // Changes from Tamba appear by themselves unless there is unsaved writing here
  useEffect(() => {
    if (!editor || page.version <= base.current.version) return;
    if (dirty.current) return;
    base.current = page;
    if (!same(editor.getJSON(), page.body)) editor.commands.setContent(page.body as JSONContent, { emitUpdate: false });
  }, [editor, page]);
  // Save on the way out
  useEffect(() => () => { if (editor && dirty.current && !editor.isDestroyed) push(editor); }, [editor, push]);

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-2 mb-3 flex flex-wrap items-center gap-0.5 bg-background px-2 py-2">
        {editor && <Toolbar editor={editor} />}
        <span role="status" className="ml-auto text-sm text-muted-foreground">{status}</span>
      </div>
      {theirs && editor && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-needs-wash px-4 py-3 text-needs-ink">
          <p className="flex-1 basis-60">Tamba changed this page while you were writing.</p>
          <Button size="sm" variant="outline" onClick={() => { dirty.current = true; push(editor, theirs.version); }}>Keep mine</Button>
          <Button size="sm" variant="outline" onClick={() => { base.current = theirs; dirty.current = false; editor.commands.setContent(theirs.body as JSONContent, { emitUpdate: false }); setTheirs(null); }}>Use Tamba’s</Button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

const OWNERS = [{ value: "none", label: "No one yet" }, { value: "Tamba", label: "Tamba" }, { value: "You", label: "You" }, { value: "Others", label: "Others" }];

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ bold: e.isActive("bold"), italic: e.isActive("italic"), h2: e.isActive("heading", { level: 2 }), list: e.isActive("bulletList"), task: e.isActive("taskItem"), table: e.isActive("table"), owner: (e.getAttributes("taskItem").owner as string | null) ?? "none" }),
  });
  const b = (label: string, I: Icon, on: boolean, run: () => void) => <Button key={label} size="icon-sm" variant="ghost" aria-label={label} title={label} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={run} className={cn(on && "bg-muted text-primary")}><I /></Button>;
  return (
    <div role="toolbar" aria-label="Formatting" className="-ml-2 flex flex-wrap items-center gap-0.5">
      {b("Heading", TextHTwoIcon, s.h2, () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
      {b("Bold", TextBIcon, s.bold, () => editor.chain().focus().toggleBold().run())}
      {b("Italic", TextItalicIcon, s.italic, () => editor.chain().focus().toggleItalic().run())}
      {b("List", ListBulletsIcon, s.list, () => editor.chain().focus().toggleBulletList().run())}
      {b("Checklist", CheckSquareIcon, s.task, () => editor.chain().focus().toggleTaskList().run())}
      {b("Table", TableIcon, s.table, () => (s.table ? editor.chain().focus().deleteTable().run() : editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()))}
      {s.task && (
        <Select items={OWNERS} value={s.owner} onValueChange={(v) => editor.chain().focus().updateAttributes("taskItem", { owner: v === "none" ? null : v }).run()}>
          <SelectTrigger size="sm" aria-label="Who does this" className="ml-1"><SelectValue /></SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>{OWNERS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </div>
  );
}
