"use client";

import { useId, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export function Group({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-10 last:mb-0">
      <h2 className="text-lg">{title}</h2>
      {lead && <p className="mt-0.5 max-w-[60ch] text-pretty text-muted-foreground">{lead}</p>}
      <div className="mt-2 divide-y">{children}</div>
    </section>
  );
}

/** One setting: what it is on the left, the control on the right. */
export function Row({ label, hint, children, stack }: { label: string; hint?: ReactNode; children: ReactNode; stack?: boolean }) {
  return (
    <div className={cn("flex flex-wrap gap-x-6 gap-y-2.5 py-4", stack ? "flex-col" : "items-center justify-between")}>
      <div className="min-w-0 flex-1 basis-56"><p className="font-medium">{label}</p>{hint && <p className="max-w-[52ch] text-sm text-pretty text-muted-foreground">{hint}</p>}</div>
      {children}
    </div>
  );
}

export function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <label htmlFor={id} className="min-w-0 cursor-pointer"><span className="block font-medium">{label}</span>{hint && <span id={`${id}-h`} className="block max-w-[52ch] text-sm text-pretty text-muted-foreground">{hint}</span>}</label>
      <Switch id={id} aria-describedby={hint ? `${id}-h` : undefined} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** Saves when you leave the field or press Enter. Escape puts the old text back. */
export function SavedText({ label, value, onSave, check, className, ...rest }: { label: string; value: string; onSave: (v: string) => void; check?: (v: string) => string | null; className?: string; name: string; type?: string; autoComplete?: string; placeholder?: string; inputMode?: "tel" }) {
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const commit = () => {
    if (text === null) return;
    const v = text.trim();
    const p = v === value ? null : (check?.(v) ?? null);
    setProblem(p);
    if (p) return;
    if (v !== value) onSave(v);
    setText(null);
  };
  return (
    <div className={cn("w-full sm:w-72", className)}>
      <Input
        {...rest} aria-label={label} aria-invalid={!!problem || undefined} aria-describedby={problem ? id : undefined} value={text ?? value}
        onChange={(e) => { setText(e.target.value); setProblem(null); }} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setText(null); setProblem(null); } }}
      />
      {problem && <p id={id} role="alert" className="mt-1 text-sm text-destructive">{problem}</p>}
    </div>
  );
}
