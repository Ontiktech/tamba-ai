"use client";

import { useState } from "react";
import { ArrowSquareOutIcon, ClockIcon, CopyIcon, DotsThreeIcon, MapPinIcon, PencilSimpleIcon, PlusIcon, TrashIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import type { BookingLink } from "@/contracts";
import { Screen } from "@/components/shared/screen";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { useBookingLinks, useDeleteBookingLink, useSaveBookingLink } from "@/lib/api/hooks";
import { formatMinutes } from "@/lib/time";
import { tone } from "@/lib/tone";
import { showError } from "@/lib/undo";
import { cn } from "@/lib/utils";
import { daysText } from "./hours";
import { LinkForm } from "./link-form";

export function BookingScreen() {
  const { data, error, refetch } = useBookingLinks();
  const [form, setForm] = useState<BookingLink | "new" | null>(null);
  return (
    <Screen title="Booking links" lead="Share a link and people pick a time that’s free in your calendars. They never see what else is in there." actions={<Button onClick={() => setForm("new")}><PlusIcon weight="bold" aria-hidden />New link</Button>}>
      {error ? <ErrorState error={error} retry={() => void refetch()} /> : !data ? <RowsSkeleton rows={3} /> : !data.length ? <EmptyState title="No links yet" action={<Button onClick={() => setForm("new")}>Make a link</Button>}>Try one for a coffee chat, with a couple of free hours a week.</EmptyState> : <ul className="grid gap-4 md:grid-cols-2">{data.map((l) => <LinkCard key={l.id} l={l} edit={() => setForm(l)} />)}</ul>}
      {form && <LinkForm link={form === "new" ? null : form} close={() => setForm(null)} />}
    </Screen>
  );
}

function LinkCard({ l, edit }: { l: BookingLink; edit: () => void }) {
  const save = useSaveBookingLink();
  const remove = useDeleteBookingLink();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/book/${l.slug}`);
      toast("Link copied", { description: l.active ? undefined : "It’s switched off, so nobody can book with it yet." });
    } catch {
      toast.error("Your browser didn’t allow copying.", { description: "Open the page and copy its address instead." });
    }
  };
  const Place = /video/i.test(l.location) ? VideoCameraIcon : MapPinIcon;
  return (
    <li className="flex flex-col rounded-3xl border bg-card p-5" style={tone(l.color)}>
      <div className="flex items-start gap-3">
        <span className="tone-dot mt-2 size-3 shrink-0 rounded-full" aria-hidden />
        <div className="min-w-0 flex-1"><h2 className="text-xl">{l.title}</h2><p className="truncate text-sm text-muted-foreground">/book/{l.slug}</p></div>
        <label className="flex h-8 items-center gap-2 text-sm text-muted-foreground">{l.active ? "On" : "Off"}<Switch checked={l.active} aria-label={`${l.title}, taking bookings`} onCheckedChange={(active) => save.mutate({ id: l.id, data: { active } }, { onError: showError })} /></label>
      </div>
      <dl className={cn("mt-4 space-y-1.5 text-sm", !l.active && "text-muted-foreground")}>
        <div className="flex gap-2.5"><dt><ClockIcon className="mt-0.5 size-4 text-muted-foreground" aria-hidden /><span className="sr-only">When</span></dt><dd>{formatMinutes(l.minutes)}, {daysText(l.hours)}</dd></div>
        <div className="flex gap-2.5"><dt><Place className="mt-0.5 size-4 text-muted-foreground" aria-hidden /><span className="sr-only">Where</span></dt><dd>{l.location || "No place set"}</dd></div>
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">{l.upcoming ? `${l.upcoming} booked` : "No bookings yet"}</p>
      <div className="mt-auto flex items-center gap-2 pt-5">
        <Button variant="secondary" size="sm" onClick={() => void copy()}><CopyIcon aria-hidden />Copy link</Button>
        <Button variant="ghost" size="sm" nativeButton={false} render={<a href={`/book/${l.slug}`} target="_blank" rel="noreferrer" />}><ArrowSquareOutIcon aria-hidden />Open<span className="sr-only"> {l.title} in a new tab</span></Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="ml-auto" aria-label={`More for ${l.title}`} />}><DotsThreeIcon weight="bold" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem onClick={edit}><PencilSimpleIcon aria-hidden />Change</DropdownMenuItem><DropdownMenuItem variant="destructive" onClick={() => remove.mutate({ id: l.id, title: l.title })}><TrashIcon aria-hidden />Delete</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
