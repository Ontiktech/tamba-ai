/**
 * Answers the API inside the browser. Each handler is one endpoint from
 * docs/BACKEND.md, so this file doubles as a reference implementation.
 */
import { http, HttpResponse } from "msw";
import {
  AccountPatch, BookingLinkInput, ContactInput, DecisionInput, EventInput, EventPatch, MessageInput, TrackPatch,
  type Connection, type Message, type StreamEvent, type Todo,
} from "@/contracts";
import { API_BASE } from "@/lib/api/client";
import { dayStart, shiftDay, todayKey, zoned } from "@/lib/time";
import { freeSlots } from "@/lib/time/free-slots";
import { runAgent } from "./agent";
import { PROVIDERS, SUBSCRIPTIONS } from "./catalogue";
import { db, nowIso, uid, type TableName } from "./db";
import { seed } from "./seed";
import {
  busySpans, conflictsFor, createEvent, decideApproval, eventsBetween, findEvent, patchEvent, Problem, publicEntry, removeEvent, savePage, usage,
} from "./services";
import { strip } from "./recurrence";

type Ctx = { params: Record<string, string>; query: URLSearchParams; body: unknown; request: Request };
const replies = new Map<string, unknown>();

function on(method: "get" | "post" | "patch" | "put" | "delete", path: string, fn: (c: Ctx) => unknown, status = 200) {
  return http[method](`${API_BASE}${path}`, async ({ request, params }) => {
    const url = new URL(request.url);
    const key = request.headers.get("Idempotency-Key");
    if (key && replies.has(key)) return HttpResponse.json(replies.get(key) as never, { status });
    await new Promise((r) => setTimeout(r, method === "get" ? 90 : 140));
    try {
      const body: unknown = method === "get" ? null : await request.json().catch(() => null);
      const out = (await fn({ params: params as Record<string, string>, query: url.searchParams, body, request })) ?? { ok: true };
      if (key) replies.set(key, out);
      return HttpResponse.json(out as never, { status });
    } catch (e) {
      if (e instanceof Problem) return HttpResponse.json({ code: e.code, message: e.message, action: e.action, current: e.current } as never, { status: e.status });
      if (e && typeof e === "object" && "issues" in e)
        return HttpResponse.json({ code: "invalid", message: "Some of the details are missing or not valid.", action: "Check the form and try again." }, { status: 422 });
      console.error(e);
      return HttpResponse.json({ code: "server", message: "Something went wrong.", action: "Try again in a moment." }, { status: 500 });
    }
  });
}

const need = <T,>(row: T | undefined | null, what: string): T => {
  if (!row) throw new Problem(404, "not_found", `That ${what} no longer exists.`, "Go back and refresh the list.");
  return row;
};
const live = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at);
const last = (a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at);

/** Delete with undo, for simple tables. */
const drop = (table: TableName, tool: string, what: string, name: (r: never) => string) => ({ params }: Ctx) => {
  const row = need(db.get(table, params.id), what);
  const entry = db.act({ tool, summary: `Deleted ${name(row as never)}`, actor: "user" }, (tx) => tx.remove(table, params.id));
  return { undo_id: entry.id };
};

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
function bookingSlots(slug: string): string[] {
  const link = need(db.all("booking_links").find((l) => l.slug === slug), "booking page");
  const tz = db.account.time_zone;
  const earliest = Date.now() + link.notice_minutes * 60_000;
  const out: string[] = [];
  for (let i = 0; i < 21; i++) {
    const date = shiftDay(todayKey(tz), i);
    const midnight = dayStart(date, tz).getTime();
    const at = (t: string) => midnight + Number(t.slice(0, 2)) * 3_600_000 + Number(t.slice(3)) * 60_000;
    for (const [from, to] of link.hours[DAYS[zoned(midnight + 43_200_000, tz).getDay()]] ?? []) {
      const win = { start: at(from), end: at(to) };
      out.push(...freeSlots(busySpans(win.start - 3_600_000, win.end + 3_600_000), win, link.minutes, link.buffer_minutes, 30).filter((s) => s >= earliest).map((s) => new Date(s).toISOString()));
    }
  }
  return out;
}

export const handlers = [
  /* Stream: server-sent events */
  http.get(`${API_BASE}/stream`, () => {
    const enc = new TextEncoder();
    let stop = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        const send = (e: StreamEvent) => {
          try {
            c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
          } catch {
            stop();
          }
        };
        c.enqueue(enc.encode("retry: 1500\n\n"));
        const off = db.subscribe(send);
        const ping = setInterval(() => {
          try {
            c.enqueue(enc.encode(": ping\n\n"));
          } catch {
            stop();
          }
        }, 15_000);
        stop = () => {
          off();
          clearInterval(ping);
        };
      },
      cancel: () => stop(),
    });
    return new HttpResponse(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
  }),

  /* Account */
  on("get", "/account", () => db.account),
  on("patch", "/account", ({ body }) => {
    const next = { ...db.account, ...AccountPatch.parse(body) };
    db.write("account", next);
    return next;
  }),

  /* Events */
  on("get", "/events", ({ query }) => {
    const ids = query.get("calendars")?.split(",").filter(Boolean);
    const list = eventsBetween(Date.parse(query.get("from")!), Date.parse(query.get("to")!));
    return ids?.length ? list.filter((e) => ids.includes(e.calendar_id)) : list;
  }),
  on("get", "/events/search", ({ query }) => {
    const q = (query.get("q") ?? "").trim().toLowerCase();
    if (q.length < 2) return [];
    const now = Date.now();
    const seen = new Set<string>();
    return eventsBetween(now - 90 * 86_400_000, now + 180 * 86_400_000)
      .filter((e) => [e.title, e.location, e.notes, ...e.attendees.map((a) => a.name)].some((x) => x?.toLowerCase().includes(q)))
      .filter((e) => {
        // A repeating event appears once in the past and once ahead
        const key = `${e.series_id ?? e.id}${Date.parse(e.start_at ?? `${e.start_date}T00:00Z`) < now}`;
        return !seen.has(key) && seen.add(key);
      })
      .slice(0, 40);
  }),
  on("get", "/events/:id", ({ params }) => {
    const event = need(findEvent(params.id), "event");
    return { event, conflicts: event.deleted_at ? [] : conflictsFor(event), undo_id: null };
  }),
  on("post", "/events", ({ body }) => createEvent(EventInput.parse(body)), 201),
  on("patch", "/events/:id", ({ params, body }) => patchEvent(params.id, EventPatch.parse(body))),
  on("post", "/events/:id/reply", ({ params, body }) => {
    const e = need(findEvent(params.id), "event");
    const response = (body as { response: "yes" | "maybe" | "no" }).response;
    return patchEvent(params.id, { version: e.version, attendees: e.attendees.map((a) => (a.is_self ? { ...a, response } : a)) });
  }),
  on("delete", "/events/:id", ({ params, query }) => ({ undo_id: removeEvent(params.id, (query.get("scope") as "this") ?? "this").undo_id })),
  on("post", "/events/:id/restore", ({ params }) => {
    const row = need(db.get("events", params.id), "event");
    db.write("events", { ...row, deleted_at: null });
    return { event: strip({ ...row, deleted_at: null }), conflicts: conflictsFor(row), undo_id: null };
  }),
  on("delete", "/bin/:kind/:id", ({ params }) => {
    db.erase(params.kind === "tracks" ? "tracks" : "events", params.id);
  }),
  on("get", "/bin", () => ({
    events: db.all("events").filter((e) => e.deleted_at).map(strip).sort((a, b) => b.deleted_at!.localeCompare(a.deleted_at!)),
    tracks: db.all("tracks").filter((t) => t.deleted_at),
  })),
  on("get", "/freebusy", ({ query }) =>
    busySpans(Date.parse(query.get("from")!), Date.parse(query.get("to")!)).map((s) => ({ start_at: new Date(s.start).toISOString(), end_at: new Date(s.end).toISOString() }))),

  /* Calendars and subscriptions */
  on("get", "/calendars", () => db.all("calendars")),
  on("patch", "/calendars/:id", ({ params, body }) => {
    const next = { ...need(db.get("calendars", params.id), "calendar"), ...(body as object) };
    db.write("calendars", next);
    return next;
  }),
  on("get", "/subscriptions/catalogue", () => SUBSCRIPTIONS),
  on("post", "/subscriptions", ({ body }) => {
    const b = body as { name: string; url: string; ignore_alerts: boolean };
    if (!/^(https|webcal):\/\/.+/.test(b.url)) throw new Problem(422, "bad_url", "That doesn’t look like a calendar address.", "It should start with https:// or webcal://.");
    if (db.all("calendars").some((c) => c.account_label === "Subscribed" && c.name === b.name)) throw new Problem(409, "exists", `You already follow ${b.name}.`);
    const row = { id: uid("cal"), connection_id: null, kind: "ics" as const, account_label: "Subscribed", name: b.name, color: "moss" as const, visible: true, writable: false, ignore_alerts: b.ignore_alerts, last_synced_at: nowIso(), sync_error: null };
    db.write("calendars", row);
    const today = todayKey(db.account.time_zone);
    [4, 11, 18, 25].forEach((n, i) => db.write("events", {
      id: uid("ev"), calendar_id: row.id, title: `${b.name}${i ? ` (${i + 1})` : ""}`, notes: null, location: null, meeting_url: null, color: null, icon: "star", all_day: true, start_at: null, end_at: null,
      start_date: shiftDay(today, n), end_date: shiftDay(today, n + 1), time_zone: db.account.time_zone, rrule: null, series_id: null, original_start: null, status: "confirmed", outcome: null, attendees: [], reminders: [], track_id: null, recommended: false, version: 1, deleted_at: null, exdates: [],
    }));
    return row;
  }, 201),
  on("delete", "/calendars/:id", ({ params }) => {
    const cal = need(db.get("calendars", params.id), "calendar");
    if (cal.kind !== "ics") throw new Problem(403, "not_yours", "Only subscribed calendars can be removed here.", "Disconnect the account in Connections.");
    const entry = db.act({ tool: "calendar_remove", summary: `Stopped following ${cal.name}`, actor: "user" }, (tx) => {
      for (const e of db.all("events").filter((x) => x.calendar_id === cal.id)) tx.remove("events", e.id);
      tx.remove("calendars", cal.id);
    });
    return { undo_id: entry.id };
  }),

  /* To-dos */
  on("get", "/todos", () => [...db.all("todos")].sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9") || last(a, b))),
  on("post", "/todos", ({ body }) => {
    const b = body as Partial<Todo>;
    if (!b.title?.trim()) throw new Problem(422, "empty", "Give the to-do a name.", null);
    const row: Todo = { id: uid("todo"), parent_id: b.parent_id ?? null, track_id: b.track_id ?? null, title: b.title.trim(), due_date: b.due_date ?? null, rrule: b.rrule ?? null, done_at: null, created_at: nowIso() };
    db.write("todos", row);
    return row;
  }, 201),
  on("patch", "/todos/:id", ({ params, body }) => {
    const next = { ...need(db.get("todos", params.id), "to-do"), ...(body as object) };
    db.write("todos", next);
    return next;
  }),
  on("delete", "/todos/:id", drop("todos", "todo_delete", "to-do", (r: Todo) => r.title)),

  /* Tracks and pages */
  on("get", "/tracks", () => live(db.all("tracks")).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated_at.localeCompare(a.updated_at))),
  on("get", "/tracks/:id", ({ params }) => need(live(db.all("tracks")).find((t) => t.id === params.id), "track")),
  on("post", "/tracks/:id/accept", ({ params }) => {
    const t = need(db.get("tracks", params.id), "track");
    const page_id = `pg_${t.id.slice(4)}`;
    const body = {
      type: "doc", content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Where things stand" }] },
        { type: "paragraph", content: [{ type: "text", text: `${t.brief} ${t.status_line}` }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Next steps" }] },
        { type: "taskList", content: [["Gather the details from your mail", "Tamba"], ["Decide what you want to do", "You"]].map(([text, owner]) => ({ type: "taskItem", attrs: { checked: false, owner }, content: [{ type: "paragraph", content: [{ type: "text", text }] }] })) },
      ],
    };
    const next = { ...t, state: "active" as const, page_id, next_check_at: new Date(Date.now() + 20 * 3_600_000).toISOString(), check_rule: "Every day", updated_at: nowIso(), unread: 1 };
    db.write("pages", { id: page_id, track_id: t.id, title: t.title, body, version: 1, author: "assistant", updated_at: nowIso() });
    db.write("page_versions", { id: `${page_id}_v1`, page_id, version: 1, body, author: "assistant", note: "First draft", created_at: nowIso() });
    db.write("messages", { id: uid("msg"), track_id: t.id, event_id: null, reply_to: null, author: "assistant", parts: [{ type: "text", text: `I found this in your mail and opened it because you said yes. ${t.status_line}` }], reaction: null, streaming: false, credits: 8, created_at: nowIso() });
    db.write("tracks", next);
    return next;
  }),
  on("patch", "/tracks/:id", ({ params, body }) => {
    const t = need(db.get("tracks", params.id), "track");
    const b = TrackPatch.parse(body);
    const next = { ...t, ...b };
    if (b.state && b.state !== t.state) {
      next.finished_at = b.state === "finished" ? nowIso() : null;
      next.updated_at = nowIso();
      if (b.state === "paused") next.status_line = "Paused. Nothing runs until you resume.";
      if (b.state === "finished") Object.assign(next, { status_line: "Done.", next_check_at: null });
      if (b.state === "active") Object.assign(next, { status_line: "Picked up again. I’ll report at the next check.", next_check_at: new Date(Date.now() + 12 * 3_600_000).toISOString() });
    }
    db.write("tracks", next);
    return next;
  }),
  on("delete", "/tracks/:id", ({ params }) => {
    const t = need(db.get("tracks", params.id), "track");
    const entry = db.act({ tool: "track_delete", summary: `Moved ${t.title} to the bin`, actor: "user" }, (tx) => tx.put("tracks", { ...t, deleted_at: nowIso() }));
    return { undo_id: entry.id };
  }),
  on("post", "/tracks/:id/restore", ({ params }) => {
    const next = { ...need(db.get("tracks", params.id), "track"), deleted_at: null };
    db.write("tracks", next);
    return next;
  }),
  on("get", "/tracks/:id/page", ({ params }) => need(db.all("pages").find((x) => x.track_id === params.id), "page")),
  on("get", "/tracks/:id/ledger", ({ params }) => db.all("ledger").filter((e) => e.track_id === params.id).sort((a, b) => last(b, a)).slice(0, 40).map(publicEntry)),
  on("put", "/pages/:id", ({ params, body }) => {
    const b = body as { body: Record<string, unknown>; version: number };
    const page = need(db.get("pages", params.id), "page");
    if (b.version !== page.version) throw new Problem(409, "stale", "Tamba changed this page while you were writing.", "Choose which version to keep.", page);
    return savePage(params.id, { body: b.body }, "user", "Edited by you");
  }),
  on("get", "/pages/:id/versions", ({ params }) => db.all("page_versions").filter((v) => v.page_id === params.id).sort((a, b) => b.version - a.version)),
  on("post", "/pages/:id/versions/:version/restore", ({ params }) => {
    const v = need(db.all("page_versions").find((x) => x.page_id === params.id && x.version === Number(params.version)), "version");
    return savePage(params.id, { body: v.body }, "user", `Went back to version ${v.version}`);
  }),

  /* Approvals, ledger, usage */
  on("get", "/approvals", ({ query }) => {
    const state = query.get("state");
    return db.all("approvals").filter((a) => !state || a.state === state).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  }),
  on("get", "/approvals/:id", ({ params }) => need(db.get("approvals", params.id), "request")),
  on("post", "/approvals/:id/decision", ({ params, body }) => decideApproval(params.id, DecisionInput.parse(body))),
  on("post", "/ledger/:id/undo", ({ params }) => {
    const e = db.undo(params.id);
    if (!e) throw new Problem(409, "cannot_undo", "That can’t be undone any more.", null);
    return { undone: true, summary: e.summary };
  }),
  on("get", "/usage", () => usage()),

  /* Messages */
  on("get", "/messages", ({ query }) => {
    const track = query.get("track_id");
    const event = query.get("event_id");
    return db.all("messages").filter((m) => m.track_id === track && m.event_id === event).sort(last);
  }),
  on("post", "/messages", ({ body }) => {
    const b = MessageInput.parse(body);
    const msg: Message = {
      id: uid("msg"), track_id: b.track_id ?? null, event_id: b.event_id ?? null, reply_to: b.reply_to ?? null, author: "user",
      parts: [...(b.image ? [{ type: "image" as const, ...b.image }] : []), ...(b.text.trim() ? [{ type: "text" as const, text: b.text.trim() }] : [])],
      reaction: null, streaming: false, credits: 0, created_at: nowIso(),
    };
    db.write("messages", msg, false);
    db.emit({ type: "message", message: msg });
    if (b.answers) {
      const q = db.get("messages", b.answers);
      if (q) {
        const answered = { ...q, parts: q.parts.map((x) => (x.type === "question" ? { ...x, answer: b.text } : x)) };
        db.write("messages", answered, false);
        db.emit({ type: "message", message: answered });
      }
    }
    runAgent(msg, b.answers ?? null);
    return msg;
  }, 201),
  on("patch", "/messages/:id", ({ params, body }) => {
    const next = { ...need(db.get("messages", params.id), "message"), reaction: (body as { reaction: string | null }).reaction };
    db.write("messages", next, false);
    db.emit({ type: "message", message: next });
    return next;
  }),

  /* Watchers and someday */
  on("get", "/watchers", () => db.all("watchers")),
  on("patch", "/watchers/:id", ({ params, body }) => {
    const next = { ...need(db.get("watchers", params.id), "watcher"), ...(body as object) };
    if (next.state === "on") Object.assign(next, { next_run_at: new Date(Date.now() + next.every_minutes * 60_000).toISOString(), error: null });
    if (next.state === "paused") next.next_run_at = null;
    db.write("watchers", next);
    return next;
  }),
  on("post", "/watchers/:id/check", async ({ params }) => {
    const w = need(db.get("watchers", params.id), "watcher");
    await new Promise((r) => setTimeout(r, 900));
    if (w.state === "failing") throw new Problem(502, "source_down", "The website still isn’t responding.", "Tamba will keep trying, and tell you if it stays down.");
    const next = { ...w, last_run_at: nowIso(), next_run_at: new Date(Date.now() + w.every_minutes * 60_000).toISOString() };
    db.write("watchers", next);
    db.act({ tool: "web_read", summary: `Checked: ${w.title}`, actor: "assistant", credits: 9, undoable: false }, () => {});
    return next;
  }),
  on("delete", "/watchers/:id", drop("watchers", "watcher_delete", "watcher", (r: { title: string }) => r.title)),
  on("get", "/someday", () => db.all("someday")),
  on("post", "/someday", ({ body }) => {
    const b = body as { title: string; icon?: string };
    const row = { id: uid("som"), title: b.title.trim(), note: null, icon: b.icon ?? "star", bring_back: "On a quiet weekend", created_at: nowIso() };
    db.write("someday", row);
    return row;
  }, 201),
  on("delete", "/someday/:id", drop("someday", "someday_delete", "plan", (r: { title: string }) => r.title)),

  /* Memory and contacts */
  on("get", "/memory", () => db.all("memory")),
  on("post", "/memory", ({ body }) => {
    const b = body as { subject: string; kind: "me"; fact: string };
    const row = { id: uid("mem"), kind: b.kind, subject: b.subject, fact: b.fact.trim(), source_kind: "you" as const, source_label: "You wrote this", confirmed: true, updated_at: nowIso() };
    db.write("memory", row);
    return row;
  }, 201),
  on("patch", "/memory/:id", ({ params, body }) => {
    const next = { ...need(db.get("memory", params.id), "fact"), ...(body as object), updated_at: nowIso() };
    db.write("memory", next);
    return next;
  }),
  on("delete", "/memory/:id", drop("memory", "memory_delete", "fact", (r: { fact: string }) => `“${r.fact}”`)),
  on("get", "/contacts", () => [...db.all("contacts")].sort((a, b) => a.name.localeCompare(b.name))),
  on("post", "/contacts", ({ body }) => {
    const row = { id: uid("con"), ...ContactInput.parse(body) };
    db.write("contacts", row);
    return row;
  }, 201),
  on("patch", "/contacts/:id", ({ params, body }) => {
    const next = { ...need(db.get("contacts", params.id), "contact"), ...ContactInput.partial().parse(body) };
    db.write("contacts", next);
    return next;
  }),
  on("delete", "/contacts/:id", drop("contacts", "contact_delete", "contact", (r: { name: string }) => r.name)),

  /* Connections */
  on("get", "/connections", () => db.all("connections")),
  on("get", "/connections/catalogue", () => PROVIDERS),
  on("post", "/connections", ({ body }) => {
    const b = body as { provider: string; name?: string; mcp_url?: string };
    if (b.provider === "mcp") {
      let url: URL;
      try {
        url = new URL(b.mcp_url ?? "");
      } catch {
        throw new Problem(422, "bad_url", "That isn’t a full web address.", "Use an address like https://tools.example.com/mcp.");
      }
      if (url.protocol !== "https:") throw new Problem(422, "https_only", "Only secure addresses are allowed.", "Use an address that starts with https://.");
      if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[)/.test(url.hostname)) throw new Problem(422, "private", "Private network addresses are blocked.", "Use a server that is on the public internet.");
    }
    const row: Connection = {
      id: uid("cn"), provider: b.provider, account_label: b.name || db.account.email, scopes: [], read_policy: "allow", write_policy: "ask", status: "ok", status_detail: null,
      last_used_at: null, last_used_note: null, connected_at: nowIso(), mcp_url: b.mcp_url ?? null,
    };
    db.write("connections", row);
    return row;
  }, 201),
  on("patch", "/connections/:id", ({ params, body }) => {
    const c = need(db.get("connections", params.id), "connection");
    const next = { ...c, ...(body as object) };
    db.write("connections", next);
    return next;
  }),
  on("post", "/connections/:id/repair", ({ params }) => {
    const c = need(db.get("connections", params.id), "connection");
    const next = { ...c, status: "ok" as const, status_detail: null, last_used_at: nowIso(), last_used_note: "Reconnected" };
    db.write("connections", next);
    for (const cal of db.all("calendars").filter((x) => x.connection_id === c.id)) db.write("calendars", { ...cal, sync_error: null, last_synced_at: nowIso() });
    return next;
  }),
  on("delete", "/connections/:id", drop("connections", "connection_remove", "connection", (r: Connection) => `the ${PROVIDERS.find((x) => x.key === r.provider)?.name ?? r.account_label} connection`)),

  /* Booking */
  on("get", "/booking-links", () => db.all("booking_links").map((l) => ({ ...l, upcoming: db.all("bookings").filter((b) => b.slug === l.slug && b.state === "booked").length }))),
  on("post", "/booking-links", ({ body }) => {
    const b = BookingLinkInput.parse(body);
    if (db.all("booking_links").some((l) => l.slug === b.slug)) throw new Problem(409, "slug_taken", "Another link already uses that address.", "Choose a different ending.");
    const row = { id: uid("bl"), upcoming: 0, ...b };
    db.write("booking_links", row);
    return row;
  }, 201),
  on("patch", "/booking-links/:id", ({ params, body }) => {
    const next = { ...need(db.get("booking_links", params.id), "link"), ...BookingLinkInput.partial().parse(body) };
    if (db.all("booking_links").some((l) => l.slug === next.slug && l.id !== next.id)) throw new Problem(409, "slug_taken", "Another link already uses that address.", "Choose a different ending.");
    db.write("booking_links", next);
    return next;
  }),
  on("delete", "/booking-links/:id", drop("booking_links", "booking_delete", "link", (r: { title: string }) => r.title)),
  on("get", "/book/:slug/slots", ({ params }) => {
    const l = need(db.all("booking_links").find((x) => x.slug === params.slug), "booking page");
    return { slug: l.slug, title: l.title, description: l.description, location: l.location, minutes: l.minutes, host_name: db.account.name, host_time_zone: db.account.time_zone, active: l.active, slots: l.active ? bookingSlots(l.slug) : [] };
  }),
  on("post", "/book/:slug", ({ params, body }) => {
    const l = need(db.all("booking_links").find((x) => x.slug === params.slug), "booking page");
    const b = body as { name: string; email: string; note: string | null; start_at: string; replaces?: string };
    const old = b.replaces ? db.get("bookings", b.replaces) : undefined;
    const oldEvent = old && db.get("events", old.event_id);
    if (oldEvent) db.write("events", { ...oldEvent, deleted_at: nowIso() });
    // Check again at the last moment: two people can look at the same page
    if (!bookingSlots(l.slug).includes(b.start_at)) {
      if (oldEvent) db.write("events", oldEvent);
      throw new Problem(409, "slot_taken", "Someone just took that time.", "Pick another one.");
    }
    const end_at = new Date(Date.parse(b.start_at) + l.minutes * 60_000).toISOString();
    const event_id = uid("ev");
    db.write("events", {
      id: event_id, calendar_id: l.target_calendar, title: `${l.title} with ${b.name}`, notes: b.note, location: l.location, meeting_url: /video/i.test(l.location) ? "https://meet.example/booking" : null, color: l.color, icon: "coffee", all_day: false,
      start_at: b.start_at, end_at, start_date: null, end_date: null, time_zone: db.account.time_zone, rrule: null, series_id: null, original_start: null, status: "confirmed", outcome: null,
      attendees: [{ email: b.email, name: b.name, role: "guest", response: "yes", is_self: false }], reminders: [{ channel: "push", minutes_before: 10 }], track_id: null, recommended: false, version: 1, deleted_at: null, exdates: [],
    });
    const row = { id: old?.id ?? uid("bk"), slug: l.slug, name: b.name, email: b.email, note: b.note, start_at: b.start_at, end_at, state: "booked" as const, event_id };
    db.write("bookings", row);
    db.emit({ type: "notice", title: `${b.name} ${old ? "moved their booking" : "booked a time"}`, detail: l.title, href: "/calendar" });
    return row;
  }, 201),
  on("get", "/bookings/:id", ({ params }) => need(db.get("bookings", params.id), "booking")),
  on("post", "/bookings/:id/cancel", ({ params }) => {
    const b = need(db.get("bookings", params.id), "booking");
    const e = db.get("events", b.event_id);
    if (e) db.write("events", { ...e, deleted_at: nowIso() });
    const next = { ...b, state: "cancelled" as const };
    db.write("bookings", next);
    return next;
  }),

  /* Demo only: not part of the real API */
  on("post", "/demo/reset", () => {
    db.reset(seed);
  }),
];
