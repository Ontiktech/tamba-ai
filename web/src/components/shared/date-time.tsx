"use client";

import { useState } from "react";
import { format } from "date-fns";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePrefs } from "@/lib/api/hooks";
import { formatDateOnly } from "@/lib/time";
import { cn } from "@/lib/utils";

const toDate = (d: string) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** A date without a time, as 2027-01-13. */
export function DateField({ value, onChange, label, clearable, placeholder = "No date", className }: { value: string | null; onChange: (d: string | null) => void; label: string; clearable?: boolean; placeholder?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { week_start } = usePrefs();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="outline" className={cn("h-10 justify-start rounded-xl px-3.5 font-normal", className)} aria-label={`${label}: ${value ? formatDateOnly(value) : placeholder}`} />}
      >
        <CalendarBlankIcon className="text-muted-foreground" aria-hidden />
        <span className={cn(!value && "text-muted-foreground")}>{value ? formatDateOnly(value) : placeholder}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <Calendar mode="single" weekStartsOn={week_start} selected={value ? toDate(value) : undefined} defaultMonth={value ? toDate(value) : undefined} onSelect={(d) => { if (d) { onChange(format(d, "yyyy-MM-dd")); setOpen(false); } }} autoFocus />
        {clearable && value && <Button type="button" variant="ghost" size="sm" onClick={() => { onChange(null); setOpen(false); }}>Remove date</Button>}
      </PopoverContent>
    </Popover>
  );
}

const show = (t: string, h24: boolean) => {
  const [h, m] = t.split(":").map(Number);
  return h24 ? t : `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
/** Reads "9", "930", "9.30", "9:30pm" and "21:30". */
export function readTime(s: string): string | null {
  const m = /^\s*(\d{1,2})(?:[:.\s]?(\d{2}))?\s*(a|p)?\.?m?\.?\s*$/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
  return h > 23 || min > 59 ? null : `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Type a time in any common form, or nudge it with the arrow keys. */
export function TimeField({ value, onChange, label, className }: { value: string; onChange: (t: string) => void; label: string; className?: string }) {
  const { hour_24 } = usePrefs();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text !== null) {
      const t = readTime(text);
      if (t) onChange(t);
    }
    setText(null);
  };
  const nudge = (by: number) => {
    const [h, m] = (readTime(text ?? "") ?? value).split(":").map(Number);
    const n = (((h * 60 + m + by) % 1440) + 1440) % 1440;
    setText(null);
    onChange(`${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`);
  };
  return (
    <Input
      inputMode={hour_24 ? "numeric" : "text"} autoComplete="off" aria-label={label} className={cn("tnum w-24", className)} value={text ?? show(value, hour_24)}
      onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") { e.preventDefault(); nudge(15); }
        else if (e.key === "ArrowDown") { e.preventDefault(); nudge(-15); }
        else if (e.key === "Enter") commit();
      }}
    />
  );
}
