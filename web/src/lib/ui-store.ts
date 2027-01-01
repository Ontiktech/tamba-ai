"use client";

/** Interface state only. Nothing here belongs to the server. */
import { create } from "zustand";
import type { CalendarEvent, EventInput } from "@/contracts";

export type FormTarget = { mode: "new"; draft: Partial<EventInput> } | { mode: "edit"; event: CalendarEvent };

type Run = "thinking" | "talking" | "idle";

interface UiState {
  chatOpen: boolean;
  setChatOpen: (v: boolean) => void;
  /** Text waiting to be put in the main message box. */
  draft: string | null;
  ask: (text: string) => void;
  takeDraft: () => string | null;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  /** Event shown in the details panel. */
  eventId: string | null;
  openEvent: (id: string | null) => void;
  /** The full event form, open from anywhere. */
  form: FormTarget | null;
  openForm: (f: FormTarget | null) => void;
  runs: Record<string, Run>;
  setRun: (key: string, run: Run) => void;
  /** Tamba is briefly pleased about something. */
  happyUntil: number;
  cheer: () => void;
  typing: boolean;
  setTyping: (v: boolean) => void;
}

export const useUi = create<UiState>((set, get) => ({
  chatOpen: false,
  setChatOpen: (chatOpen) => set({ chatOpen }),
  draft: null,
  ask: (text) => set({ draft: text, chatOpen: true, commandOpen: false }),
  takeDraft: () => {
    const d = get().draft;
    if (d !== null) set({ draft: null });
    return d;
  },
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  helpOpen: false,
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  eventId: null,
  openEvent: (eventId) => set({ eventId }),
  form: null,
  openForm: (form) => set({ form }),
  runs: {},
  setRun: (key, run) => set((s) => ({ runs: { ...s.runs, [key]: run } })),
  happyUntil: 0,
  cheer: () => {
    set({ happyUntil: Date.now() + 2600 });
    setTimeout(() => set({ happyUntil: 0 }), 2600);
  },
  typing: false,
  setTyping: (typing) => set({ typing }),
}));
