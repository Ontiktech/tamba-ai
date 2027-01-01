"use client";

import { useState } from "react";
import { PaperPlaneRightIcon } from "@phosphor-icons/react";
import { Tamba } from "@/components/mascot/tamba";
import { Button } from "@/components/ui/button";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { useAnimate, useMood } from "./use-mood";

/** One line to Tamba. Enter sends it and opens the conversation beside the page. */
export function AskBar({ big, className }: { big?: boolean; className?: string }) {
  const [text, setText] = useState("");
  const { ask, setTyping, setChatOpen } = useUi();
  const mood = useMood();
  const animate = useAnimate();
  return (
    <form
      className={cn("flex items-center gap-2.5 rounded-full border border-input bg-card pr-2 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20", big ? "h-15 pl-6" : "h-12 pl-2", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return setChatOpen(true);
        ask(text.trim());
        setText("");
        setTyping(false);
      }}
    >
      {!big && <Tamba variant="head" mood={mood} still={!animate} className="w-8" />}
      <input
        name="ask" autoComplete="off" aria-label="Ask Tamba" placeholder={big ? "Dentist on Tuesday at 9, or “find time for a run”…" : "Ask Tamba…"} value={text}
        onChange={(e) => { setText(e.target.value); setTyping(!!e.target.value); }} onBlur={() => setTyping(false)}
        className={cn("h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground", big ? "text-base" : "pointer-coarse:text-base")}
      />
      <Button type="submit" size="icon" variant={text.trim() ? "default" : "ghost"} aria-label={text.trim() ? "Send to Tamba" : "Open chat"}><PaperPlaneRightIcon weight="fill" /></Button>
    </form>
  );
}
