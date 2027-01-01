"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { Tamba } from "@/components/mascot/tamba";
import { Kbd } from "@/components/shared/screen";
import { useWaiting } from "@/features/review/approval-card";
import { useTracks, useUsage } from "@/lib/api/hooks";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { MAIN, MORE, isHere, type NavItem } from "./nav";
import { useAnimate, useMood } from "./use-mood";

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("font-heading text-[22px] leading-none font-medium tracking-tight", className)}>Tamba</span>;
}

export function Sidebar() {
  const path = usePathname();
  const waiting = useWaiting().length;
  const { data: tracks } = useTracks();
  const unread = tracks?.filter((t) => t.unread > 0 && t.state !== "suggested").length ?? 0;
  const setCommandOpen = useUi((s) => s.setCommandOpen);
  const mood = useMood();
  const animate = useAnimate();
  const item = (n: NavItem) => {
    const here = isHere(path, n.href);
    return (
      <li key={n.href}>
        <Link
          href={n.href} aria-current={here ? "page" : undefined}
          className={cn("flex h-9 items-center gap-3 rounded-xl px-3 font-medium text-sidebar-foreground transition-colors", here ? "bg-sidebar-accent text-foreground" : "hover:bg-sidebar-accent/55")}
        >
          <n.icon weight={here ? "fill" : "regular"} className={cn("size-5", here && "text-primary")} aria-hidden />
          <span className="flex-1">{n.label}</span>
          {n.href === "/review" && waiting > 0 && <span className="tnum grid h-5 min-w-5 place-items-center rounded-full bg-needs px-1.5 text-xs font-bold text-[#3d2c00]"><span className="sr-only">, </span>{waiting}<span className="sr-only"> waiting for you</span></span>}
          {n.href === "/tracks" && unread > 0 && <span className="tnum text-xs font-semibold text-sidebar-foreground/85">{unread} new</span>}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Main" className="flex w-58 shrink-0 flex-col overflow-y-auto pt-4 pb-3 pl-3 max-lg:hidden">
      <Link href="/" className="mb-4 flex items-center gap-2.5 rounded-xl px-1.5" aria-label="Tamba, home">
        <Tamba variant="head" mood={mood} still={!animate} className="w-11" />
        <Wordmark />
      </Link>
      <button type="button" onClick={() => setCommandOpen(true)} className="mb-4 flex h-9 items-center gap-3 rounded-xl border border-sidebar-border px-3 text-sidebar-foreground transition-colors hover:bg-sidebar-accent/55">
        <MagnifyingGlassIcon className="size-5" aria-hidden /> <span className="flex-1 text-left">Search</span> <Kbd className="border-sidebar-border bg-transparent text-sidebar-foreground">Ctrl K</Kbd>
      </button>
      <ul className="space-y-0.5">{MAIN.map(item)}</ul>
      <ul className="mt-5 space-y-0.5">{MORE.map(item)}</ul>
      <Credits />
    </nav>
  );
}

/** Quiet most of the time. Speaks up at 80 percent and at the limit. */
function Credits() {
  const { data } = useUsage();
  if (!data) return null;
  const share = Math.min(1, data.used / data.allowance);
  return (
    <Link href="/settings?tab=usage" className="mt-auto block rounded-xl px-3 pt-6 pb-1 text-sm text-sidebar-foreground hover:text-foreground">
      <span className="tnum flex justify-between"><span>{share >= 1 ? "Out of credits" : share >= 0.8 ? "Nearly out of credits" : "Credits"}</span><span>{data.used.toLocaleString("en-GB")} of {data.allowance.toLocaleString("en-GB")}</span></span>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sidebar-border" aria-hidden>
        <span className={cn("block h-full origin-left rounded-full", share >= 0.8 ? "bg-needs" : "bg-sage")} style={{ width: `${share * 100}%` }} />
      </span>
    </Link>
  );
}
