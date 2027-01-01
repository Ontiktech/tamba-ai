"use client";

import { STARTERS } from "@/features/shell/chat-panel";
import { Conversation } from "./conversation";

export function ChatScreen() {
  return (
    <div className="flex h-full flex-col">
      <h1 className="sr-only">Chat with Tamba</h1>
      <Conversation starters={STARTERS} autoFocus />
    </div>
  );
}
