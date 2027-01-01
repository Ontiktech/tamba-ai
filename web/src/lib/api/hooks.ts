"use client";

/**
 * Data hooks. Screens use these and nothing else: no screen calls fetch, and
 * no screen knows whether a real server or the demo is answering.
 */
import { useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { z } from "zod";
import {
  Account, Approval, Bin, Booking, BookingLink, Calendar, CalendarEvent, Connection, Contact, EventResult, LedgerEntry, Memory, Message, Page, PageVersion,
  Provider, PublicBookingPage, SomedayItem, Subscription, Todo, Track, UndoResult, Usage, Watcher,
  type AccountPatch, type BookingLinkInput, type ContactInput, type DecisionInput, type EventInput, type EventPatch, type MessageInput, type RepeatScope, type TrackPatch,
} from "@/contracts";
import { api, ApiError } from "./client";
import { browserZone } from "@/lib/time";
import { pushUndo, setUndoRunner, showError } from "@/lib/undo";

export const keys = {
  account: ["account"], events: ["events"], calendars: ["calendars"], todos: ["todos"], tracks: ["tracks"], pages: ["pages"], approvals: ["approvals"],
  messages: ["messages"], watchers: ["watchers"], someday: ["someday"], memory: ["memory"], contacts: ["contacts"], connections: ["connections"],
  booking: ["booking"], usage: ["usage"], bin: ["bin"], ledger: ["ledger"],
} as const;
export const messagesKey = (track_id: string | null, event_id: string | null = null) => [...keys.messages, track_id ?? "main", event_id ?? "-"];

const Undoable = z.object({ undo_id: z.string().nullable() });
const Anything = z.unknown();

/* ---------- Reading ---------- */

export const useAccount = () => useQuery({ queryKey: keys.account, queryFn: ({ signal }) => api.get("/account", { schema: Account, signal }) });

/** Zone and clock style for every time on screen. */
export function usePrefs() {
  const { data } = useAccount();
  return { time_zone: data?.time_zone ?? browserZone(), hour_24: data?.hour_24 ?? true, week_start: (data?.week_start ?? 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6 };
}

export const useEvents = (from: Date | null, to: Date | null) =>
  useQuery({
    queryKey: [...keys.events, "range", from?.toISOString(), to?.toISOString()],
    enabled: !!from && !!to,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get("/events", { schema: z.array(CalendarEvent), signal, query: { from: from!.toISOString(), to: to!.toISOString() } }),
  });
export const useEvent = (id: string | null) =>
  useQuery({
    queryKey: [...keys.events, "one", id],
    enabled: !!id,
    retry: false,
    queryFn: ({ signal }) => api.get(`/events/${encodeURIComponent(id!)}`, { schema: EventResult, signal }),
  });
export const useEventSearch = (q: string) =>
  useQuery({
    queryKey: [...keys.events, "search", q],
    enabled: q.trim().length > 1,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get("/events/search", { schema: z.array(CalendarEvent), signal, query: { q } }),
  });
export const useBin = () => useQuery({ queryKey: keys.bin, queryFn: ({ signal }) => api.get("/bin", { schema: Bin, signal }) });
export const useCalendars = () => useQuery({ queryKey: keys.calendars, queryFn: ({ signal }) => api.get("/calendars", { schema: z.array(Calendar), signal }) });
export const useSubscriptions = (on = true) =>
  useQuery({ queryKey: ["subscriptions"], enabled: on, queryFn: ({ signal }) => api.get("/subscriptions/catalogue", { schema: z.array(Subscription), signal }) });
export const useTodos = () => useQuery({ queryKey: keys.todos, queryFn: ({ signal }) => api.get("/todos", { schema: z.array(Todo), signal }) });
export const useTracks = () => useQuery({ queryKey: keys.tracks, queryFn: ({ signal }) => api.get("/tracks", { schema: z.array(Track), signal }) });
export const useTrack = (id: string) => useQuery({ queryKey: [...keys.tracks, id], retry: false, queryFn: ({ signal }) => api.get(`/tracks/${id}`, { schema: Track, signal }) });
export const usePage = (trackId: string, on = true) =>
  useQuery({ queryKey: [...keys.pages, trackId], enabled: on, queryFn: ({ signal }) => api.get(`/tracks/${trackId}/page`, { schema: Page, signal }) });
export const usePageVersions = (pageId: string | null) =>
  useQuery({ queryKey: [...keys.pages, "versions", pageId], enabled: !!pageId, queryFn: ({ signal }) => api.get(`/pages/${pageId}/versions`, { schema: z.array(PageVersion), signal }) });
export const useTrackLedger = (id: string) =>
  useQuery({ queryKey: [...keys.ledger, id], queryFn: ({ signal }) => api.get(`/tracks/${id}/ledger`, { schema: z.array(LedgerEntry), signal }) });
export const useApprovals = () => useQuery({ queryKey: keys.approvals, queryFn: ({ signal }) => api.get("/approvals", { schema: z.array(Approval), signal }) });
export const useMessages = (track_id: string | null, event_id: string | null = null) =>
  useQuery({ queryKey: messagesKey(track_id, event_id), queryFn: ({ signal }) => api.get("/messages", { schema: z.array(Message), signal, query: { track_id, event_id } }) });
export const useWatchers = () => useQuery({ queryKey: keys.watchers, queryFn: ({ signal }) => api.get("/watchers", { schema: z.array(Watcher), signal }) });
export const useSomeday = () => useQuery({ queryKey: keys.someday, queryFn: ({ signal }) => api.get("/someday", { schema: z.array(SomedayItem), signal }) });
export const useMemory = () => useQuery({ queryKey: keys.memory, queryFn: ({ signal }) => api.get("/memory", { schema: z.array(Memory), signal }) });
export const useContacts = () => useQuery({ queryKey: keys.contacts, queryFn: ({ signal }) => api.get("/contacts", { schema: z.array(Contact), signal }) });
export const useConnections = () => useQuery({ queryKey: keys.connections, queryFn: ({ signal }) => api.get("/connections", { schema: z.array(Connection), signal }) });
export const useCatalogue = () => useQuery({ queryKey: ["catalogue"], staleTime: Infinity, queryFn: ({ signal }) => api.get("/connections/catalogue", { schema: z.array(Provider), signal }) });
export const useUsage = () => useQuery({ queryKey: keys.usage, queryFn: ({ signal }) => api.get("/usage", { schema: Usage, signal }) });
export const useBookingLinks = () => useQuery({ queryKey: keys.booking, queryFn: ({ signal }) => api.get("/booking-links", { schema: z.array(BookingLink), signal }) });
export const usePublicBooking = (slug: string) =>
  useQuery({ queryKey: [...keys.booking, "page", slug], retry: false, queryFn: ({ signal }) => api.get(`/book/${encodeURIComponent(slug)}/slots`, { schema: PublicBookingPage, signal }) });
export const useBooking = (id: string | null) =>
  useQuery({ queryKey: [...keys.booking, "one", id], enabled: !!id, retry: false, queryFn: ({ signal }) => api.get(`/bookings/${id}`, { schema: Booking, signal }) });

/* ---------- Writing ---------- */

/** A mutation that refreshes what it touched and reports failures plainly. */
function useWrite<V, R>(fn: (v: V) => Promise<R>, touches: readonly QueryKey[], o: { onSuccess?: (r: R, v: V) => void; quiet?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation<R, Error, V>({
    mutationFn: fn,
    onSuccess: (r, v) => o.onSuccess?.(r, v),
    onError: (e) => !o.quiet && showError(e),
    onSettled: () => Promise.all(touches.map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

const CAL = [keys.events, keys.bin, keys.usage] as const;

export function useUndo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/ledger/${id}/undo`, { schema: UndoResult }),
    onError: showError,
    onSettled: () => qc.invalidateQueries(),
  });
}

/** Connects the undo messages and Ctrl+Z to the server. Used once per page frame. */
export function useUndoRunner() {
  const { mutateAsync } = useUndo();
  useEffect(() => setUndoRunner(mutateAsync), [mutateAsync]);
}

export const useCreateEvent = () =>
  useWrite((input: EventInput) => api.post("/events", { schema: EventResult, body: input }), CAL, { onSuccess: (r) => pushUndo(r.undo_id, `Added ${r.event.title}`) });

/** Changes show at once, and roll back if the server refuses. */
export function usePatchEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: EventPatch; optimistic?: Partial<CalendarEvent>; say?: string }) =>
      api.patch(`/events/${encodeURIComponent(id)}`, { schema: EventResult, body: patch }),
    onMutate: async ({ id, optimistic }) => {
      if (!optimistic) return {};
      await qc.cancelQueries({ queryKey: [...keys.events, "range"] });
      const before = qc.getQueriesData<CalendarEvent[]>({ queryKey: [...keys.events, "range"] });
      qc.setQueriesData<CalendarEvent[]>({ queryKey: [...keys.events, "range"] }, (list) => list?.map((e) => (e.id === id ? { ...e, ...optimistic } : e)));
      return { before };
    },
    onSuccess: (r, { say }) => pushUndo(r.undo_id, say ?? `Saved ${r.event.title}`),
    onError: (e, _v, ctx) => {
      ctx?.before?.forEach(([k, data]) => qc.setQueryData(k, data));
      showError(e);
    },
    onSettled: () => Promise.all(CAL.map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
export const useDeleteEvent = () =>
  useWrite((v: { id: string; title: string; scope?: RepeatScope }) => api.delete(`/events/${encodeURIComponent(v.id)}`, { schema: Undoable, query: { scope: v.scope ?? "this" } }), CAL, {
    onSuccess: (r, v) => pushUndo(r.undo_id, `Moved ${v.title} to the bin`),
  });
export const useReplyToEvent = () =>
  useWrite((v: { id: string; response: "yes" | "maybe" | "no" }) => api.post(`/events/${encodeURIComponent(v.id)}/reply`, { schema: EventResult, body: { response: v.response } }), CAL);
export const useRestore = () =>
  useWrite((v: { kind: "events" | "tracks"; id: string }) => api.post(`/${v.kind}/${v.id}/restore`, { schema: Anything }), [keys.events, keys.tracks, keys.bin]);
export const useErase = () =>
  useWrite((v: { kind: "events" | "tracks"; id: string }) => api.delete(`/bin/${v.kind}/${v.id}`, { schema: Anything }), [keys.bin]);

export const usePatchCalendar = () =>
  useWrite((v: { id: string } & Partial<Pick<Calendar, "visible" | "color" | "name" | "ignore_alerts">>) => api.patch(`/calendars/${v.id}`, { schema: Calendar, body: { ...v, id: undefined } }), [keys.calendars, keys.events]);
export const useSubscribe = () =>
  useWrite((v: { name: string; url: string; ignore_alerts: boolean }) => api.post("/subscriptions", { schema: Calendar, body: v }), [keys.calendars, keys.events], { quiet: true });
export const useRemoveCalendar = () =>
  useWrite((v: { id: string; name: string }) => api.delete(`/calendars/${v.id}`, { schema: Undoable }), [keys.calendars, keys.events], { onSuccess: (r, v) => pushUndo(r.undo_id, `Stopped following ${v.name}`) });

export const useCreateTodo = () => useWrite((v: { title: string; due_date?: string | null; track_id?: string | null }) => api.post("/todos", { schema: Todo, body: v }), [keys.todos]);
export const usePatchTodo = () => useWrite((v: { id: string } & Partial<Todo>) => api.patch(`/todos/${v.id}`, { schema: Todo, body: { ...v, id: undefined } }), [keys.todos]);
export const useDeleteTodo = () =>
  useWrite((v: { id: string; title: string }) => api.delete(`/todos/${v.id}`, { schema: Undoable }), [keys.todos], { onSuccess: (r, v) => pushUndo(r.undo_id, `Deleted ${v.title}`) });

export const usePatchTrack = () => useWrite((v: { id: string; patch: TrackPatch }) => api.patch(`/tracks/${v.id}`, { schema: Track, body: v.patch }), [keys.tracks]);
export const useAcceptTrack = () => useWrite((id: string) => api.post(`/tracks/${id}/accept`, { schema: Track }), [keys.tracks, keys.pages]);
export const useDeleteTrack = () =>
  useWrite((v: { id: string; title: string }) => api.delete(`/tracks/${v.id}`, { schema: Undoable }), [keys.tracks, keys.bin], { onSuccess: (r, v) => pushUndo(r.undo_id, `Moved ${v.title} to the bin`) });
export const useSavePage = (trackId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: Record<string, unknown>; version: number }) => api.put(`/pages/${v.id}`, { schema: Page, body: v }),
    onSuccess: (page) => {
      qc.setQueryData([...keys.pages, trackId], page);
      void qc.invalidateQueries({ queryKey: [...keys.pages, "versions"] });
    },
    // A version clash is settled on the page itself
    onError: (e) => !(e instanceof ApiError && e.status === 409) && showError(e),
  });
};
export const useRestoreVersion = () => useWrite((v: { page_id: string; version: number }) => api.post(`/pages/${v.page_id}/versions/${v.version}/restore`, { schema: Page }), [keys.pages]);

export const useDecide = () =>
  useWrite((v: { id: string } & DecisionInput) => api.post(`/approvals/${v.id}/decision`, { schema: Approval, body: { ...v, id: undefined } }), [keys.approvals, keys.tracks]);

export const useSendMessage = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: MessageInput) => api.post("/messages", { schema: Message, body: v }),
    onSuccess: (m) => upsertMessage(qc, m),
    onError: showError,
  });
};
export const useReact = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; reaction: string | null }) => api.patch(`/messages/${v.id}`, { schema: Message, body: { reaction: v.reaction } }),
    onSuccess: (m) => upsertMessage(qc, m),
    onError: showError,
  });
};
export function upsertMessage(qc: ReturnType<typeof useQueryClient>, m: Message) {
  qc.setQueryData<Message[]>(messagesKey(m.track_id, m.event_id), (list) => {
    if (!list) return list;
    const i = list.findIndex((x) => x.id === m.id);
    return i < 0 ? [...list, m] : list.with(i, m);
  });
}

export const usePatchWatcher = () => useWrite((v: { id: string } & Partial<Watcher>) => api.patch(`/watchers/${v.id}`, { schema: Watcher, body: { ...v, id: undefined } }), [keys.watchers]);
export const useCheckWatcher = () => useWrite((id: string) => api.post(`/watchers/${id}/check`, { schema: Watcher }), [keys.watchers, keys.usage]);
export const useDeleteWatcher = () =>
  useWrite((v: { id: string; title: string }) => api.delete(`/watchers/${v.id}`, { schema: Undoable }), [keys.watchers], { onSuccess: (r, v) => pushUndo(r.undo_id, `Stopped watching ${v.title}`) });
export const useAddSomeday = () => useWrite((v: { title: string; icon?: string }) => api.post("/someday", { schema: SomedayItem, body: v }), [keys.someday]);
export const useDeleteSomeday = () =>
  useWrite((v: { id: string; title: string }) => api.delete(`/someday/${v.id}`, { schema: Undoable }), [keys.someday], { onSuccess: (r, v) => pushUndo(r.undo_id, `Removed ${v.title}`) });

export const useAddMemory = () => useWrite((v: Pick<Memory, "kind" | "subject" | "fact">) => api.post("/memory", { schema: Memory, body: v }), [keys.memory]);
export const usePatchMemory = () => useWrite((v: { id: string } & Partial<Memory>) => api.patch(`/memory/${v.id}`, { schema: Memory, body: { ...v, id: undefined } }), [keys.memory]);
export const useDeleteMemory = () => useWrite((id: string) => api.delete(`/memory/${id}`, { schema: Undoable }), [keys.memory], { onSuccess: (r) => pushUndo(r.undo_id, "Forgot that fact") });
export const useSaveContact = () =>
  useWrite((v: { id: string | null; data: ContactInput }) => (v.id ? api.patch(`/contacts/${v.id}`, { schema: Contact, body: v.data }) : api.post("/contacts", { schema: Contact, body: v.data })), [keys.contacts]);
export const useDeleteContact = () =>
  useWrite((v: { id: string; name: string }) => api.delete(`/contacts/${v.id}`, { schema: Undoable }), [keys.contacts], { onSuccess: (r, v) => pushUndo(r.undo_id, `Deleted ${v.name}`) });

export const useConnect = () => useWrite((v: { provider: string; name?: string; mcp_url?: string }) => api.post("/connections", { schema: Connection, body: v }), [keys.connections], { quiet: true });
export const usePatchConnection = () => useWrite((v: { id: string } & Partial<Pick<Connection, "read_policy" | "write_policy">>) => api.patch(`/connections/${v.id}`, { schema: Connection, body: { ...v, id: undefined } }), [keys.connections]);
export const useRepairConnection = () => useWrite((id: string) => api.post(`/connections/${id}/repair`, { schema: Connection }), [keys.connections, keys.calendars]);
export const useDisconnect = () =>
  useWrite((v: { id: string; name: string }) => api.delete(`/connections/${v.id}`, { schema: Undoable }), [keys.connections], { onSuccess: (r, v) => pushUndo(r.undo_id, `Disconnected ${v.name}`) });

/** Settings change at once, and go back if the server says no. */
export function usePatchAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: AccountPatch) => api.patch("/account", { schema: Account, body: v }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: keys.account });
      const before = qc.getQueryData<Account>(keys.account);
      if (before) qc.setQueryData<Account>(keys.account, { ...before, ...v });
      return { before };
    },
    onError: (e, _v, c) => {
      if (c?.before) qc.setQueryData(keys.account, c.before);
      showError(e);
    },
    onSettled: (_d, _e, v) => Promise.all([keys.account, ...(v.plan ? [keys.usage] : []), ...(v.time_zone ? [keys.events] : [])].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

export const useSaveBookingLink = () =>
  useWrite((v: { id: string | null; data: Partial<BookingLinkInput> }) => (v.id ? api.patch(`/booking-links/${v.id}`, { schema: BookingLink, body: v.data }) : api.post("/booking-links", { schema: BookingLink, body: v.data })), [keys.booking], { quiet: true });
export const useDeleteBookingLink = () =>
  useWrite((v: { id: string; title: string }) => api.delete(`/booking-links/${v.id}`, { schema: Undoable }), [keys.booking], { onSuccess: (r, v) => pushUndo(r.undo_id, `Deleted ${v.title}`) });
export const useBook = (slug: string) =>
  useWrite((v: { name: string; email: string; note: string | null; start_at: string; replaces?: string }) => api.post(`/book/${encodeURIComponent(slug)}`, { schema: Booking, body: v }), [keys.booking, keys.events], { quiet: true });
export const useCancelBooking = () => useWrite((id: string) => api.post(`/bookings/${id}/cancel`, { schema: Booking }), [keys.booking, keys.events]);

export const useResetDemo = () => useWrite(() => api.post("/demo/reset", { schema: Anything }), []);

export const errorText = (e: unknown) => (e instanceof ApiError ? [e.message, e.action].filter(Boolean).join(" ") : "Something went wrong. Try again.");
