"use client";

import type { ReactNode } from "react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "@/lib/utils";

/** One choice from a few, all visible. Arrow keys move between them. */
export function Segmented<T extends string | number>({ label, value, onChange, options, className }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <RadioGroup aria-label={label} value={value} onValueChange={(v) => onChange(v as T)} className={cn("inline-flex flex-wrap rounded-full bg-muted p-1", className)}>
      {options.map((o) => (
        <Radio.Root
          key={o.value} value={o.value} nativeButton render={<button type="button" />}
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-muted-foreground outline-none transition-[background-color,color,box-shadow] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-checked:bg-card data-checked:font-semibold data-checked:text-foreground data-checked:shadow-sm pointer-coarse:h-10 dark:data-checked:bg-input [&_svg]:size-4"
        >
          {o.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
