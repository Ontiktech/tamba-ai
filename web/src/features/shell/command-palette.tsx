"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlusIcon, ChatCircleDotsIcon, KeyboardIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import { Kbd } from "@/components/shared/screen";
import { ThingIcon } from "@/components/shared/thing-icon";
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useContacts, useEventSearch, usePrefs, useTracks } from "@/lib/api/hooks";
import { formatDateOnly, formatDay, formatTime } from "@/lib/time";
import { useUi } from "@/lib/ui-store";
import { MAIN, MORE } from "./nav";

export function CommandPalette() {
  const { commandOpen, setCommandOpen } = useUi();
  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen} title="Search and commands" description="Find an event, a track or a person, or jump to a screen." className="top-[14dvh] sm:max-w-xl">
      <Palette />
    </CommandDialog>
  );
}

function Palette() {
  const [q, setQ] = useState("");
  const router = useRouter();
  const prefs = usePrefs();
  const { resolvedTheme, setTheme } = useTheme();
  const { setCommandOpen, setHelpOpen, openEvent, ask } = useUi();
  const { data: found } = useEventSearch(q);
  const { data: tracks } = useTracks();
  const { data: contacts } = useContacts();
  const needle = q.trim().toLowerCase();
  const has = (...words: (string | null)[]) => words.some((w) => w?.toLowerCase().includes(needle));
  const go = (fn: () => void) => () => { setCommandOpen(false); fn(); };
  const screens = [...MAIN, { href: "/chat", label: "Chat", icon: ChatCircleDotsIcon }, ...MORE].filter((n) => has(n.label));
  const trackHits = needle ? (tracks ?? []).filter((t) => t.state !== "suggested" && has(t.title, t.brief)).slice(0, 5) : [];
  const people = needle ? (contacts ?? []).filter((c) => has(c.name, c.nickname, c.emails[0])).slice(0, 4) : [];
  const events = needle.length > 1 ? (found ?? []).slice(0, 6) : [];
  const dark = resolvedTheme === "dark";
  return (
    <Command shouldFilter={false} loop>
      <CommandInput placeholder="Search, or write something for Tamba…" value={q} onValueChange={setQ} />
      <CommandList className="mt-1">
        {events.length > 0 && (
          <CommandGroup heading="Events">
            {events.map((e) => (
              <CommandItem key={e.id} value={e.id} onSelect={go(() => openEvent(e.id))}>
                <ThingIcon name={e.icon} className="text-primary" /><span className="truncate">{e.title}</span>
                <span className="tnum ml-auto shrink-0 text-sm text-muted-foreground">{e.all_day ? formatDateOnly(e.start_date!) : `${formatDay(e.start_at!, prefs.time_zone)}, ${formatTime(e.start_at!, prefs)}`}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {trackHits.length > 0 && (
          <CommandGroup heading="Tracks">
            {trackHits.map((t) => <CommandItem key={t.id} value={t.id} onSelect={go(() => router.push(`/tracks/${t.id}`))}><ThingIcon name={t.icon} className="text-primary" />{t.title}</CommandItem>)}
          </CommandGroup>
        )}
        {people.length > 0 && (
          <CommandGroup heading="People">
            {people.map((c) => <CommandItem key={c.id} value={c.id} onSelect={go(() => router.push(`/contacts?id=${c.id}`))}><ThingIcon name="users" className="text-primary" />{c.name}</CommandItem>)}
          </CommandGroup>
        )}
        {needle && (
          <CommandGroup heading="Ask">
            <CommandItem value="ask-tamba" onSelect={go(() => ask(q.trim()))}><ChatCircleDotsIcon weight="duotone" className="text-primary" /><span className="truncate">Ask Tamba: “{q.trim()}”</span></CommandItem>
          </CommandGroup>
        )}
        {screens.length > 0 && (
          <CommandGroup heading="Go to">
            {screens.map((n) => <CommandItem key={n.href} value={n.href} onSelect={go(() => router.push(n.href))}><n.icon />{n.label}</CommandItem>)}
          </CommandGroup>
        )}
        {(!needle || has("new event create", "keyboard shortcuts", "dark light theme")) && (
          <CommandGroup heading="Do">
            {has("new event create") && <CommandItem value="new" onSelect={go(() => router.push("/calendar?new=1"))}><CalendarPlusIcon />New event<Kbd className="ml-auto">C</Kbd></CommandItem>}
            {has("keyboard shortcuts") && <CommandItem value="keys" onSelect={go(() => setHelpOpen(true))}><KeyboardIcon />Keyboard shortcuts<Kbd className="ml-auto">?</Kbd></CommandItem>}
            {has("dark light theme") && <CommandItem value="theme" onSelect={go(() => setTheme(dark ? "light" : "dark"))}>{dark ? <SunIcon /> : <MoonIcon />}{dark ? "Light theme" : "Dark theme"}</CommandItem>}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}
