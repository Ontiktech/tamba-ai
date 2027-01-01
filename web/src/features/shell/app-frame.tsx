"use client";

import { useCallback, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { EventPanel } from "@/features/calendar/event-panel";
import { useAccount, useUndoRunner } from "@/lib/api/hooks";
import { useLiveUpdates } from "@/lib/api/stream";
import { useUi } from "@/lib/ui-store";
import { AskBar } from "./ask-bar";
import { ChatPanel } from "./chat-panel";
import { CommandPalette } from "./command-palette";
import { MobileNav } from "./mobile-nav";
import { ShortcutHelp, useGlobalShortcuts } from "./shortcuts";
import { Sidebar } from "./sidebar";

export function AppFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const account = useAccount();
  const chatOpen = useUi((s) => s.chatOpen);
  useLiveUpdates(useCallback((href) => router.push(href), [router]));
  useGlobalShortcuts();
  useUndoRunner();


  const isNew = account.data && !account.data.onboarded_at;
  useEffect(() => {
    if (isNew) router.replace("/welcome");
  }, [isNew, router]);

  if (account.error) return <div className="grid h-dvh place-items-center bg-background"><ErrorState error={account.error} retry={() => void account.refetch()} /></div>;
  if (!account.data || isNew) return <div className="h-dvh bg-ground" aria-busy />;

  // Home has its own ask bar at the top, and chat pages have a message box
  const ownBox = path === "/" || path === "/chat" || /^\/tracks\/.+/.test(path);
  return (
    <div className="flex h-dvh flex-col">
      <a href="#main" className="fixed top-2 left-2 z-50 -translate-y-20 rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground focus:translate-y-0">Skip to content</a>
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main id="main" tabIndex={-1} className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-background outline-none lg:my-2 lg:mr-2 lg:ml-3 lg:rounded-3xl">
          <div className="min-h-0 flex-1">{children}</div>
          {!ownBox && !chatOpen && (
            <div className="shrink-0 px-4 pt-2 pb-3 max-lg:hidden"><AskBar className="mx-auto max-w-xl" /></div>
          )}
        </main>
        {path !== "/chat" && <ChatPanel />}
      </div>
      <MobileNav />
      <EventPanel />
      <CommandPalette />
      <ShortcutHelp />
    </div>
  );
}
