"use client";

import { DotsThreeIcon, EyeIcon, EyeSlashIcon, StackIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Calendar } from "@/contracts";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useCalendars, usePatchCalendar, usePrefs, useRemoveCalendar } from "@/lib/api/hooks";
import { timeAgo } from "@/lib/time";
import { COLORS, tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

/** Which calendars are shown, and how each one is doing. */
export function CalendarsMenu({ onFollow }: { onFollow: () => void }) {
  const { data } = useCalendars();
  const hidden = data?.filter((c) => !c.visible).length ?? 0;
  const groups = Object.entries(Object.groupBy(data ?? [], (c) => c.account_label));
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" aria-label={`Calendars${hidden ? `, ${hidden} hidden` : ""}`} className="max-sm:size-9 max-sm:px-0 max-sm:pointer-coarse:size-11" />}><StackIcon aria-hidden /><span className="max-sm:hidden">Calendars{hidden > 0 && <span className="text-muted-foreground"> ({hidden} hidden)</span>}</span></PopoverTrigger>
      <PopoverContent align="end" className="max-h-(--available-height) w-80 gap-3 overflow-y-auto">
        <PopoverTitle className="font-heading text-lg">Calendars</PopoverTitle>
        {groups.map(([label, list]) => (
          <section key={label}>
            <h3 className="font-sans text-xs font-medium text-muted-foreground">{label}</h3>
            <ul className="mt-1">{list!.map((c) => <Row key={c.id} c={c} />)}</ul>
          </section>
        ))}
        <Button variant="outline" size="sm" className="self-start" onClick={onFollow}>Follow a calendar</Button>
      </PopoverContent>
    </Popover>
  );
}

function Row({ c }: { c: Calendar }) {
  const patch = usePatchCalendar();
  const remove = useRemoveCalendar();
  const prefs = usePrefs();
  return (
    <li className="flex min-h-9 items-center gap-2.5">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
        <input type="checkbox" checked={c.visible} onChange={(e) => patch.mutate({ id: c.id, visible: e.target.checked })} style={{ ...tone(c.color), accentColor: "var(--tone)" }} className="size-4.5" />
        <span className={cn("truncate", !c.visible && "text-muted-foreground")}>{c.name}</span>
        {c.sync_error && <span className="flex items-center gap-1 text-xs text-needs-ink"><WarningCircleIcon weight="fill" className="size-4 text-needs" aria-hidden />Not syncing</span>}
      </label>
      {c.last_synced_at && !c.sync_error && <span className="text-xs text-muted-foreground">{timeAgo(c.last_synced_at, prefs)}</span>}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" aria-label={`Options for ${c.name}`} />}><DotsThreeIcon weight="bold" /></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <div className="grid grid-cols-5 gap-1.5 p-1.5" role="group" aria-label="Colour">
            {COLORS.map((color) => <DropdownMenuItem key={color} aria-label={color} style={tone(color)} className={cn("tone-dot size-7 rounded-full p-0 focus:ring-2 focus:ring-ring", c.color === color && "ring-2 ring-foreground ring-offset-2 ring-offset-popover")} onClick={() => patch.mutate({ id: c.id, color })} />)}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => patch.mutate({ id: c.id, visible: !c.visible })}>{c.visible ? <EyeSlashIcon /> : <EyeIcon />}{c.visible ? "Hide" : "Show"}</DropdownMenuItem>
          {c.kind === "ics" && <DropdownMenuItem variant="destructive" onClick={() => remove.mutate({ id: c.id, name: c.name })}>Stop following</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
