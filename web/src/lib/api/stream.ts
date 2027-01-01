"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Message, StreamEvent, type Account } from "@/contracts";
import { useUi } from "@/lib/ui-store";
import { API_BASE } from "./client";
import { keys, messagesKey, upsertMessage } from "./hooks";

/** Listens to GET /stream and keeps what is on screen in step with the server. */
export function useLiveUpdates(openHref: (href: string) => void) {
  const qc = useQueryClient();
  useEffect(() => {
    const source = new EventSource(`${API_BASE}/stream`, { withCredentials: true });
    let opened = false;
    source.onopen = () => {
      // After a dropped connection, catch up on anything missed
      if (opened) void qc.invalidateQueries();
      opened = true;
    };
    source.onmessage = (m: MessageEvent<string>) => {
      const parsed = StreamEvent.safeParse(JSON.parse(m.data));
      if (!parsed.success) return;
      const e = parsed.data;
      switch (e.type) {
        case "changed":
          for (const r of e.resources) void qc.invalidateQueries({ queryKey: keys[r] });
          break;
        case "message":
          upsertMessage(qc, e.message);
          break;
        case "delta":
          qc.setQueryData<Message[]>(messagesKey(e.track_id, e.event_id), (list) =>
            list?.map((msg) =>
              msg.id === e.message_id
                ? { ...msg, parts: msg.parts.map((p, i) => (i === e.part && p.type === "text" ? { ...p, text: p.text + e.text } : p)) }
                : msg,
            ),
          );
          break;
        case "run":
          useUi.getState().setRun(e.track_id ?? e.event_id ?? "main", e.state);
          break;
        case "notice":
          toast(e.title, { description: e.detail ?? undefined, duration: 8000, action: e.href ? { label: "Open", onClick: () => openHref(e.href!) } : undefined });
          useUi.getState().cheer();
          if (document.hidden && qc.getQueryData<Account>(keys.account)?.notifications.browser && Notification.permission === "granted") {
            const n = new Notification(e.title, { body: e.detail ?? undefined });
            n.onclick = () => { window.focus(); if (e.href) openHref(e.href); n.close(); };
          }
          break;
      }
    };
    return () => source.close();
  }, [qc, openHref]);
}
