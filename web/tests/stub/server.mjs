/**
 * The smallest backend the app can run against: no demo data, no mocks.
 * It proves the switch-over, and shows the shape of a first real server.
 * Run with: node tests/stub/server.mjs  (port 4010, or set PORT)
 */
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const now = () => new Date().toISOString();
const account = {
  id: "acc_1", email: "sam@stub.example", name: "Sam Stub", call_me: "Sam", phone: null, phone_verified: false, time_zone: "Europe/London", week_start: 1, hour_24: true, units: "metric",
  plan: "free", assistant_name: "Tamba", personality: "warm", animate_assistant: true, working_hours: { start: "09:00", end: "18:00" }, default_calendar_id: "cal_1",
  notifications: { browser: false, morning_summary: true, evening_summary: false }, personalisation: true, onboarded_at: now(),
};
const calendars = [{ id: "cal_1", connection_id: null, kind: "builtin", account_label: "Tamba", name: "Personal", color: "berry", visible: true, writable: true, ignore_alerts: false, last_synced_at: null, sync_error: null }];
const events = [], messages = [], streams = new Set();
const announce = (e) => streams.forEach((s) => s.write(`data: ${JSON.stringify(e)}\n\n`));
const utc = (local) => new Date(`${local}:00Z`).toISOString(); // A real server uses the event's time zone here

const routes = {
  "GET /account": () => account,
  "PATCH /account": (b) => Object.assign(account, b),
  "GET /calendars": () => calendars,
  "GET /events": (_b, q) => events.filter((e) => e.start_at < q.get("to") && e.end_at > q.get("from")),
  "GET /events/search": (_b, q) => events.filter((e) => e.title.toLowerCase().includes(q.get("q").toLowerCase())),
  "POST /events": (b) => {
    const event = {
      id: randomUUID(), calendar_id: b.calendar_id, title: b.title, notes: b.notes ?? null, location: b.location ?? null, meeting_url: null, color: null, icon: null, all_day: false, start_at: utc(b.start), end_at: utc(b.end),
      start_date: null, end_date: null, time_zone: b.time_zone, rrule: null, series_id: null, original_start: null, status: "confirmed", outcome: null, attendees: [], reminders: b.reminders ?? [], track_id: null,
      recommended: false, version: 1, deleted_at: null,
    };
    events.push(event);
    announce({ type: "changed", resources: ["events"] });
    return { event, conflicts: [], undo_id: null };
  },
  "POST /messages": (b) => {
    const base = { track_id: b.track_id ?? null, event_id: b.event_id ?? null, reply_to: null, reaction: null, streaming: false, credits: 0 };
    const mine = { ...base, id: randomUUID(), author: "user", parts: [{ type: "text", text: b.text }], created_at: now() };
    messages.push(mine);
    setTimeout(() => {
      const reply = { ...base, id: randomUUID(), author: "assistant", parts: [{ type: "text", text: `The stub server heard: ${b.text}` }], created_at: now() };
      messages.push(reply);
      announce({ type: "message", message: reply });
    }, 200);
    return mine;
  },
  "GET /messages": () => messages,
  "GET /usage": () => ({ plan: "free", period: "day", allowance: 700, used: 0, resets_at: new Date(Date.now() + 36e5).toISOString(), daily: Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10), credits: 0 })), entries: [] }),
  "GET /bin": () => ({ events: [], tracks: [] }),
};
for (const list of ["todos", "tracks", "approvals", "watchers", "someday", "memory", "contacts", "connections", "connections/catalogue", "subscriptions/catalogue", "booking-links"]) routes[`GET /${list}`] = () => [];

createServer(async (req, res) => {
  const url = new URL(req.url, "http://stub");
  const headers = { "Access-Control-Allow-Origin": req.headers.origin ?? "*", "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key, Accept", "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE" };
  if (req.method === "OPTIONS") return res.writeHead(204, headers).end();
  if (url.pathname === "/stream") {
    res.writeHead(200, { ...headers, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" }).write(": hello\n\n");
    streams.add(res);
    return req.on("close", () => streams.delete(res));
  }
  let raw = "";
  for await (const part of req) raw += part;
  const run = routes[`${req.method} ${url.pathname}`];
  const body = run ? run(raw ? JSON.parse(raw) : null, url.searchParams) : { code: "not_found", message: "The stub server doesn’t have that yet.", action: null };
  res.writeHead(run ? (req.method === "POST" ? 201 : 200) : 404, { ...headers, "Content-Type": "application/json" }).end(JSON.stringify(body));
}).listen(Number(process.env.PORT ?? 4010), () => console.log("Stub backend ready"));
