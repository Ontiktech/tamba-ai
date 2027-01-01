"use client";

import type { ComponentType, SVGProps } from "react";
import { PlugsConnectedIcon } from "@phosphor-icons/react";
import Apple from "@thesvg/react/apple";
import Asana from "@thesvg/react/asana";
import Calendly from "@thesvg/react/calendly";
import Clickup from "@thesvg/react/clickup";
import Coda from "@thesvg/react/coda";
import Confluence from "@thesvg/react/confluence";
import Dropbox from "@thesvg/react/dropbox";
import Evernote from "@thesvg/react/evernote";
import Garmin from "@thesvg/react/garmin";
import Github from "@thesvg/react/github";
import Gitlab from "@thesvg/react/gitlab";
import Gmail from "@thesvg/react/gmail";
import Google from "@thesvg/react/google";
import GoogleCalendar from "@thesvg/react/google-calendar";
import GoogleDrive from "@thesvg/react/google-drive";
import GoogleTasks from "@thesvg/react/google-tasks";
import Granola from "@thesvg/react/granola";
import Hubspot from "@thesvg/react/hubspot";
import Icloud from "@thesvg/react/icloud";
import Intercom from "@thesvg/react/intercom";
import Jira from "@thesvg/react/jira";
import Linear from "@thesvg/react/linear";
import Microsoft from "@thesvg/react/microsoft";
import Miro from "@thesvg/react/miro";
import Notion from "@thesvg/react/notion";
import Onedrive from "@thesvg/react/microsoft-onedrive";
import Outlook from "@thesvg/react/microsoft-outlook";
import Sentry from "@thesvg/react/sentry";
import Slack from "@thesvg/react/slack";
import Stripe from "@thesvg/react/stripe";
import Teams from "@thesvg/react/microsoft-teams";
import MicrosoftTodo from "@thesvg/react/microsoft-todo";
import Todoist from "@thesvg/react/todoist";
import Trello from "@thesvg/react/trello";
import Whoop from "@thesvg/react/whoop";
import Zapier from "@thesvg/react/zapier";
import Zoom from "@thesvg/react/zoom";
import { cn } from "@/lib/utils";

/** The default Apple mark is white, which would vanish on a white tile. */
const AppleDark = (p: SVGProps<SVGSVGElement>) => <Apple {...p} variant="mono" color="#000" />;

const LOGOS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  apple: AppleDark, microsoft: Microsoft, asana: Asana, calendly: Calendly, clickup: Clickup, coda: Coda, confluence: Confluence, dropbox: Dropbox, evernote: Evernote, garmin: Garmin,
  github: Github, gitlab: Gitlab, gmail: Gmail, google: Google, "google-calendar": GoogleCalendar, "google-drive": GoogleDrive, "google-tasks": GoogleTasks,
  granola: Granola, hubspot: Hubspot, icloud: Icloud, intercom: Intercom, jira: Jira, linear: Linear, miro: Miro, notion: Notion, onedrive: Onedrive,
  outlook: Outlook, sentry: Sentry, slack: Slack, stripe: Stripe, "microsoft-teams": Teams, "microsoft-todo": MicrosoftTodo, todoist: Todoist,
  trello: Trello, whoop: Whoop, zapier: Zapier, zoom: Zoom,
};
/** No correct logo could be found for these, so they get plain initials rather than a guess. */
const INITIALS: Record<string, string> = { fireflies: "Ff", fathom: "Fa", coros: "Co", polar: "Po", "sp-global": "S&P", factset: "Fs", kiwi: "Ki", ynab: "Yn", caldav: "Dav" };

const SIZE = { sm: "size-7 rounded-lg p-1", md: "size-10 rounded-xl p-2", lg: "size-14 rounded-2xl p-2.5" } as const;

export function BrandLogo({ provider, size = "md", className }: { provider: string; size?: keyof typeof SIZE; className?: string }) {
  const Logo = LOGOS[provider];
  const box = cn("grid shrink-0 place-items-center bg-white shadow-[inset_0_0_0_1px_rgb(44_21_32/0.1)]", SIZE[size], className);
  if (Logo)
    return (
      <span className={box} aria-hidden>
        <Logo className="size-full" />
      </span>
    );
  return (
    <span className={cn(box, "bg-muted p-0 font-heading text-muted-foreground", size === "sm" ? "text-[10px]" : size === "md" ? "text-[13px]" : "text-lg")} aria-hidden>
      {INITIALS[provider] ?? <PlugsConnectedIcon weight="duotone" className="size-1/2" />}
    </span>
  );
}
