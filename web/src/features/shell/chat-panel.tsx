"use client";

import Link from "next/link";
import { ArrowsOutSimpleIcon, XIcon } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Conversation } from "@/features/chat/conversation";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export const STARTERS = ["What does my day look like?", "Lunch with Theo on Friday at 1pm", "Find an hour for a run this week", "Email Omar that I’m running late"];

/** The main conversation, beside whatever is on screen. */
export function ChatPanel() {
  const { chatOpen, setChatOpen } = useUi();
  if (!chatOpen) return null;
  return (
    <aside
      aria-label="Chat with Tamba"
      onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) setChatOpen(false); }}
      className="flex min-h-0 flex-col bg-background max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:w-full max-xl:shadow-float sm:max-xl:w-[420px] xl:my-2 xl:mr-2 xl:w-[400px] xl:shrink-0 xl:rounded-3xl animate-in fade-in-0 slide-in-from-right-4 duration-200"
    >
      <header className="flex h-14 shrink-0 items-center gap-1 border-b px-4">
        <h2 className="flex-1 text-lg">Tamba</h2>
        <Link href="/chat" aria-label="Open chat as a full page" onClick={() => setChatOpen(false)} className={cn(buttonVariants({ size: "icon-sm", variant: "ghost" }))}><ArrowsOutSimpleIcon /></Link>
        <Button size="icon-sm" variant="ghost" aria-label="Close chat" onClick={() => setChatOpen(false)}><XIcon /></Button>
      </header>
      <Conversation starters={STARTERS} autoFocus />
    </aside>
  );
}
