import {
  AddressBookIcon, BinocularsIcon, BrainIcon, CalendarDotsIcon, GearSixIcon, HouseLineIcon, LinkSimpleIcon, ListChecksIcon, PlugsConnectedIcon, StarIcon, TrayIcon, type Icon,
} from "@phosphor-icons/react";

export interface NavItem { href: string; label: string; icon: Icon }
export const MAIN: NavItem[] = [
  { href: "/", label: "Home", icon: HouseLineIcon },
  { href: "/calendar", label: "Calendar", icon: CalendarDotsIcon },
  { href: "/tracks", label: "Tracks", icon: ListChecksIcon },
  { href: "/review", label: "Review", icon: TrayIcon },
];
export const MORE: NavItem[] = [
  { href: "/watchers", label: "Watchers", icon: BinocularsIcon },
  { href: "/someday", label: "Someday", icon: StarIcon },
  { href: "/memory", label: "Memory", icon: BrainIcon },
  { href: "/contacts", label: "People", icon: AddressBookIcon },
  { href: "/booking", label: "Booking links", icon: LinkSimpleIcon },
  { href: "/connections", label: "Apps", icon: PlugsConnectedIcon },
  { href: "/settings", label: "Settings", icon: GearSixIcon },
];
export const isHere = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
