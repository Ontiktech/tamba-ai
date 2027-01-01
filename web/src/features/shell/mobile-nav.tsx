"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DotsThreeCircleIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { Tamba } from "@/components/mascot/tamba";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWaiting } from "@/features/review/approval-card";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { MAIN, MORE, isHere, type NavItem } from "./nav";
import { useMood } from "./use-mood";

export function MobileNav() {
  const path = usePathname();
  const waiting = useWaiting().length;
  const [more, setMore] = useState(false);
  const { chatOpen, setChatOpen, setCommandOpen } = useUi();
  const mood = useMood();
  const [home, calendar, tracks, review] = MAIN;
  const cell = "relative flex h-15 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-sidebar-foreground";
  const link = (n: NavItem) => {
    const here = isHere(path, n.href);
    return (
      <Link key={n.href} href={n.href} aria-current={here ? "page" : undefined} className={cn(cell, here && "text-foreground")}>
        <n.icon weight={here ? "fill" : "regular"} className={cn("size-6", here && "text-primary")} aria-hidden />
        {n.label}
        {n.href === "/review" && waiting > 0 && <span className="tnum absolute top-1.5 left-1/2 ml-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-needs px-1 text-[11px] font-bold text-[#3d2c00]">{waiting}<span className="sr-only"> waiting for you</span></span>}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" className="flex shrink-0 border-t border-sidebar-border bg-ground pb-safe lg:hidden">
      {link(home)}
      {link(calendar)}
      <button type="button" className={cn(cell, "justify-end pb-1.5")} onClick={() => setChatOpen(!chatOpen)} aria-expanded={chatOpen}>
        <span className="absolute -top-4 grid size-13 place-items-end overflow-hidden rounded-full border-4 border-ground bg-berry-wash"><Tamba variant="head" mood={mood} className="w-full" /></span>
        Ask
      </button>
      {link(review)}
      <button type="button" className={cn(cell, more && "text-foreground")} onClick={() => setMore(true)} aria-haspopup="dialog">
        <DotsThreeCircleIcon className="size-6" aria-hidden /> More
      </button>
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-safe">
          <SheetHeader><SheetTitle>More</SheetTitle></SheetHeader>
          <ul className="grid grid-cols-2 gap-2 px-4 pb-6">
            {[tracks, ...MORE].map((n) => (
              <li key={n.href}>
                <Link href={n.href} onClick={() => setMore(false)} className="flex h-12 items-center gap-3 rounded-xl bg-muted px-3 font-medium"><n.icon weight="duotone" className="size-5.5 text-primary" aria-hidden />{n.label}</Link>
              </li>
            ))}
            <li><button type="button" onClick={() => { setMore(false); setCommandOpen(true); }} className="flex h-12 w-full items-center gap-3 rounded-xl bg-muted px-3 font-medium"><MagnifyingGlassIcon weight="duotone" className="size-5.5 text-primary" aria-hidden />Search</button></li>
          </ul>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
