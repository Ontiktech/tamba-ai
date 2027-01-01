/**
 * A rule-based stand-in for the real assistant. It understands a useful range
 * of requests, makes real changes in the demo store, and asks before anything
 * would leave Tamba. Replace it with a model on the server: the message and
 * stream formats stay the same.
 */
import type { Approval, CalendarEvent, Contact, EventInput, Message, Personality } from "@/contracts";
import { iconFor, parseEventPhrase, type EventPhrase } from "@/lib/parse/event-phrase";
import { capitalise, dayStart, formatDateOnly, formatDay, formatMinutes, formatRange, formatTime, relativeDateOnly, relativeDay, shiftDay, todayKey, utcToLocal, zoned } from "@/lib/time";
import { freeSlots } from "@/lib/time/free-slots";
import { db, nowIso, uid } from "../db";
import { doc, h, p, tasks, ul } from "../doc";
import { decide, hashArgs } from "../policy";
import { busySpans, conflictsFor, createEvent, eventsBetween, patchEvent, propose, removeEvent, savePage, setTrack } from "../services";
import { Reply, wait } from "./reply";

const tzOf = () => db.account.time_zone;
const me = () => db.account.call_me;
const DAY = 86_400_000;

const whenOf = (e: CalendarEvent) =>
  e.all_day
    ? `${capitalise(relativeDateOnly(e.start_date!, e.time_zone))}, all day`
    : `${capitalise(relativeDay(e.start_at!, tzOf()))} (${formatDay(e.start_at!, tzOf())}), ${formatRange(e.start_at!, e.end_at!, db.account)}`;

const findContact = (name: string): Contact | undefined => {
  const q = name.trim().toLowerCase();
  return db.all("contacts").find((c) => [c.name, c.nickname ?? "", c.name.split(" ")[0]].some((x) => x.toLowerCase() === q)) ??
    db.all("contacts").find((c) => q.length > 2 && c.name.toLowerCase().includes(q));
};

/** Upcoming event whose title best matches the words. */
function findUpcoming(words: string): CalendarEvent | null {
  const skip = new Set(["the", "my", "with", "a", "an", "event", "meeting", "appointment", "to", "on", "at", "for", "please", "today", "tomorrow"]);
  const want = words.toLowerCase().split(/[^a-z0-9’']+/).filter((w) => w.length > 1 && !skip.has(w));
  if (!want.length) return null;
  const now = Date.now();
  let best: { e: CalendarEvent; score: number } | null = null;
  for (const e of eventsBetween(now - 3 * 3_600_000, now + 45 * DAY)) {
    const title = e.title.toLowerCase();
    const score = want.filter((w) => title.includes(w)).length / want.length;
    if (score >= 0.5 && (!best || score > best.score)) best = { e, score };
  }
  return best?.e ?? null;
}

const toInput = (x: EventPhrase): EventInput => ({
  calendar_id: db.account.default_calendar_id, title: x.title || "Untitled", all_day: x.all_day, start: x.start!, end: x.end!, time_zone: tzOf(),
  location: x.location, rrule: x.rrule,
  reminders: (x.reminders.length ? x.reminders : x.all_day ? [] : [10]).map((minutes_before) => ({ channel: "push" as const, minutes_before })),
  attendees: [],
});

/* ---------- Main chat ---------- */

type Intent = (r: Reply, text: string, msg: Message) => Promise<string | null>;

/** The chosen personality changes the tone and nothing else. */
const DONE: Record<Personality, string> = { warm: "Lovely, that’s done.", brief: "Added.", cheerful: "Done!", calm: "That’s taken care of.", coach: "Good, it’s booked.", dry: "It is written." };
const THANKS: Record<Personality, string> = {
  warm: "Any time. I’ll keep an eye on things.", brief: "Any time.", cheerful: "My pleasure! On to the next thing!", calm: "You’re welcome. Nothing else is pressing.",
  coach: "You did the hard part by deciding. What’s next?", dry: "I’ll add it to my list of triumphs.",
};

async function addEvent(r: Reply, x: EventPhrase, said = DONE[db.account.personality]): Promise<CalendarEvent> {
  const { event, conflicts } = createEvent(toInput(x), { actor: "assistant", track_id: r.track_id });
  const rem = event.reminders[0];
  const extra = [
    event.rrule ? " It repeats, and you can change one or all of them." : "",
    event.location ? ` I set the place to ${event.location}.` : "",
    rem && x.reminders.length ? ` I’ll remind you ${formatMinutes(rem.minutes_before)} before.` : "",
  ].join("");
  await r.text(`${said} **${event.title}** is in your calendar. ${whenOf(event)}.${extra}`);
  await r.part({ type: "event", event_id: event.id, title: event.title });
  if (conflicts.length) {
    await r.text(`One thing: it overlaps with **${conflicts[0].title}** at ${formatTime(conflicts[0].start_at!, db.account)}.`);
    await r.suggest(`Find another time for ${event.title}`, "Keep both");
  } else {
    const who = x.people.map(findContact).find(Boolean);
    if (who) await r.suggest(`Invite ${who.name.split(" ")[0]}`, `Move ${event.title} an hour later`);
  }
  return event;
}

const addTodo = async (r: Reply, title: string, due: string | null) => {
  const todo = { id: uid("todo"), parent_id: null, track_id: r.track_id, title: capitalise(title), due_date: due, rrule: null, done_at: null, created_at: nowIso() };
  db.act({ tool: "todo_create", summary: `Added the to-do ${todo.title}`, actor: "assistant" }, (tx) => tx.put("todos", todo));
  await r.part({ type: "todo", todo_id: todo.id, title: todo.title });
  return todo;
};

async function invite(r: Reply, c: Contact, e: CalendarEvent): Promise<string> {
  const first = c.name.split(" ")[0];
  const a = propose({
    tool: "mail_send", risk: "outreach", provider: "gmail", title: `Invite ${first} to ${e.title}`, track_id: r.track_id,
    args: { kind: "email", from: db.account.email, to: c.emails[0], to_name: c.name, subject: `Invitation: ${e.title}`, body: `Hi ${first},\n\nAre you free for ${e.title.charAt(0).toLowerCase() + e.title.slice(1)}? ${whenOf(e)}${e.location ? `, at ${e.location}` : ""}.\n\n${me()}` },
    reason: "You asked for this in chat.", read: [`The event ${e.title}`], consequence: "An invitation leaves your account",
  });
  await r.text("Here’s the invitation. It goes out when you approve it.");
  await r.part({ type: "approval", approval_id: a.id, title: a.title });
  return `Drafted an invitation for ${c.name}`;
}

const INTENTS: [RegExp, Intent][] = [
  // Small talk and help
  [/^(hi|hello|hey|good (morning|afternoon|evening)|yo)\b[\s!.,]*(tamba)?[\s!.]*$/i, async (r) => {
    const waiting = db.all("approvals").filter((a) => a.state === "waiting").length;
    await r.text(`Hi ${me()}. ${waiting ? `${waiting === 1 ? "One thing is" : `${waiting} things are`} waiting for your answer, and the rest is under way.` : "Nothing needs you right now."} What’s on your mind?`);
    await r.suggest("What’s on today?", "Find me an hour to focus", "What needs me?");
    return "Said hello";
  }],
  [/^(thanks|thank you|cheers|great|perfect|lovely|ok(ay)?|keep both)\b[\s!.]*$/i, async (r) => {
    await r.text(THANKS[db.account.personality]);
    return "Acknowledged a message";
  }],
  [/\b(what can you do|help me get started|how do(es)? (this|you) work)\b/i, async (r) => {
    await r.text("Tell me things the way you’d tell a friend. I can add events and to-dos, find free time, and open a **track** for anything that takes more than one step. I can also watch for a price or a date. I always ask before sending a message or changing another app.");
    await r.suggest("Lunch with Sam on Friday at 1pm", "Follow up with the landlord about the deposit", "Tell me if flights to Lisbon drop below £120");
    return "Explained what Tamba can do";
  }],

  // What needs me
  [/\b(what|anything).*(needs? me|waiting for me|to decide|to approve)\b/i, async (r) => {
    await r.step("Checked what is waiting", 500);
    const list = db.all("approvals").filter((a) => a.state === "waiting");
    if (!list.length) {
      await r.text("Nothing is waiting for you.");
      return "Listed decisions";
    }
    await r.text(`${list.length === 1 ? "One thing" : `${list.length} things`}, soonest deadline first.`);
    for (const a of list.sort((x, y) => x.expires_at.localeCompare(y.expires_at)).slice(0, 3)) await r.part({ type: "approval", approval_id: a.id, title: a.title });
    return "Listed decisions";
  }],

  // Money is always handed over
  [/\b(pay|buy|purchase|order me|transfer|book (?:me )?(?:a |the )?(?:flight|hotel|ticket|room|train))\b/i, async (r, text) => {
    decide({ tool: "payment", risk: "money" }, [], Date.now());
    await r.step("Checked what this would involve", 700);
    await r.text("I don’t spend your money, so the last step is yours. I can get everything ready: options, prices and your details in one place. Then you press the button.");
    await r.part({ type: "handoff", title: "You finish this one", detail: `I can prepare “${text.replace(/[.!]+$/, "")}” as a track, with options side by side.`, url: null, url_label: null });
    await r.suggest(`Track this: ${text.replace(/^(please|can you|could you)\s+/i, "").replace(/[.!?]+$/, "")}`);
    return "Handed a payment back to you";
  }],

  // Watchers
  [/\b((tell|let|notify|alert|ping) me (know )?(if|when|as soon as)|watch (for|out for)|keep an eye (out )?(on|for) (?:the )?(?:price|fare|ticket))/i, async (r, text) => {
    const condition = capitalise(text.replace(/^(?:please\s+|can you\s+|could you\s+)*(?:(?:tell|let|notify|alert|ping) me (?:know )?(?:if|when|as soon as)|watch (?:for|out for)|keep an eye (?:out )?(?:on|for))\s*/i, "").replace(/[.?!]+$/, ""));
    const price = text.match(/([£$€])\s?(\d[\d,]*)/);
    const target = price ? Number(price[2].replace(/,/g, "")) : null;
    await r.step("Looked for a source that publishes this", 1000);
    await r.step("Ran the first check", 900);
    const value = target ? Math.round(target * 1.17) : null;
    const id = uid("wat");
    db.act({ tool: "watcher_create", summary: `Started watching: ${condition}`, actor: "assistant" }, (tx) => tx.put("watchers", {
      id, track_id: null, title: condition, condition, source: "Public web pages (sample data in this demo)", icon: /flight|fare|fly/i.test(text) ? "airplane" : /ticket|sale/i.test(text) ? "ticket" : "binoculars",
      every_minutes: target ? 720 : 180, state: "on", last_result: { value: value ? `${price![1]}${value}` : "Not yet", note: "First check" },
      history: value ? [{ at: new Date(Date.now() - DAY).toISOString(), value: Math.round(value * 1.05) }, { at: nowIso(), value }] : [],
      target, unit: price?.[1] ?? null, last_run_at: nowIso(), next_run_at: new Date(Date.now() + (target ? 12 : 3) * 3_600_000).toISOString(), expires_at: new Date(Date.now() + 60 * DAY).toISOString(), error: null,
    }));
    await r.text(`I’m watching for that. ${value ? `Right now it’s around ${price![1]}${value}.` : "Nothing yet."} I’ll check ${target ? "twice a day" : "every three hours"} and stop after 60 days. I won’t buy anything.`);
    await r.part({ type: "watcher", watcher_id: id, title: condition });
    return `Started watching: ${condition}`;
  }],

  // Email
  [/\b(?:e-?mail|write to|send (?:a |an )?(?:message|note|email) to|message|reply to)\s+([A-Z][\w’'-]+(?:\s+[A-Z][\w’'-]+)?|mum)\b/, async (r, text) => {
    const m = text.match(/\b(?:e-?mail|write to|send (?:a |an )?(?:message|note|email) to|message|reply to)\s+([A-Z][\w’'-]+(?:\s+[A-Z][\w’'-]+)?|mum)\b[\s,:]*(?:that|to say|saying|and (?:say|ask|tell (?:him|her|them))|to ask|about|asking)?\s*([\s\S]*)/);
    const c = m && findContact(m[1]);
    if (!m || !c) {
      await r.text(`I don’t have an address for ${m?.[1] ?? "them"}. Add them to your contacts, or tell me the address.`);
      return "Could not find a contact";
    }
    await r.step(`Read your last emails with ${c.name.split(" ")[0]}`, 900);
    const first = (c.nickname === "Mum" ? "Mum" : c.name.split(" ")[0]);
    const said = m[2].trim().replace(/[.!]+$/, "");
    const body = said ? capitalise(said.replace(/\b(he|she|they)('|’)?(re|s)?\b/gi, (w) => (w.length <= 4 ? "you" : "you’re"))) : "I wanted to check in and see how things are going";
    const ask = /^(if|whether|when|what|where|can|could|would|are|is|do)\b/i.test(said);
    const a = propose({
      tool: "mail_send", risk: "outreach", provider: "gmail", title: `Send an email to ${first}`, track_id: r.track_id,
      args: { kind: "email", from: db.account.email, to: c.emails[0], to_name: c.name, subject: capitalise(said.split(/\s+/).slice(0, 6).join(" ") || "Checking in"), body: `Hi ${first},\n\n${ask ? `Quick question: ${said.replace(/^(if|whether)\s+/i, "")}?` : `${body}.`}\n\nThanks,\n${me()}` },
      reason: "You asked for this in chat.", read: [`Your last 3 emails with ${first}`], consequence: "An email leaves your account",
    });
    await r.text(`Here’s a draft to ${first}. Read it, change what you like, and send it when you’re happy.`);
    await r.part({ type: "approval", approval_id: a.id, title: a.title });
    return `Drafted an email to ${first}`;
  }],

  // Posting to a channel
  [/\b(?:post|share|announce)\b[\s\S]*\b(?:slack|#[\w-]+|channel)\b/i, async (r, text) => {
    const channel = text.match(/#[\w-]+/)?.[0] ?? "#general";
    const body = text.match(/(?:that|saying|:)\s*([\s\S]+)$/i)?.[1]?.replace(/\s*(?:in|on|to)\s+(?:slack|#[\w-]+).*$/i, "") ?? text.replace(/\b(?:post|share|announce)\b|\s*(?:in|on|to)\s+(?:slack|#[\w-]+).*$/gi, "").trim();
    await r.step(`Checked ${channel} in Slack`, 700);
    const a = propose({
      tool: "channel_post", risk: "outreach", provider: "slack", title: `Post in ${channel}`, args: { kind: "post", app: "Slack", channel, body: capitalise(body || "Hello everyone") },
      reason: "You asked for this in chat.", read: [`The last messages in ${channel}`], consequence: `Everyone in ${channel} will see it`,
    });
    const ok = db.all("connections").find((c) => c.provider === "slack")?.status === "ok";
    await r.text(ok ? "Ready to post. Have a look first." : "I’ve written it, but Slack hasn’t given me permission to post yet. You can fix that in Connections.");
    await r.part({ type: "approval", approval_id: a.id, title: a.title });
    return `Drafted a post for ${channel}`;
  }],

  // Remember
  [/^(?:please\s+)?(?:remember|note|keep in mind)(?: that)?\b/i, async (r, text) => {
    const fact = capitalise(text.replace(/^(?:please\s+)?(?:remember|note|keep in mind)(?: that)?\s*/i, "").replace(/[.!]+$/, ""));
    const c = db.all("contacts").find((x) => new RegExp(`\\b(${x.name.split(" ")[0]}${x.nickname ? `|${x.nickname}` : ""})\\b`, "i").test(fact));
    const row = { id: uid("mem"), kind: c ? ("person" as const) : ("me" as const), subject: c?.name ?? "You", fact, source_kind: "chat" as const, source_label: "You said this in chat", confirmed: true, updated_at: nowIso() };
    db.act({ tool: "memory_write", summary: `Remembered: ${fact}`, actor: "assistant" }, (tx) => tx.put("memory", row));
    await r.text(`Noted under **${row.subject}**: ${fact}. You can delete it any time in Memory.`);
    return `Remembered: ${fact}`;
  }],

  // Someday
  [/\b(some ?day|one day|at some point)\b/i, async (r, text) => {
    const title = capitalise(text.replace(/\b(some ?day|one day|at some point)\b[,]?/i, "").replace(/^\s*(?:i(?:’|')?d (?:like|love) to|i want to|we should|let(?:’|')?s)\s*/i, "").replace(/[.!]+$/, "").trim());
    db.act({ tool: "someday_create", summary: `Saved for someday: ${title}`, actor: "assistant" }, (tx) => tx.put("someday", { id: uid("som"), title, note: null, icon: iconFor(title) === "calendar" ? "star" : iconFor(title), bring_back: "On a quiet weekend", created_at: nowIso() }));
    await r.text(`Lovely idea. **${title}** is on your someday list. I’ll bring it up when you have a free weekend.`);
    return `Saved for someday: ${title}`;
  }],

  // Tracks
  [/^(?:please\s+|can you\s+|could you\s+)*(?:track(?: this)?|follow(?: this)?(?: up)?(?: through)?|chase|look after|take care of|sort out|handle|keep on top of|start a track|new track|open a track)\b/i, async (r, text, msg) => {
    const topic = capitalise(text.replace(/^(?:please\s+|can you\s+|could you\s+)*(?:track(?: this)?|follow(?: this)?(?: up)?(?: through)?|chase|look after|take care of|sort out|handle|keep on top of|start a track|new track|open a track)\s*(?:with|on|for|about|:)?\s*/i, "").replace(/[.!?]+$/, ""));
    if (topic.length < 3) {
      await r.text("Happy to. What should I follow through for you? A quote, a trip, a claim, a renewal: anything that takes a few steps.");
      return "Asked what to track";
    }
    await r.step("Looked through your mail and calendar for this", 1000);
    await r.text(`I can take **${topic}** from here. One question first.`);
    await r.part({
      type: "question", question: "How often should I check on it?", allow_text: true, answer: null,
      options: [{ label: "Every day", detail: "Good when something is urgent" }, { label: "Every few days", detail: "Good when you’re waiting for a reply" }, { label: "Once a week", detail: "Good for slow things" }, { label: "Only when I ask", detail: null }],
    });
    PENDING.set(r.message.id, { topic, from: msg.id });
    return `Asked a question about ${topic}`;
  }],

  // Free time
  [/\b(free (time|slot|hour)|when am i free|find (?:me )?(?:a |an |another |some )?(?:\d+ ?(?:min|minute|hour)s?|hour|half an hour|time|slot)|make room|time to focus|focus time)\b/i, async (r, text) => {
    const n = text.match(/(\d+)\s?(min|hour|h)/i);
    const minutes = n ? Number(n[1]) * (/^h/i.test(n[2]) ? 60 : 1) : /half an hour/i.test(text) ? 30 : 60;
    const existing = text.match(/time for\s+(.+?)[.?!]*$/i)?.[1];
    const title = existing && !/focus|me/i.test(existing) ? capitalise(existing) : /focus/i.test(text) ? "Focus time" : "Held for you";
    await r.step("Checked all your calendars", 700);
    const tz = tzOf();
    const slots: { start_at: string; end_at: string }[] = [];
    for (let i = 0; i < 7 && slots.length < 3; i++) {
      const date = shiftDay(todayKey(tz), i);
      const start = dayStart(date, tz).getTime();
      const wd = zoned(start + DAY / 2, tz).getDay();
      if ((wd === 0 || wd === 6) && !/weekend/i.test(text)) continue;
      const hr = (s: string) => Number(s.slice(0, 2)) * 3_600_000 + Number(s.slice(3)) * 60_000;
      const win = { start: Math.max(start + hr(db.account.working_hours.start), Math.ceil(Date.now() / 900_000) * 900_000), end: start + hr(db.account.working_hours.end) };
      const free = win.end > win.start ? freeSlots(busySpans(win.start, win.end), win, minutes, 10, 30) : [];
      if (free.length) slots.push({ start_at: new Date(free[0]).toISOString(), end_at: new Date(free[0] + minutes * 60_000).toISOString() });
    }
    if (!slots.length) {
      await r.text("This week is full during your working hours. I can look at evenings or move something.");
      await r.suggest("Look at the weekend", "What could I move?");
      return "Looked for free time";
    }
    await r.text(`Here are the first gaps of ${formatMinutes(minutes)}, with ten minutes to breathe either side. Pick one and I’ll hold it.`);
    await r.part({ type: "slots", minutes, title, slots });
    return "Found free time";
  }],

  // Cancel
  [/^(?:please\s+)?(?:cancel|delete|remove|drop)\b/i, async (r, text) => {
    const e = findUpcoming(text.replace(/^(?:please\s+)?(?:cancel|delete|remove|drop)/i, ""));
    if (!e) {
      await r.text("I couldn’t find an upcoming event like that. What is it called?");
      return "Could not find an event";
    }
    if (e.attendees.some((a) => !a.is_self)) {
      await r.text(`**${e.title}** has other people in it, so cancelling would tell them. I’d rather you did that one yourself.`);
      await r.part({ type: "event", event_id: e.id, title: e.title });
      return `Left ${e.title} for you to cancel`;
    }
    removeEvent(e.id, "this", { actor: "assistant" });
    await r.text(`**${e.title}** is in the bin. You can restore it for 30 days.`);
    await r.suggest("What’s on today?");
    return `Moved ${e.title} to the bin`;
  }],

  // Move
  [/^(?:please\s+|can you\s+)?(?:move|reschedule|push|shift|postpone|bring forward)\b/i, async (r, text) => {
    const body = text.replace(/^(?:please\s+|can you\s+)?(?:move|reschedule|push|shift|postpone|bring forward)\s*/i, "");
    const by = body.match(/\b(?:by\s+)?(an|one|a|two|\d+|half an)\s*(hour|min(?:ute)?)s?\s*(later|earlier|back|forward)?/i);
    const [name] = body.split(/\s+(?:to|by|until)\s+|\s+(?:an|one|two|\d+|half an)\s+(?:hour|min)/i);
    const e = findUpcoming(name);
    if (!e || e.all_day) {
      await r.text(`I couldn’t find “${name.trim()}” in the next few weeks. What is it called in your calendar?`);
      return "Could not find an event";
    }
    const len = +new Date(e.end_at!) - +new Date(e.start_at!);
    let start: number | null = null;
    const to = body.match(/\bto\s+(.+)$/i)?.[1];
    if (by && !to) {
      const n = /half/i.test(by[1]) ? 0.5 : /\d/.test(by[1]) ? Number(by[1]) : /two/i.test(by[1]) ? 2 : 1;
      start = +new Date(e.start_at!) + n * (/h/i.test(by[2]) ? 3_600_000 : 60_000) * (/earlier|forward/i.test(by[3] ?? "") ? -1 : 1);
    } else if (to) {
      const x = parseEventPhrase(to, tzOf());
      if (x.start) {
        const was = utcToLocal(e.start_at!, tzOf());
        const local = `${x.has_date ? x.start.slice(0, 10) : was.slice(0, 10)}T${x.has_time ? x.start.slice(11, 16) : was.slice(11)}`;
        const [d, t] = local.split("T");
        start = dayStart(d, tzOf()).getTime() + Number(t.slice(0, 2)) * 3_600_000 + Number(t.slice(3)) * 60_000;
      }
    }
    if (start === null) {
      await r.text(`When should **${e.title}** move to?`);
      await r.suggest(`Move ${e.title} to tomorrow at 10:00`, `Move ${e.title} an hour later`);
      return "Asked for a new time";
    }
    const range = { start: utcToLocal(new Date(start), tzOf()), end: utcToLocal(new Date(start + len), tzOf()) };
    const guests = e.attendees.filter((a) => !a.is_self);
    if (guests.length) {
      await r.step("Checked who else is coming", 600);
      const a = propose({
        tool: "event_move", risk: "outreach", provider: "google-calendar", title: `Move ${e.title} to ${relativeDay(start, tzOf())} at ${formatTime(start, db.account)}`,
        args: { kind: "event_move", event_id: e.id, title: e.title, from_start: e.start_at!, from_end: e.end_at!, to_start: new Date(start).toISOString(), to_end: new Date(start + len).toISOString(), guests: guests.map((g) => g.email), message: `Hi, could we move this to ${formatDay(start, tzOf())} at ${formatTime(start, db.account)}? Thank you, ${me()}` },
        reason: "You asked for this in chat.", read: ["Your calendar"], consequence: `${guests.length === 1 ? "One guest" : `${guests.length} guests`} will be told`,
      });
      await r.text("Other people are invited, so they’d get a notice. Say the word and I’ll move it.");
      await r.part({ type: "approval", approval_id: a.id, title: a.title });
      return `Prepared a move for ${e.title}`;
    }
    const { event, conflicts } = patchEvent(e.id, { version: e.version, ...range }, { actor: "assistant" });
    await r.text(`Moved. **${event.title}** is now ${relativeDay(event.start_at!, tzOf())}, ${formatRange(event.start_at!, event.end_at!, db.account)}.${conflicts.length ? ` It overlaps with ${conflicts[0].title}.` : ""}`);
    await r.part({ type: "event", event_id: event.id, title: event.title });
    return `Moved ${event.title}`;
  }],

  // Invite, after creating an event
  [/^invite\s+/i, async (r, text) => {
    const c = findContact(text.replace(/^invite\s+/i, "").replace(/[.!]+$/, ""));
    const last = [...db.all("messages")].reverse().flatMap((m) => m.parts).find((q) => q.type === "event");
    const e = last?.type === "event" ? db.get("events", last.event_id) : null;
    if (!c || !e) {
      await r.text("Who should I invite, and to which event?");
      return "Asked who to invite";
    }
    return invite(r, c, e);
  }],

  // What is on
  [/\b(what(?:’|'|)?s (?:on|happening|next|my)|what is (?:on|happening|next)|what do i have|my (?:day|week|schedule|agenda)|show me (?:my )?(?:today|tomorrow|this week|next week)|next meeting|sum up|summari[sz]e my)\b/i, async (r, text) => {
    const tz = tzOf();
    await r.step("Read your calendars", 500);
    if (/next meeting|next\??$/i.test(text) && !/next week/i.test(text)) {
      const e = eventsBetween(Date.now(), Date.now() + 14 * DAY).find((x) => !x.all_day && x.status === "confirmed" && +new Date(x.start_at!) > Date.now());
      await r.text(e ? `Next up is **${e.title}**, ${relativeDay(e.start_at!, tz)} at ${formatTime(e.start_at!, db.account)}.` : "Nothing in the next two weeks. Enjoy it.");
      if (e) await r.part({ type: "event", event_id: e.id, title: e.title });
      return "Looked up the next event";
    }
    const x = parseEventPhrase(text, tz);
    const week = /week/i.test(text);
    const from = week ? (/next week/i.test(text) ? shiftDay(todayKey(tz), 7) : todayKey(tz)) : (x.start?.slice(0, 10) ?? todayKey(tz));
    const list = eventsBetween(dayStart(from, tz).getTime(), dayStart(shiftDay(from, week ? 7 : 1), tz).getTime()).filter((e) => e.status === "confirmed");
    if (!list.length) {
      await r.text(`Nothing scheduled ${week ? "that week" : relativeDateOnly(from, tz)}. A rare thing.`);
      return "Read the calendar";
    }
    const clash = list.find((e) => conflictsFor(e).length);
    await r.text(week
      ? `${list.length} events in those seven days.${clash ? ` Watch out for **${clash.title}**, which overlaps with something.` : " No clashes."}`
      : `${list.length === 1 ? "One thing" : `${list.length} things`} ${relativeDateOnly(from, tz)}.${clash ? ` **${clash.title}** overlaps with ${conflictsFor(clash)[0].title}.` : " No clashes."}`);
    await r.part({ type: "agenda", date: from, event_ids: list.slice(0, 8).map((e) => e.id) });
    if (clash) await r.suggest(`Find another time for ${clash.title}`);
    return "Read the calendar";
  }],
];

const PENDING = new Map<string, { topic: string; from: string }>();

async function openTrack(r: Reply, topic: string, answer: string) {
  const every = /day$/i.test(answer) ? 1 : /few/i.test(answer) ? 3 : /week/i.test(answer) ? 7 : 0;
  const tz = tzOf();
  const next = every ? new Date(dayStart(shiftDay(todayKey(tz), every), tz).getTime() + 9 * 3_600_000).toISOString() : null;
  await r.step("Wrote the brief", 700);
  await r.step("Drafted the page", 900);
  const id = uid("trk");
  const page = `pg_${id.slice(4)}`;
  const rules = ["Ask before sending anything", "Don’t book or pay"];
  const body = doc(
    h("Where things stand"), p(`You asked me to follow **${topic}** through. I’ve set it up and will start gathering what’s needed.`),
    h("Next steps"), tasks(["Collect what’s already in your mail", false, "Tamba"], ["Write down what “done” looks like", false, "You"], [next ? `Check back on ${formatDateOnly(next.slice(0, 10))}` : "Check when you ask", false, "Tamba"]),
    h("Ground rules"), ul(...rules),
  );
  const colors = ["mint", "lilac", "sky", "moss", "plum"] as const;
  db.act({ tool: "track_create", summary: `Opened the track ${topic}`, actor: "assistant" }, (tx) => {
    tx.put("tracks", {
      id, title: topic, brief: topic, section: null, icon: iconFor(topic) === "calendar" ? "flag" : iconFor(topic), color: colors[db.all("tracks").length % colors.length], state: "active",
      status_line: next ? `Set up. First check is ${relativeDay(next, tz)} at ${formatTime(next, db.account)}.` : "Set up. I’ll check when you ask.", pinned: false, built_in: false,
      next_check_at: next, check_rule: every ? answer : null, rules, evidence: [], unread: 1, credits_this_week: 24, weekly_cap: 300, page_id: page, created_at: nowIso(), updated_at: nowIso(), finished_at: null, deleted_at: null,
    });
    tx.put("pages", { id: page, track_id: id, title: topic, body, version: 1, author: "assistant", updated_at: nowIso() });
    tx.put("page_versions", { id: `${page}_v1`, page_id: page, version: 1, body, author: "assistant", note: "First draft", created_at: nowIso() });
    tx.put("messages", {
      id: uid("msg"), track_id: id, event_id: null, reply_to: null, author: "assistant", reaction: null, streaming: false, credits: 0, created_at: nowIso(),
      parts: [{ type: "text", text: `This is the place for **${topic}**. The page on the left is what I know so far. Tell me anything I should add.` }, { type: "suggestions", items: ["What do you need from me?", "Add a deadline"] }],
    });
  });
  await r.text(next ? `It’s open. I’ll look at it ${relativeDay(next, tz)} at ${formatTime(next, db.account)}, and only bother you if there’s something to say.` : "It’s open. I’ll look whenever you ask.");
  await r.part({ type: "track", track_id: id, title: topic });
  return `Opened the track ${topic}`;
}

const TODO_RE = /^(?:and\s+)?(?:please\s+)?(?:add\s+(?:a\s+)?(?:to-?do|task)(?:\s+(?:to|for|called))?|(?:to-?do|task):?|remind me to|i need to|don(?:’|')?t let me forget to)\s+/i;

/** Split "do this, and remind me to do that" into separate items. */
const splitItems = (text: string) =>
  text.split(/(?:[.;]\s+|,?\s+and\s+(?=(?:also\s+)?(?:add|remind me to|put|schedule|a to-?do|book in)\b))/i).map((s) => s.replace(/^also\s+/i, "").trim()).filter((s) => s.length > 2);

/** "Lunch with Theo tomorrow at 1 and invite him" */
const ASK_ALONG = /[,.]?\s+(?:and\s+|then\s+)?(?:invite|ask|tell|let)\s+(him|her|them|[A-Z][\w’'-]+(?:\s+[A-Z][\w’'-]+)?|mum)(?:\s+(?:know|along|too))?[.!]*$/;

async function capture(r: Reply, said: string): Promise<string | null> {
  const along = said.match(ASK_ALONG);
  const text = along ? said.slice(0, along.index) : said;
  const items = splitItems(text);
  const parsed = items.map((s) => ({ raw: s, todo: TODO_RE.test(s), x: parseEventPhrase(s.replace(TODO_RE, ""), tzOf()) }));
  const useful = parsed.filter((i) => i.todo || i.x.start);
  if (!useful.length) return null;

  const unclear = useful.find((i) => !i.todo && i.x.ambiguous);
  if (unclear) {
    const { phrase, options } = unclear.x.ambiguous!;
    await r.text(`Just to be sure, which day do you mean by “${phrase.trim()}”?`);
    await r.part({ type: "question", question: `Which date for ${unclear.x.title || "this"}?`, options: options.map((o) => ({ label: formatDateOnly(o, "long"), detail: o === options[0] ? "The coming one" : "The week after" })), allow_text: false, answer: null });
    AMBIGUOUS.set(r.message.id, { x: unclear.x, options });
    return "Asked which date you meant";
  }
  const done: string[] = [];
  for (const [i, item] of useful.entries()) {
    if (item.todo) {
      const due = item.x.start?.slice(0, 10) ?? null;
      const title = item.x.title || item.raw.replace(TODO_RE, "");
      await r.text(`${i ? "And" : "Added"} ${i ? "I added " : ""}a to-do: **${capitalise(title)}**${due ? `, due ${relativeDateOnly(due, tzOf())}` : ""}.`);
      await addTodo(r, title, due);
      done.push(`Added the to-do ${title}`);
    } else {
      const e = await addEvent(r, item.x, i ? "Also done." : undefined);
      done.push(`Added ${e.title}`);
      const who = along && (/^(him|her|them)$/.test(along[1]) ? item.x.people.map(findContact).find(Boolean) : findContact(along[1]));
      if (who) done.push(await invite(r, who, e));
    }
  }
  return done.join(", ");
}
const AMBIGUOUS = new Map<string, { x: EventPhrase; options: string[] }>();

/* ---------- Track chat ---------- */

async function trackReply(r: Reply, text: string): Promise<string> {
  const track = db.get("tracks", r.track_id!)!;
  const page = db.all("pages").find((x) => x.track_id === track.id);
  const open = db.all("approvals").find((a) => a.track_id === track.id && a.state === "waiting" && a.args.kind === "email");
  const wantsTone = /\b(friendl|warm|kind|soft|nicer|shorter|brief|concise|formal|polite|firm)/i.exec(text);
  if (open && open.args.kind === "email" && wantsTone) {
    await r.step("Rewrote the draft", 900);
    const first = open.args.to_name.split(" ")[0];
    const short = /short|brief|concise/i.test(wantsTone[0]);
    const firm = /formal|firm/i.test(wantsTone[0]);
    const body = short
      ? `Hi ${first},\n\nDid the photos arrive? A rough price this week would help us choose.\n\nThanks,\n${me()}`
      : firm
        ? `Dear ${first},\n\nI am following up on my request for a quote. Please send a price by the end of the week so that we can make a decision.\n\nKind regards,\n${db.account.name}`
        : `Hi ${first},\n\nHope your week is going well! I sent the photos of the flat over a few days ago and wanted to check they reached you.\n\nWe’d love to include you when we choose a mover. Even a rough range would be a big help.\n\nThanks so much,\n${me()}`;
    const args = { ...open.args, body };
    const next: Approval = { ...open, args, args_hash: hashArgs(args) };
    db.write("approvals", next);
    await r.text(short ? "Trimmed it down to two lines." : firm ? "Made it more formal." : "Softer now. What do you think?");
    await r.part({ type: "approval", approval_id: open.id, title: open.title });
    return "Rewrote a draft";
  }
  if (/\b(shorter|concise|more detail|detailed|longer)\b/i.test(text) && page) {
    await r.step("Updated the page", 900);
    const content = page.body.content as { type: string; content?: { text?: string }[] }[];
    const brief = /short|concise/i.test(text);
    savePage(page.id, { body: { type: "doc", content: brief ? content.filter((n, i) => i < 2 || n.type === "taskList" || n.type === "table" || (n.type === "heading" && ["taskList", "table"].includes(content[i + 1]?.type))) : [...content, h("More detail"), p(`Brief: ${track.brief}`), p(`Checks: ${track.check_rule ?? "when you ask"}. Weekly limit: ${track.weekly_cap} credits.`)] as never } }, "assistant", brief ? "Made the page shorter" : "Added more detail");
    await r.text(brief ? "The page is shorter now. The older version is in the history." : "I added more detail at the end of the page.");
    return "Updated the page";
  }
  if (/\b(which|best|recommend|pick|choose)\b/i.test(text) && track.id === "trk_move") {
    await r.step("Compared the quotes on the page", 700);
    await r.text("**Harbour & Sons** at £780. It costs more than Two Lads, but it includes £20,000 of cover and they’re free all day. Two Lads can only do the morning, which is tight with a second floor and no lift.");
    await r.suggest("Draft a yes to Harbour & Sons", "Wait for Brightside");
    return "Compared quotes";
  }
  if (/\b(which|best|recommend|pick|choose|excess|explain)\b/i.test(text) && track.id === "trk_insurance") {
    await r.step("Compared the three policies", 700);
    await r.text("The excess is what you pay yourself on each claim. **Tern Mutual** looks the best balance: £259 a year with a £100 excess. Oakmere is £18 cheaper, but one claim would cost you £100 more.");
    return "Compared policies";
  }
  if (/\b(check|look|update|any news|status)\b/i.test(text)) {
    await r.step("Searched your mail for new replies", 900);
    await r.step("Read the page", 400);
    await r.text(`Nothing new since the last check. ${track.status_line}`);
    return "Checked for news";
  }
  if (/\bwhat do you need\b/i.test(text)) {
    await r.text("Two things would help: when it has to be finished, and what a good result looks like for you.");
    return "Asked for details";
  }
  for (const [re, run] of INTENTS) {
    if (/email|post|free|move|resched/i.test(re.source) && re.test(text)) {
      const done = await run(r, text, r.message);
      if (done) return done;
    }
  }
  const captured = await capture(r, text);
  if (captured) return captured;
  if (page) {
    await r.step("Added it to the page", 700);
    const content = [...(page.body.content as unknown[])];
    const at = content.findIndex((n) => (n as { type: string }).type === "taskList");
    const note = capitalise(text.replace(/[.!]+$/, ""));
    content.splice(at > 0 ? at - 1 : content.length, 0, p(`**From you:** ${note}.`));
    savePage(page.id, { body: { type: "doc", content } }, "assistant", "Added what you said");
    setTrack(track.id, {});
  }
  await r.text("Got it. I added that to the page and will use it from the next check on.");
  return "Added a note to the page";
}

/* ---------- Event chat ---------- */

async function eventReply(r: Reply, text: string): Promise<string> {
  const { findEvent } = await import("../services");
  const e = findEvent(r.event_id!);
  if (!e) {
    await r.text("This event isn’t in your calendar any more.");
    return "Event missing";
  }
  if (/\b(postpone|later|push|move|reschedule|earlier)\b/i.test(text)) {
    const phrase = /\bto\b/i.test(text) ? text.replace(/^.*?\bto\b/i, `move ${e.title} to`) : `move ${e.title} ${/earlier/i.test(text) ? "an hour earlier" : "an hour later"}`;
    const move = INTENTS.find(([re]) => re.test("move x"))![1];
    return (await move(r, phrase, r.message)) ?? "Moved an event";
  }
  const mins = text.match(/(\d+)\s*(min|hour|h)/i);
  if (/\b(remind|reminder)\b/i.test(text)) {
    const m = mins ? Number(mins[1]) * (/^h/i.test(mins[2]) ? 60 : 1) : 30;
    patchEvent(e.id, { version: e.version, reminders: [{ channel: "push", minutes_before: m }] }, { actor: "assistant" });
    await r.text(`I’ll remind you ${formatMinutes(m)} before.`);
    return "Changed a reminder";
  }
  if (/\b(call me|phone)\b/i.test(text)) {
    if (!db.account.phone_verified) {
      await r.text("I can ring you before this, but I need a verified phone number first. Add one in Settings. I’ll only ever call you, never your guests.");
      return "Asked for a phone number";
    }
    patchEvent(e.id, { version: e.version, reminders: [...e.reminders, { channel: "phone", minutes_before: 30 }] }, { actor: "assistant" });
    await r.text("I’ll ring you 30 minutes before. If your phone is on silent you could miss it, so I kept the normal reminder too.");
    return "Added a phone reminder";
  }
  if (/\b(prepare|prep|ready|agenda|about|brief)\b/i.test(text)) {
    await r.step("Read the event and recent mail", 900);
    const who = e.attendees.filter((a) => !a.is_self).map((a) => a.name ?? a.email);
    await r.text(`${who.length ? `You’re meeting ${who.join(", ")}. ` : ""}${e.notes ? `Your note says: “${e.notes}” ` : "There are no notes yet. "}${e.location ? `It’s at ${e.location}.` : e.meeting_url ? "It’s a video call." : ""}`);
    return `Prepared for ${e.title}`;
  }
  const notes = [e.notes, text].filter(Boolean).join("\n");
  patchEvent(e.id, { version: e.version, notes }, { actor: "assistant" });
  await r.text("Added that to the notes.");
  return "Added a note to an event";
}

/* ---------- Entry point ---------- */

const queue = new Map<string, Promise<void>>();

/** Answer one message. Messages in the same conversation are taken in order. */
export function runAgent(msg: Message, answers: string | null): void {
  const key = msg.track_id ?? msg.event_id ?? "main";
  const prev = queue.get(key) ?? Promise.resolve();
  queue.set(key, prev.then(() => answer(msg, answers)).catch((e) => console.error("Simulated assistant failed", e)));
}

async function answer(msg: Message, answers: string | null) {
  const r = new Reply(msg.track_id, msg.event_id);
  const text = msg.parts.flatMap((x) => (x.type === "text" ? [x.text] : [])).join(" ").trim();
  const image = msg.parts.find((x) => x.type === "image");
  await r.start();

  const { allowance, used } = (await import("../services")).usage();
  if (used >= allowance) {
    await r.text("You’ve used today’s credits, so I’ll rest until midnight. Your calendar and reminders keep working as normal.");
    r.finish("Paused: out of credits");
    return;
  }

  let summary: string | null = null;
  try {
    const pendingTrack = answers ? PENDING.get(answers) : undefined;
    const pendingDate = answers ? AMBIGUOUS.get(answers) : undefined;
    if (pendingTrack) {
      PENDING.delete(answers!);
      summary = await openTrack(r, pendingTrack.topic, text);
    } else if (pendingDate) {
      AMBIGUOUS.delete(answers!);
      const date = pendingDate.options.find((o) => formatDateOnly(o, "long") === text) ?? pendingDate.options[0];
      const x = pendingDate.x;
      const swap = (v: string | null) => (v ? (x.all_day ? (v === x.end ? shiftDay(date, 1) : date) : date + v.slice(10)) : v);
      await addEvent(r, { ...x, start: swap(x.start), end: swap(x.end), ambiguous: null });
      summary = `Added ${x.title}`;
    } else if (image) {
      await r.step(`Opened ${image.type === "image" ? image.name : "the picture"}`, 900);
      await r.text("Reading pictures needs the real assistant, which isn’t connected in this demo. With it, I’d pull out the date, time and place and add them for you. Here’s what that looks like with a sample.");
      await addEvent(r, { ...parseEventPhrase("Ceramics open studio Saturday 11am for 2 hours", tzOf()), location: "Kiln Yard" }, "From a sample poster:");
      summary = "Showed a sample picture result";
    } else if (msg.event_id) {
      summary = await eventReply(r, text);
    } else if (msg.track_id) {
      summary = await trackReply(r, text);
    } else {
      for (const [re, run] of INTENTS) {
        if (!re.test(text)) continue;
        summary = await run(r, text, msg);
        if (summary) break;
      }
      summary ??= await capture(r, text);
      if (!summary) {
        await r.text(`I didn’t catch a date or a task in that, and this demo only understands so much. Try giving me a time, or ask me to follow something up.`);
        await r.suggest("What’s on tomorrow?", `Track this: ${text.slice(0, 60).replace(/[.?!]+$/, "")}`, "What can you do?");
        summary = "Asked for more detail";
      }
    }
  } catch (e) {
    await wait(200);
    await r.text(e instanceof Error && e.message ? `I couldn’t finish that. ${e.message}` : "Something stopped me halfway. Nothing was sent. Try asking again.");
    summary = "Could not finish a request";
  }
  r.finish(summary);
}
