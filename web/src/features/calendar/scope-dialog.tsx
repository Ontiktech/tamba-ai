"use client";

import { useState } from "react";
import type { RepeatScope } from "@/contracts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const OPTIONS: [RepeatScope, string, string][] = [
  ["this", "Only this one", "The rest stay as they are"],
  ["following", "This and later ones", "Earlier ones stay as they are"],
  ["all", "All of them", "Past ones change too"],
];

/** Asked whenever a change could touch more than one date. */
export function ScopeDialog({ open, title, action, destructive, onCancel, onPick, children }: { open: boolean; title: string; action: string; destructive?: boolean; onCancel: () => void; onPick: (s: RepeatScope) => void; children?: React.ReactNode }) {
  const [scope, setScope] = useState<RepeatScope>("this");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>This event repeats. Which dates do you mean?</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Which dates" className="space-y-1.5">
          {OPTIONS.map(([v, label, detail]) => (
            <label key={v} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/30", scope === v && "border-primary bg-berry-wash text-berry-ink")}>
              <input type="radio" name="scope" value={v} checked={scope === v} onChange={() => setScope(v)} className="size-4 outline-none" />
              <span><span className="block font-semibold">{label}</span><span className={cn("text-sm", scope !== v && "text-muted-foreground")}>{detail}</span></span>
            </label>
          ))}
        </div>
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={() => onPick(scope)}>{action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
