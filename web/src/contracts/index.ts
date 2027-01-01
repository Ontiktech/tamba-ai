/**
 * The agreement between this frontend and any backend.
 * Field names follow the data model in the product specification (section 14).
 * Every response is checked against these schemas in development, so a backend
 * that drifts from the contract fails loudly and early.
 */
import { z } from "zod";

const id = z.string().min(1);
/** UTC instant, for example 2027-01-13T06:00:00Z */
const instant = z.string();
/** Calendar date without a time, for example 2027-01-13 */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/* ---------- Account ---------- */

export const Personality = z.enum(["warm", "brief", "cheerful", "calm", "coach", "dry"]);
export type Personality = z.infer<typeof Personality>;

export const Account = z.object({
  id,
  email: z.string(),
  name: z.string(),
  call_me: z.string(),
  phone: z.string().nullable(),
  phone_verified: z.boolean(),
  time_zone: z.string(),
  week_start: z.number().int().min(0).max(6),
  hour_24: z.boolean(),
  units: z.enum(["metric", "imperial"]),
  plan: z.enum(["free", "plus", "pro"]),
  assistant_name: z.string(),
  personality: Personality,
  animate_assistant: z.boolean(),
  working_hours: z.object({ start: z.string(), end: z.string() }),
  default_calendar_id: id,
  notifications: z.object({
    browser: z.boolean(),
    morning_summary: z.boolean(),
    evening_summary: z.boolean(),
  }),
  personalisation: z.boolean(),
  onboarded_at: instant.nullable(),
});
export type Account = z.infer<typeof Account>;
export const AccountPatch = Account.omit({ id: true }).partial();
export type AccountPatch = z.infer<typeof AccountPatch>;

/* ---------- Connections ---------- */

export const ReadPolicy = z.enum(["allow", "never"]);
export const WritePolicy = z.enum(["allow", "ask", "never"]);
export type WritePolicy = z.infer<typeof WritePolicy>;

export const Connection = z.object({
  id,
  provider: z.string(),
  account_label: z.string(),
  scopes: z.array(z.string()),
  read_policy: ReadPolicy,
  write_policy: WritePolicy,
  status: z.enum(["ok", "needs_scope", "expired"]),
  status_detail: z.string().nullable(),
  last_used_at: instant.nullable(),
  last_used_note: z.string().nullable(),
  connected_at: instant,
  mcp_url: z.string().nullable(),
});
export type Connection = z.infer<typeof Connection>;

export const Provider = z.object({
  key: z.string(),
  name: z.string(),
  category: z.string(),
  summary: z.string(),
  reads: z.string(),
  writes: z.string().nullable(),
  popular: z.boolean(),
});
export type Provider = z.infer<typeof Provider>;

/* ---------- Calendar ---------- */

export const EventColor = z.enum([
  "berry", "sage", "sunflower", "sky", "plum", "mint", "rose", "slate", "lilac", "moss",
]);
export type EventColor = z.infer<typeof EventColor>;

export const Calendar = z.object({
  id,
  connection_id: id.nullable(),
  kind: z.enum(["builtin", "google", "outlook", "icloud", "caldav", "ics"]),
  account_label: z.string(),
  name: z.string(),
  color: EventColor,
  visible: z.boolean(),
  writable: z.boolean(),
  ignore_alerts: z.boolean(),
  last_synced_at: instant.nullable(),
  sync_error: z.string().nullable(),
});
export type Calendar = z.infer<typeof Calendar>;

export const Subscription = z.object({
  key: z.string(),
  name: z.string(),
  category: z.string(),
  summary: z.string(),
  url: z.string(),
});
export type Subscription = z.infer<typeof Subscription>;

export const Attendee = z.object({
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(["organiser", "guest", "optional"]),
  response: z.enum(["none", "yes", "maybe", "no"]),
  is_self: z.boolean().default(false),
});
export type Attendee = z.infer<typeof Attendee>;

export const Reminder = z.object({
  id: id.optional(),
  channel: z.enum(["push", "email", "phone"]),
  minutes_before: z.number().int().min(0),
});
export type Reminder = z.infer<typeof Reminder>;

export const Outcome = z.enum(["great", "good", "fine", "rough", "missed"]);
export type Outcome = z.infer<typeof Outcome>;

/**
 * Timed events use start_at and end_at (UTC) plus the original time_zone.
 * All-day events use start_date and end_date (end is exclusive).
 * Repeats arrive already expanded: each occurrence has its own id, the id of
 * its series, and the start it had before any change.
 */
export const CalendarEvent = z.object({
  id,
  calendar_id: id,
  title: z.string(),
  notes: z.string().nullable(),
  location: z.string().nullable(),
  meeting_url: z.string().nullable(),
  color: EventColor.nullable(),
  icon: z.string().nullable(),
  all_day: z.boolean(),
  start_at: instant.nullable(),
  end_at: instant.nullable(),
  start_date: day.nullable(),
  end_date: day.nullable(),
  time_zone: z.string(),
  rrule: z.string().nullable(),
  series_id: id.nullable(),
  original_start: instant.nullable(),
  status: z.enum(["confirmed", "tentative", "cancelled"]),
  outcome: Outcome.nullable(),
  attendees: z.array(Attendee),
  reminders: z.array(Reminder),
  track_id: id.nullable(),
  recommended: z.boolean(),
  version: z.number().int(),
  deleted_at: instant.nullable(),
});
export type CalendarEvent = z.infer<typeof CalendarEvent>;

/** Local times, as typed by the person. The server turns them into UTC. */
export const EventInput = z.object({
  calendar_id: id,
  title: z.string(),
  all_day: z.boolean().default(false),
  /** 2027-01-13T12:00 for timed events, 2027-01-13 for all-day events */
  start: z.string(),
  end: z.string(),
  time_zone: z.string(),
  notes: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  meeting_url: z.string().nullable().optional(),
  color: EventColor.nullable().optional(),
  icon: z.string().nullable().optional(),
  rrule: z.string().nullable().optional(),
  attendees: z.array(Attendee).optional(),
  reminders: z.array(Reminder).optional(),
});
export type EventInput = z.infer<typeof EventInput>;

export const RepeatScope = z.enum(["this", "following", "all"]);
export type RepeatScope = z.infer<typeof RepeatScope>;

export const EventPatch = EventInput.partial().extend({
  version: z.number().int(),
  scope: RepeatScope.default("this"),
  outcome: Outcome.nullable().optional(),
  status: z.enum(["confirmed", "tentative", "cancelled"]).optional(),
});
export type EventPatch = z.input<typeof EventPatch>;

export const EventResult = z.object({
  event: CalendarEvent,
  conflicts: z.array(CalendarEvent),
  undo_id: id.nullable(),
});
export type EventResult = z.infer<typeof EventResult>;

export const BusyBlock = z.object({ start_at: instant, end_at: instant });
export type BusyBlock = z.infer<typeof BusyBlock>;

/* ---------- To-dos ---------- */

export const Todo = z.object({
  id,
  parent_id: id.nullable(),
  track_id: id.nullable(),
  title: z.string(),
  due_date: day.nullable(),
  rrule: z.string().nullable(),
  done_at: instant.nullable(),
  created_at: instant,
});
export type Todo = z.infer<typeof Todo>;

/* ---------- Tracks and pages ---------- */

export const TrackState = z.enum([
  "suggested", "active", "waiting_you", "waiting_others", "paused", "finished",
]);
export type TrackState = z.infer<typeof TrackState>;

export const Evidence = z.object({
  source: z.string(),
  title: z.string(),
  from: z.string().nullable(),
  at: instant,
});
export type Evidence = z.infer<typeof Evidence>;

export const Track = z.object({
  id,
  title: z.string(),
  brief: z.string(),
  section: z.string().nullable(),
  icon: z.string(),
  color: EventColor,
  state: TrackState,
  /** One plain sentence: what is happening now. */
  status_line: z.string(),
  pinned: z.boolean(),
  built_in: z.boolean(),
  next_check_at: instant.nullable(),
  check_rule: z.string().nullable(),
  rules: z.array(z.string()),
  evidence: z.array(Evidence),
  unread: z.number().int(),
  credits_this_week: z.number().int(),
  weekly_cap: z.number().int(),
  page_id: id.nullable(),
  created_at: instant,
  updated_at: instant,
  finished_at: instant.nullable(),
  deleted_at: instant.nullable(),
});
export type Track = z.infer<typeof Track>;

export const TrackPatch = Track.pick({
  title: true, section: true, state: true, pinned: true, icon: true, color: true,
  weekly_cap: true, rules: true, unread: true,
}).partial();
export type TrackPatch = z.infer<typeof TrackPatch>;

/** Page body is a ProseMirror document, stored as JSON blocks. */
export const PageBody = z.record(z.string(), z.any());
export type PageBody = z.infer<typeof PageBody>;

export const Page = z.object({
  id,
  track_id: id,
  title: z.string(),
  body: PageBody,
  version: z.number().int(),
  author: z.enum(["user", "assistant"]),
  updated_at: instant,
});
export type Page = z.infer<typeof Page>;

export const PageVersion = z.object({
  page_id: id,
  version: z.number().int(),
  body: PageBody,
  author: z.enum(["user", "assistant"]),
  note: z.string(),
  created_at: instant,
});
export type PageVersion = z.infer<typeof PageVersion>;

/* ---------- Approvals ---------- */

export const Risk = z.enum(["read", "own", "external", "outreach", "money"]);
export type Risk = z.infer<typeof Risk>;

export const ApprovalArgs = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("email"),
    from: z.string(), to: z.string(), to_name: z.string(),
    subject: z.string(), body: z.string(),
  }),
  z.object({
    kind: z.literal("task"),
    app: z.string(), list: z.string(), title: z.string(),
    due_date: day.nullable(), notes: z.string().nullable(),
  }),
  z.object({
    kind: z.literal("event_move"),
    event_id: id, title: z.string(),
    from_start: instant, from_end: instant,
    to_start: instant, to_end: instant,
    guests: z.array(z.string()), message: z.string(),
  }),
  z.object({
    kind: z.literal("post"),
    app: z.string(), channel: z.string(), body: z.string(),
  }),
]);
export type ApprovalArgs = z.infer<typeof ApprovalArgs>;

export const ApprovalState = z.enum([
  "waiting", "approved", "running", "done", "failed", "declined", "expired",
]);
export type ApprovalState = z.infer<typeof ApprovalState>;

export const Approval = z.object({
  id,
  run_id: id.nullable(),
  track_id: id.nullable(),
  tool: z.string(),
  risk: Risk,
  provider: z.string(),
  account_label: z.string(),
  title: z.string(),
  args: ApprovalArgs,
  /** Hash of args. The server refuses to run if this no longer matches. */
  args_hash: z.string(),
  reason: z.string(),
  /** What the assistant read before proposing this. */
  read: z.array(z.string()),
  /** What changes outside Tamba, in a few words. */
  consequence: z.string(),
  widen: z
    .object({ label: z.string(), recipients: z.array(z.string()), max: z.number().int(), until: instant })
    .nullable(),
  state: ApprovalState,
  created_at: instant,
  expires_at: instant,
  decided_at: instant.nullable(),
  /** While this is in the future, an approved action can still be stopped. */
  undo_until: instant.nullable(),
  decline_reason: z.string().nullable(),
  result: z.string().nullable(),
});
export type Approval = z.infer<typeof Approval>;

export const DecisionInput = z.object({
  decision: z.enum(["approve", "decline", "stop"]),
  args: ApprovalArgs.optional(),
  args_hash: z.string(),
  widen: z.boolean().default(false),
  reason: z.string().optional(),
});
export type DecisionInput = z.input<typeof DecisionInput>;

/* ---------- Messages ---------- */

export const MessagePart = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("image"), url: z.string(), name: z.string() }),
  /** A step the assistant took, such as "Read 4 emails". */
  z.object({ type: z.literal("step"), label: z.string(), state: z.enum(["running", "done", "failed"]) }),
  z.object({ type: z.literal("event"), event_id: id, title: z.string() }),
  z.object({ type: z.literal("todo"), todo_id: id, title: z.string() }),
  z.object({ type: z.literal("track"), track_id: id, title: z.string() }),
  z.object({ type: z.literal("watcher"), watcher_id: id, title: z.string() }),
  z.object({ type: z.literal("approval"), approval_id: id, title: z.string() }),
  z.object({
    type: z.literal("question"),
    question: z.string(),
    options: z.array(z.object({ label: z.string(), detail: z.string().nullable() })),
    allow_text: z.boolean(),
    answer: z.string().nullable(),
  }),
  z.object({
    type: z.literal("slots"),
    minutes: z.number().int(),
    title: z.string(),
    slots: z.array(z.object({ start_at: instant, end_at: instant })),
  }),
  z.object({ type: z.literal("agenda"), date: day, event_ids: z.array(id) }),
  z.object({ type: z.literal("handoff"), title: z.string(), detail: z.string(), url: z.string().nullable(), url_label: z.string().nullable() }),
  z.object({ type: z.literal("suggestions"), items: z.array(z.string()) }),
]);
export type MessagePart = z.infer<typeof MessagePart>;

export const Message = z.object({
  id,
  track_id: id.nullable(),
  event_id: id.nullable(),
  reply_to: id.nullable(),
  author: z.enum(["user", "assistant"]),
  parts: z.array(MessagePart),
  reaction: z.string().nullable(),
  streaming: z.boolean(),
  credits: z.number().int(),
  created_at: instant,
});
export type Message = z.infer<typeof Message>;

export const MessageInput = z.object({
  text: z.string(),
  track_id: id.nullable().optional(),
  event_id: id.nullable().optional(),
  reply_to: id.nullable().optional(),
  image: z.object({ url: z.string(), name: z.string() }).nullable().optional(),
  /** Set when the message answers a question card. */
  answers: id.nullable().optional(),
});
export type MessageInput = z.infer<typeof MessageInput>;

/* ---------- Watchers and someday ---------- */

export const Watcher = z.object({
  id,
  track_id: id.nullable(),
  title: z.string(),
  condition: z.string(),
  source: z.string(),
  icon: z.string(),
  every_minutes: z.number().int(),
  state: z.enum(["on", "paused", "matched", "failing"]),
  last_result: z.object({ value: z.string(), note: z.string() }).nullable(),
  history: z.array(z.object({ at: instant, value: z.number() })),
  target: z.number().nullable(),
  unit: z.string().nullable(),
  last_run_at: instant.nullable(),
  next_run_at: instant.nullable(),
  expires_at: instant.nullable(),
  error: z.string().nullable(),
});
export type Watcher = z.infer<typeof Watcher>;

export const SomedayItem = z.object({
  id,
  title: z.string(),
  note: z.string().nullable(),
  icon: z.string(),
  /** When Tamba plans to bring it up again, in words. */
  bring_back: z.string(),
  created_at: instant,
});
export type SomedayItem = z.infer<typeof SomedayItem>;

/* ---------- Memory and people ---------- */

export const Memory = z.object({
  id,
  kind: z.enum(["me", "person", "place", "thing"]),
  subject: z.string(),
  fact: z.string(),
  source_kind: z.enum(["mail", "calendar", "chat", "track", "you"]),
  source_label: z.string(),
  confirmed: z.boolean(),
  updated_at: instant,
});
export type Memory = z.infer<typeof Memory>;

export const Contact = z.object({
  id,
  name: z.string(),
  nickname: z.string().nullable(),
  emails: z.array(z.string()).max(2),
  birthday: day.nullable(),
  group: z.string().nullable(),
  note: z.string().nullable(),
  color: EventColor,
});
export type Contact = z.infer<typeof Contact>;
export const ContactInput = Contact.omit({ id: true });
export type ContactInput = z.infer<typeof ContactInput>;

/* ---------- Booking ---------- */

export const WeekHours = z.record(
  z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]),
  z.array(z.tuple([z.string(), z.string()])),
);
export type WeekHours = z.infer<typeof WeekHours>;

export const BookingLink = z.object({
  id,
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  location: z.string(),
  minutes: z.number().int(),
  hours: WeekHours,
  buffer_minutes: z.number().int(),
  notice_minutes: z.number().int(),
  target_calendar: id,
  color: EventColor,
  active: z.boolean(),
  upcoming: z.number().int(),
});
export type BookingLink = z.infer<typeof BookingLink>;
export const BookingLinkInput = BookingLink.omit({ id: true, upcoming: true });
export type BookingLinkInput = z.infer<typeof BookingLinkInput>;

/** What a visitor may see. No event titles, no account details. */
export const PublicBookingPage = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  location: z.string(),
  minutes: z.number().int(),
  host_name: z.string(),
  host_time_zone: z.string(),
  active: z.boolean(),
  slots: z.array(instant),
});
export type PublicBookingPage = z.infer<typeof PublicBookingPage>;

export const Booking = z.object({
  id,
  slug: z.string(),
  name: z.string(),
  email: z.string(),
  note: z.string().nullable(),
  start_at: instant,
  end_at: instant,
  state: z.enum(["booked", "cancelled"]),
});
export type Booking = z.infer<typeof Booking>;

/* ---------- Activity and usage ---------- */

export const LedgerEntry = z.object({
  id,
  track_id: id.nullable(),
  approval_id: id.nullable(),
  actor: z.enum(["user", "assistant"]),
  tool: z.string(),
  summary: z.string(),
  credits: z.number().int(),
  undoable: z.boolean(),
  undone_at: instant.nullable(),
  created_at: instant,
});
export type LedgerEntry = z.infer<typeof LedgerEntry>;

export const Usage = z.object({
  plan: z.enum(["free", "plus", "pro"]),
  period: z.enum(["day", "week"]),
  allowance: z.number().int(),
  used: z.number().int(),
  resets_at: instant,
  daily: z.array(z.object({ date: day, credits: z.number().int() })),
  entries: z.array(LedgerEntry),
});
export type Usage = z.infer<typeof Usage>;

export const Bin = z.object({ events: z.array(CalendarEvent), tracks: z.array(Track) });
export type Bin = z.infer<typeof Bin>;

export const UndoResult = z.object({ undone: z.boolean(), summary: z.string() });
export type UndoResult = z.infer<typeof UndoResult>;

/* ---------- Errors ---------- */

/** Errors carry a code, a plain sentence and a suggested action. */
export const ApiErrorBody = z.object({
  code: z.string(),
  message: z.string(),
  action: z.string().nullable(),
  /** For 409: the object as it is now, so the client can merge. */
  current: z.unknown().optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;

/* ---------- Server-sent events on GET /stream ---------- */

export const Resource = z.enum([
  "account", "events", "calendars", "todos", "tracks", "pages", "approvals", "messages",
  "watchers", "someday", "memory", "contacts", "connections", "booking", "usage", "bin", "ledger",
]);
export type Resource = z.infer<typeof Resource>;

export const StreamEvent = z.discriminatedUnion("type", [
  /** Something changed. Refetch these resources. */
  z.object({ type: z.literal("changed"), resources: z.array(Resource) }),
  /** A message was added, or replaced in full. */
  z.object({ type: z.literal("message"), message: Message }),
  /** Text to add to the end of one text part. */
  z.object({
    type: z.literal("delta"), message_id: id, track_id: id.nullable(), event_id: id.nullable(),
    part: z.number().int(), text: z.string(),
  }),
  /** The assistant started or stopped working in a conversation. */
  z.object({
    type: z.literal("run"), track_id: id.nullable(), event_id: id.nullable(),
    state: z.enum(["thinking", "talking", "idle"]),
  }),
  /** One notice per decision or result. */
  z.object({ type: z.literal("notice"), title: z.string(), detail: z.string().nullable(), href: z.string().nullable() }),
]);
export type StreamEvent = z.infer<typeof StreamEvent>;
