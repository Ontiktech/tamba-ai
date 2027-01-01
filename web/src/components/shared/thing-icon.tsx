"use client";

import {
  AirplaneTiltIcon, BarbellIcon, BicycleIcon, BinocularsIcon, BoatIcon, BookOpenIcon, CakeIcon, CalendarBlankIcon, CarIcon, CoffeeIcon, CrosshairIcon, EnvelopeIcon,
  FilmSlateIcon, FlagIcon, ForkKnifeIcon, HeartIcon, HouseSimpleIcon, IdentificationCardIcon, LaptopIcon, MusicNotesIcon, PackageIcon, PaletteIcon, PawPrintIcon,
  PersonSimpleRunIcon, PhoneIcon, ReceiptIcon, ScissorsIcon, ShieldCheckIcon, StarIcon, SuitcaseRollingIcon, TagIcon, TicketIcon, ToothIcon, TrainIcon, UsersThreeIcon, WineIcon,
  type Icon, type IconWeight,
} from "@phosphor-icons/react";
import type { EventColor } from "@/contracts";
import { tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

const ICONS: Record<string, Icon> = {
  airplane: AirplaneTiltIcon, barbell: BarbellIcon, bike: BicycleIcon, binoculars: BinocularsIcon, boat: BoatIcon, book: BookOpenIcon, cake: CakeIcon, calendar: CalendarBlankIcon,
  car: CarIcon, coffee: CoffeeIcon, focus: CrosshairIcon, envelope: EnvelopeIcon, film: FilmSlateIcon, flag: FlagIcon, fork: ForkKnifeIcon, heart: HeartIcon, house: HouseSimpleIcon,
  identification: IdentificationCardIcon, laptop: LaptopIcon, music: MusicNotesIcon, package: PackageIcon, palette: PaletteIcon, paw: PawPrintIcon, run: PersonSimpleRunIcon,
  phone: PhoneIcon, receipt: ReceiptIcon, scissors: ScissorsIcon, shield: ShieldCheckIcon, star: StarIcon, suitcase: SuitcaseRollingIcon, tag: TagIcon, ticket: TicketIcon,
  tooth: ToothIcon, train: TrainIcon, users: UsersThreeIcon, wine: WineIcon,
};
export const ICON_NAMES = Object.keys(ICONS);

export function ThingIcon({ name, weight = "duotone", className }: { name: string | null; weight?: IconWeight; className?: string }) {
  const I = ICONS[name ?? "calendar"] ?? CalendarBlankIcon;
  return <I weight={weight} className={className} aria-hidden />;
}

/** The icon on a soft tile of its own colour. */
export function ThingTile({ name, color, className, size = "md" }: { name: string | null; color: EventColor; className?: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span style={tone(color)} className={cn("tone-wash tone-ink grid shrink-0 place-items-center", { sm: "size-8 rounded-lg", md: "size-10 rounded-xl", lg: "size-14 rounded-2xl" }[size], className)}>
      <ThingIcon name={name} className={{ sm: "size-4.5", md: "size-5.5", lg: "size-8" }[size]} />
    </span>
  );
}
