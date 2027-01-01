"use client";

import { useMemo, useState } from "react";
import { CaretDownIcon, GlobeHemisphereWestIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNow } from "@/features/shell/providers";
import { browserZone, formatTime, zoneName } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Find a time zone by city. Shows the time there now, so a wrong pick is easy to spot. */
export function ZoneField({ value, onChange, hour_24 = true, className }: { value: string; onChange: (tz: string) => void; hour_24?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const now = useNow();
  const zones = useMemo(() => [...new Set([browserZone(), value, ...Intl.supportedValuesOf("timeZone")])], [value]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" className={cn("h-10 max-w-full justify-start rounded-xl px-3.5 font-normal", className)} aria-label={`Time zone: ${zoneName(value)}`} />}>
        <GlobeHemisphereWestIcon className="text-muted-foreground" aria-hidden /><span className="truncate">{zoneName(value)}</span><CaretDownIcon className="ml-auto text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput placeholder="Find a city" aria-label="Find a city" />
          <CommandList className="max-h-72">
            <CommandEmpty>No city by that name. Try a larger one nearby.</CommandEmpty>
            <CommandGroup>
              {open && zones.map((z) => <CommandItem key={z} value={z.replace(/_/g, " ")} data-checked={z === value} onSelect={() => { onChange(z); setOpen(false); }}><span className="flex-1 truncate">{zoneName(z)}</span><span className="tnum text-muted-foreground">{formatTime(now, { time_zone: z, hour_24 })}</span></CommandItem>)}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
