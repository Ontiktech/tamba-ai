/**
 * Sample data for the demo. Everyone here is invented. Dates are worked out
 * from today, so the demo always looks current.
 */
import type {
  Approval, ApprovalArgs, Attendee, Calendar, Connection, Contact, EventColor, Memory, Message, MessagePart, Reminder, Track, Watcher,
} from "@/contracts";
import { browserZone, localToUtc, shiftDay, todayKey, zoned } from "@/lib/time";
import { iconFor } from "@/lib/parse/event-phrase";
import { doc, h, p, table, tasks, ul } from "./doc";
import { hashArgs } from "./policy";
import type { EventRow } from "./recurrence";
import { VERSION, type Snapshot } from "./db";

export function seed(): Snapshot {
  const tz = browserZone();
  const now = Date.now();
  const today = todayKey(tz, now);
  const d = (n: number) => shiftDay(today, n);
  const at = (n: number, time: string) => localToUtc(`${d(n)}T${time}`, tz);
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  const ahead = (min: number) => new Date(now + min * 60_000).toISOString();
  const weekday = zoned(now, tz).getDay(); // 0 Sunday
  /** Days from today to the given weekday, in the coming seven days. */
  const nextDay = (wd: number) => (wd - weekday + 7) % 7 || 7;
  /** Days from today to the nth working day ahead, or behind when negative. */
  const workday = (n: number) => {
    let days = 0;
    for (let left = Math.abs(n); left > 0; ) {
      days += Math.sign(n);
      if (![0, 6].includes((((weekday + days) % 7) + 7) % 7)) left--;
    }
    return days;
  };
  const short = (n: number) =>
    new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d(n)}T00:00Z`));
  /** The next check at a fixed hour, today if it is still to come. */
  const nextAt = (time: string) => (new Date(at(0, time)).getTime() > now ? at(0, time) : at(1, time));

  /* ---------- People ---------- */
  const person = (id: string, name: string, email: string, color: EventColor, x: Partial<Contact> = {}): Contact => ({
    id, name, nickname: null, emails: [email], birthday: null, group: null, note: null, color, ...x,
  });
  const contacts: Contact[] = [
    person("con_omar", "Omar Haddad", "omar@northlight.example", "sky", { group: "Work", note: "Design lead. Prefers mornings." }),
    person("con_priya", "Priya Nair", "priya@northlight.example", "plum", { group: "Work", birthday: `1992-${d(12).slice(5)}` }),
    person("con_jonas", "Jonas Weber", "jonas@northlight.example", "moss", { group: "Work" }),
    person("con_lena", "Lena Fischer", "lena@post.example", "mint", { group: "Friends", nickname: "Len", note: "Coming to Kyoto." }),
    person("con_mum", "Grace Chen", "grace.chen@post.example", "rose", { group: "Family", nickname: "Mum", birthday: `1967-${d(23).slice(5)}` }),
    person("con_theo", "Theo Chen", "theo@post.example", "lilac", { group: "Family", nickname: "T", note: "My brother. Lives in Leeds." }),
    person("con_okafor", "Dr Ada Okafor", "desk@riversidephysio.example", "slate", { group: "Health" }),
    person("con_nadia", "Nadia Brooks", "nadia@brightside-movers.example", "sunflower", { group: "Flat move" }),
  ];

  /* ---------- Connections and calendars ---------- */
  const conn = (id: string, provider: string, x: Partial<Connection>): Connection => ({
    id, provider, account_label: "maya.chen@post.example", scopes: [], read_policy: "allow", write_policy: "ask",
    status: "ok", status_detail: null, last_used_at: ago(40), last_used_note: null, connected_at: ago(60 * 24 * 40), mcp_url: null, ...x,
  });
  const connections: Connection[] = [
    conn("cn_gcal", "google-calendar", { write_policy: "allow", last_used_at: ago(2), last_used_note: "Synced 3 calendars", scopes: ["calendar.events"] }),
    conn("cn_gmail", "gmail", { last_used_at: ago(38), last_used_note: "Read 4 emails about the move", scopes: ["mail.read", "mail.send"] }),
    conn("cn_todoist", "todoist", { last_used_at: ago(60 * 20), last_used_note: "Looked up the Family list", scopes: ["tasks.read", "tasks.write"] }),
    conn("cn_slack", "slack", {
      account_label: "Northlight", status: "needs_scope", scopes: ["channels.read"], last_used_at: ago(60 * 26),
      last_used_note: "Read 2 channels",
      status_detail: "Slack lets Tamba read messages but not post them. Posts stay as drafts until you allow it.",
    }),
    conn("cn_icloud", "icloud", {
      account_label: "Family", status: "expired", last_used_at: at(0, "07:12"), last_used_note: "Last successful sync",
      status_detail: "Apple signed Tamba out. Your family calendar is not updating.",
    }),
  ];
  const cal = (id: string, name: string, color: EventColor, x: Partial<Calendar>): Calendar => ({
    id, connection_id: null, kind: "builtin", account_label: "Tamba", name, color, visible: true, writable: true,
    ignore_alerts: false, last_synced_at: null, sync_error: null, ...x,
  });
  const google = { connection_id: "cn_gcal", kind: "google" as const, account_label: "maya.chen@post.example", last_synced_at: ago(2) };
  const calendars: Calendar[] = [
    cal("cal_personal", "Personal", "berry", {}),
    cal("cal_work", "Work", "sky", google),
    cal("cal_health", "Health", "sage", google),
    cal("cal_family", "Family", "plum", {
      connection_id: "cn_icloud", kind: "icloud", account_label: "iCloud", last_synced_at: at(0, "07:12"),
      sync_error: "Family has not synced since this morning. Reconnect iCloud to update it.",
    }),
    cal("cal_holidays", "Public holidays", "slate", { kind: "ics", account_label: "Subscribed", writable: false, last_synced_at: ago(200), ignore_alerts: true }),
  ];

  /* ---------- Events ---------- */
  const self: Attendee = { email: "maya@northlight.example", name: "Maya Chen", role: "guest", response: "yes", is_self: true };
  const guest = (id: string, response: Attendee["response"] = "yes", role: Attendee["role"] = "guest"): Attendee => {
    const c = contacts.find((x) => x.id === id)!;
    return { email: c.emails[0], name: c.name, role, response, is_self: false };
  };
  const push = (...mins: number[]): Reminder[] => mins.map((m, i) => ({ id: `r${i}`, channel: "push", minutes_before: m }));
  let n = 0;
  const ev = (calendar: string, title: string, day: number, from: string | null, to: string | number, x: Partial<EventRow> = {}): EventRow => ({
    id: `ev_${++n}`, calendar_id: calendar, title, notes: null, location: null, meeting_url: null, color: null,
    icon: iconFor(title), all_day: from === null,
    start_at: from ? at(day, from) : null,
    end_at: from ? at(day, to as string) : null,
    start_date: from ? null : d(day),
    end_date: from ? null : d(day + (to as number)),
    time_zone: tz, rrule: null, series_id: null, original_start: null, status: "confirmed", outcome: null,
    attendees: [], reminders: from ? push(10) : [], track_id: null, recommended: false, version: 1, deleted_at: null, exdates: [], ...x,
  });
  const monday = -((weekday + 6) % 7) - 21;
  const events: EventRow[] = [
    // Today
    ev("cal_work", "Call with Omar", 0, "11:00", "11:30", {
      id: "ev_omar", meeting_url: "https://meet.example/omar-maya", attendees: [guest("con_omar", "yes", "organiser"), self],
      notes: "Onboarding copy, then the September hiring plan.",
    }),
    ev("cal_personal", "Lunch with Priya", 0, "12:30", "13:30", { id: "ev_lunch", location: "Oak & Fig, Mill Lane", attendees: [guest("con_priya")] }),
    ev("cal_work", "Roadmap review", 0, "15:00", "16:00", {
      id: "ev_roadmap", meeting_url: "https://meet.example/roadmap", location: "Room Birch",
      attendees: [guest("con_jonas", "yes", "organiser"), guest("con_omar"), guest("con_priya", "maybe"), self],
      notes: "Bring the two open questions on pricing.",
    }),
    ev("cal_health", "Physio with Dr Okafor", 0, "15:30", "16:15", {
      id: "ev_physio", location: "Riverside Physio", attendees: [guest("con_okafor", "yes", "organiser"), self], reminders: push(60),
    }),
    ev("cal_personal", "Collect the new keys", 0, "18:00", "18:30", { id: "ev_keys", location: "Harbour Street 14", track_id: "trk_move", icon: "house" }),
    // Tomorrow and beyond
    ev("cal_work", "Hiring panel", workday(1), "10:30", "11:45", { attendees: [guest("con_jonas", "yes", "organiser"), self], meeting_url: "https://meet.example/panel" }),
    ev("cal_personal", "Call the energy supplier", 1, "13:00", "13:20", { track_id: "trk_move" }),
    ev("cal_personal", "Dinner with Lena", 1, "19:30", "21:30", { location: "Saffron Table", attendees: [guest("con_lena")] }),
    ev("cal_work", "Design crit", workday(2), "14:00", "15:00", { attendees: [guest("con_omar", "yes", "organiser"), guest("con_priya"), self], color: "plum" }),
    ev("cal_personal", "Measure the windows", 2, "17:30", "18:15", { location: "Harbour Street 14", track_id: "trk_move", icon: "house" }),
    ev("cal_work", "Customer interviews", workday(3), "09:30", "12:00", { notes: "Three people, 40 minutes each.", color: "mint", icon: "users" }),
    ev("cal_personal", "Haircut", 3, "17:00", "17:45", { location: "Number Nine" }),
    ev("cal_family", "Brunch at Theo’s", nextDay(0), "11:00", "13:30", { attendees: [guest("con_theo", "yes", "organiser"), self] }),
    ev("cal_personal", "Parkrun", nextDay(6), "09:00", "10:00", { location: "Victoria Park", color: "sage" }),
    ev("cal_work", "Team offsite", workday(5), null, 2, { location: "Lake House", color: "sunflower", icon: "suitcase" }),
    ev("cal_personal", "Home insurance runs out", 9, null, 1, { track_id: "trk_insurance", icon: "receipt", color: "rose" }),
    ev("cal_personal", "Moving day", 16, null, 1, { track_id: "trk_move", icon: "house" }),
    ev("cal_family", "Mum’s 60th", 23, "18:30", "22:30", { track_id: "trk_birthday", icon: "cake", attendees: [guest("con_theo"), self] }),
    ev("cal_work", "Quarter planning", workday(7), "13:00", "16:00", { attendees: [guest("con_jonas", "yes", "organiser"), self] }),
    ev("cal_personal", "Theatre: The Glass Hour", 10, "19:30", "22:00", { location: "Corn Exchange", icon: "music" }),
    ev("cal_health", "Blood test", 13, "08:20", "08:40", { location: "Mill Lane Surgery" }),
    ev("cal_personal", "Jazz in the park", nextDay(6) + 7, "16:00", "18:00", { recommended: true, status: "tentative", location: "Victoria Park", notes: "You saved two other gigs here last year." }),
    // Earlier
    ev("cal_work", "Pricing workshop", workday(-1), "13:30", "15:30", { outcome: "good", attendees: [guest("con_jonas"), self] }),
    ev("cal_personal", "Coffee with Lena", -2, "17:30", "18:15", { outcome: "great", location: "Little Pigeon" }),
    ev("cal_work", "Usability test", workday(-3), "10:00", "11:30", { outcome: "fine", icon: "users" }),
    ev("cal_personal", "Viewing: Harbour Street", -11, "17:30", "18:00", { outcome: "great", icon: "house" }),
    ev("cal_work", "Board update", workday(-5), "15:00", "16:00", {}),
    ev("cal_personal", "Dentist", -8, "08:30", "09:00", {}),
    ev("cal_personal", "Book club", -4, "19:00", "20:30", { status: "cancelled", icon: "book" }),
    // Repeats
    ev("cal_work", "Stand-up", monday, "09:30", "09:45", { id: "ev_standup", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", icon: "users", meeting_url: "https://meet.example/standup", reminders: push(5) }),
    ev("cal_work", "1:1 with Jonas", monday + 2, "16:30", "17:00", { id: "ev_jonas", rrule: "FREQ=WEEKLY;BYDAY=WE", attendees: [guest("con_jonas"), self] }),
    ev("cal_health", "Gym", monday + 1, "07:15", "08:15", { id: "ev_gym", rrule: "FREQ=WEEKLY;BYDAY=TU,TH", reminders: push(30) }),
    ev("cal_work", "Focus time", monday + 4, "10:00", "12:00", { id: "ev_focus", rrule: "FREQ=WEEKLY;BYDAY=FR", color: "sage", reminders: [], exdates: [`${d(0)}T10:00`] }),
    // In the bin
    ev("cal_personal", "Webinar: better meetings", 2, "12:00", "13:00", { deleted_at: ago(60 * 30), icon: "calendar" }),
  ];

  /* ---------- Tracks ---------- */
  const trk = (id: string, title: string, x: Partial<Track>): Track => ({
    id, title, brief: "", section: null, icon: "flag", color: "sage", state: "active", status_line: "", pinned: false, built_in: false,
    next_check_at: null, check_rule: null, rules: ["Ask before sending anything"], evidence: [], unread: 0, credits_this_week: 30,
    weekly_cap: 300, page_id: `pg_${id.slice(4)}`, created_at: ago(60 * 24 * 8), updated_at: ago(60 * 5), finished_at: null, deleted_at: null, ...x,
  });
  const tracks: Track[] = [
    trk("trk_log", "Calendar log", {
      icon: "calendar", color: "slate", pinned: true, built_in: true, rules: ["Only records changes", "Never edits your calendar"],
      status_line: "Notes every change to your calendar.", brief: "A running record of calendar changes, and a list of what is coming up.", credits_this_week: 0, updated_at: ago(70),
    }),
    trk("trk_move", "Move to Harbour Street", {
      icon: "house", color: "berry", section: "Home", state: "waiting_you", unread: 2, credits_this_week: 118, updated_at: ago(38),
      brief: "Find a mover for moving day, compare quotes, and switch the bills over.",
      status_line: "Brightside hasn’t replied in six days. A nudge is ready for you to read.",
      next_check_at: nextAt("18:00"), check_rule: "Every day at 18:00",
      rules: ["Ask before sending anything", "Keep quotes under £900", "Don’t book or pay"],
    }),
    trk("trk_kyoto", "Kyoto in spring", {
      icon: "airplane", color: "plum", section: "Travel", state: "active", unread: 1, credits_this_week: 64, updated_at: ago(60 * 3),
      brief: "Two weeks in Kyoto with Lena. Watch fares, keep a shortlist of places to stay.",
      status_line: "Watching fares. The lowest so far is £612 on Tuesday.",
      next_check_at: nextAt("20:00"), check_rule: "Twice a day", rules: ["Ask before sending anything", "Direct flights or one stop", "Don’t book or pay"],
    }),
    trk("trk_laptop", "Laptop warranty claim", {
      icon: "laptop", color: "sky", section: "Home", state: "waiting_others", credits_this_week: 22, updated_at: ago(60 * 22),
      brief: "Get the cracked hinge repaired under warranty.",
      status_line: "The repair centre has the laptop. They promised an update in three working days.",
      next_check_at: at(2, "09:00"), check_rule: "Every two days at 09:00",
    }),
    trk("trk_birthday", "Mum’s 60th", {
      icon: "cake", color: "rose", section: "Family", state: "waiting_you", credits_this_week: 41, updated_at: ago(60 * 7),
      brief: "Dinner for twelve, a cake, and a gift from Theo and me.",
      status_line: "The room is held. Tamba wants to add the cake order to the shared Family list.",
      next_check_at: at(3, "10:00"), check_rule: "Every Monday and Thursday",
    }),
    trk("trk_insurance", "Home insurance renewal", {
      icon: "shield", color: "sunflower", section: "Home", state: "active", credits_this_week: 18, updated_at: ago(60 * 28),
      brief: "The policy ends soon. Compare it with two others before it renews by itself.",
      status_line: "Comparing your renewal price with two other insurers.",
      next_check_at: at(1, "09:00"), check_rule: "Every day at 09:00", rules: ["Ask before sending anything", "Don’t book or pay"],
    }),
    trk("trk_trainers", "Return the blue trainers", {
      icon: "package", color: "mint", state: "suggested", page_id: null, next_check_at: null, credits_this_week: 0,
      brief: "You can send them back for a full refund until the window closes.", status_line: `The return window closes on ${short(5)}.`,
      evidence: [{ source: "Gmail", title: "Your order has arrived: Fjell Runner, blue", from: "Fjell Sports", at: at(-9, "10:14") }],
    }),
    trk("trk_reunion", "Reply about the school reunion", {
      icon: "envelope", color: "lilac", state: "suggested", page_id: null, next_check_at: null, credits_this_week: 0,
      brief: "Imran asked who is coming and hasn’t had your answer.", status_line: `He needs numbers by ${short(7)}.`,
      evidence: [{ source: "Gmail", title: "Ten years already? Reunion plans", from: "Imran Aziz", at: at(-4, "19:42") }],
    }),
    trk("trk_passport", "Passport renewal", {
      icon: "identification", color: "moss", state: "finished", finished_at: ago(60 * 24 * 6), credits_this_week: 0, status_line: "Done. The new passport arrived.",
      brief: "Renew before the Kyoto trip.", updated_at: ago(60 * 24 * 6),
    }),
  ];

  const pageBodies: Record<string, [string, ReturnType<typeof doc>]> = {
    trk_log: ["Calendar log", doc(
      h("What this is"), p("This page records what changes in your calendar and who changed it. It is here so you can see how a track works before you start your own."),
      h("Recent changes"), ul("**Call with Omar** moved from 10:30 to 11:00 by Omar", "**Book club** was cancelled by the organiser", "**Collect the new keys** was added by you"),
    )],
    trk_move: ["Move to Harbour Street", doc(
      h("Where things stand"),
      p(`Two of three quotes are in and both fit the budget. **Brightside Movers** asked for photos, got them on ${short(-6)}, and has been quiet since. Moving day is ${short(16)}.`),
      h("Quotes"),
      table(["Mover", "Price", "Insurance", "Free on the day", "Source"],
        ["Harbour & Sons", "£780", "Up to £20,000", "Yes", `Email, ${short(-7)}`],
        ["Two Lads, One Van", "£540", "Not included", "Morning only", `Email, ${short(-5)}`],
        ["Brightside Movers", "Waiting", "", "", `Asked ${short(-8)}`]),
      h("Next steps"),
      tasks(["Ask three movers for a quote", true, "Tamba"], ["Send photos to Brightside", true, "You"], ["Follow up with Brightside", false, "You"],
        [`Choose a mover by ${short(4)}`, false, "You"], ["Give notice on the old broadband", false, "Tamba"], ["Switch the energy account", false, "You"]),
      h("Ground rules"), ul("Ask before sending anything", "Keep quotes under £900", "Don’t book or pay"),
    )],
    trk_kyoto: ["Kyoto in spring", doc(
      h("Where things stand"), p("Fares have dropped twice this week. Lena can do any two weeks from 28 March. The guesthouse in Higashiyama is the favourite so far."),
      h("Flights"), table(["Route", "Leaves", "Price", "Stops", "Source"],
        ["LHR to KIX", "Tue 30 Mar", "£612", "1, Helsinki", "Fare check, today"], ["LHR to KIX", "Mon 29 Mar", "£655", "1, Doha", "Fare check, today"], ["LHR to HND", "Sun 28 Mar", "£840", "Direct", "Fare check, yesterday"]),
      h("Places to stay"), ul("**Higashiyama guesthouse**: £88 a night, garden, walk to the temples", "**Machiya near Nijo**: £120 a night, whole house", "**Station hotel**: £74 a night, small rooms"),
      h("Next steps"), tasks(["Watch fares until they drop below £600", false, "Tamba"], ["Agree dates with Lena", false, "You"], ["Check the passport is valid", true, "Tamba"]),
    )],
    trk_laptop: ["Laptop warranty claim", doc(
      h("Where things stand"), p(`The claim was accepted and the laptop arrived at the repair centre on ${short(-2)}. The reference is **RC-20418**.`),
      h("Next steps"), tasks(["Send proof of purchase", true, "You"], ["Post the laptop", true, "You"], ["Ask for a repair date", false, "Others"]),
    )],
    trk_birthday: ["Mum’s 60th", doc(
      h("Where things stand"), p("The upstairs room at Saffron Table is held for twelve people. Ten have said yes. The cake needs ordering at least two weeks ahead."),
      h("Guests"), ul("**Coming**: Theo, Aunt Lin, Uncle Ray, Lena and six others", "**Not answered**: cousin Mei, Mr Patel"),
      h("Next steps"), tasks(["Hold the room", true, "Tamba"], ["Order the cake", false, "You"], ["Choose a gift with Theo", false, "You"], ["Chase the last two replies", false, "Tamba"]),
    )],
    trk_insurance: ["Home insurance renewal", doc(
      h("Where things stand"), p(`Your policy renews by itself on ${short(9)} at **£312**, up from £268. The cover has to start at the new address.`),
      h("Comparison"), table(["Insurer", "Price a year", "Excess", "Source"], ["Current: Larkfield", "£312", "£150", "Renewal letter"], ["Oakmere", "£241", "£200", "Public quote page"], ["Tern Mutual", "£259", "£100", "Public quote page"]),
      h("Next steps"), tasks(["Compare three prices", true, "Tamba"], ["Choose an insurer", false, "You"], ["Tell Larkfield you are leaving", false, "Tamba"]),
    )],
    trk_passport: ["Passport renewal", doc(h("Finished"), p("The new passport arrived and is valid for ten years."), h("Next steps"), tasks(["Fill in the form", true, "You"], ["Track the delivery", true, "Tamba"]))],
  };
  const pages = Object.entries(pageBodies).map(([track_id, [title, body]]) => ({
    id: `pg_${track_id.slice(4)}`, track_id, title, body, version: 3, author: "assistant" as const, updated_at: tracks.find((t) => t.id === track_id)!.updated_at,
  }));
  const page_versions = pages.flatMap((pg) => {
    const content = (pg.body.content as { type: string }[]);
    return [
      { version: 1, body: { type: "doc", content: content.slice(0, 2) }, note: "First draft", created_at: ago(60 * 24 * 8) },
      { version: 2, body: { type: "doc", content: content.slice(0, 4) }, note: "Added what was found", created_at: ago(60 * 24 * 5) },
      { version: 3, body: pg.body, note: "Updated after the latest check", created_at: pg.updated_at },
    ].map((v) => ({ ...v, id: `${pg.id}_v${v.version}`, page_id: pg.id, author: "assistant" as const }));
  });

  /* ---------- Approvals ---------- */
  const approve = (id: string, args: ApprovalArgs, x: Omit<Partial<Approval>, "args">): Approval => ({
    id, run_id: `run_${id}`, track_id: null, tool: "", risk: "outreach", provider: "gmail", account_label: "maya.chen@post.example",
    title: "", args, args_hash: hashArgs(args), reason: "", read: [], consequence: "", widen: null, state: "waiting",
    created_at: ago(38), expires_at: ahead(60 * 71), decided_at: null, undo_until: null, decline_reason: null, result: null, ...x,
  });
  const tomorrowTen = { to_start: at(1, "09:15"), to_end: at(1, "10:00") };
  const approvals: Approval[] = [
    approve("apr_movers", {
      kind: "email", from: "maya.chen@post.example", to: "nadia@brightside-movers.example", to_name: "Nadia at Brightside Movers",
      subject: "Re: Quote for Harbour Street",
      body: `Hi Nadia,\n\nI sent the photos of the flat on ${short(-6)} and wanted to check they arrived. We move on ${short(16)} and would like to choose a mover by ${short(4)}.\n\nCould you send a rough price this week? Even a range would help.\n\nThanks,\nMaya`,
    }, {
      track_id: "trk_move", tool: "mail_send", title: "Send a nudge to Brightside Movers",
      reason: `They last wrote on ${short(-6)}. You asked for a nudge after five quiet days.`,
      read: ["4 emails in this thread", "The page for Move to Harbour Street"], consequence: "An email leaves your account",
      widen: { label: "Also send later nudges to Nadia in this track", recipients: ["nadia@brightside-movers.example"], max: 2, until: at(4, "18:00") },
    }),
    approve("apr_physio", {
      kind: "event_move", event_id: "ev_physio", title: "Physio with Dr Okafor", from_start: at(0, "15:30"), from_end: at(0, "16:15"), ...tomorrowTen,
      guests: ["desk@riversidephysio.example"], message: "Hi, something came up at work this afternoon. Could we do tomorrow at 09:15 instead? Thank you, Maya",
    }, {
      tool: "event_move", provider: "google-calendar", title: "Move physio to tomorrow at 09:15", created_at: ago(95), expires_at: at(0, "23:59"),
      reason: "It overlaps with Roadmap review at 15:30. Riverside has a free slot tomorrow morning.",
      read: ["Your calendar for today and tomorrow", "Riverside’s online booking page"], consequence: "Riverside Physio will be told",
    }),
    approve("apr_cake", {
      kind: "task", app: "Todoist", list: "Family", title: "Order Mum’s cake: lemon and elderflower, serves 12", due_date: d(8), notes: "Petal & Crumb needs two weeks’ notice. Ask for a nut-free kitchen.",
    }, {
      track_id: "trk_birthday", tool: "task_create", risk: "external", provider: "todoist", title: "Add the cake order to the Family list", created_at: ago(60 * 7),
      reason: "Theo also uses this list, so he can see it is being handled.", read: ["The page for Mum’s 60th", "Your Family list in Todoist"],
      consequence: "Theo will see it in Todoist", expires_at: ahead(60 * 50),
    }),
  ];

  /* ---------- Messages ---------- */
  let m = 0;
  const msg = (author: "user" | "assistant", minutesAgo: number, parts: (string | MessagePart)[], x: Partial<Message> = {}): Message => ({
    id: `msg_seed_${++m}`, track_id: null, event_id: null, reply_to: null, author,
    parts: parts.map((q) => (typeof q === "string" ? { type: "text", text: q } : q)),
    reaction: null, streaming: false, credits: author === "assistant" ? 12 : 0, created_at: ago(minutesAgo), ...x,
  });
  const messages: Message[] = [
    msg("user", 60 * 26, ["Collect the keys tomorrow at 6pm, and remind me an hour before"]),
    msg("assistant", 60 * 26 - 1, [
      "Done. That’s in your Personal calendar for 18:00, with a reminder at 17:00. I linked it to your move.",
      { type: "event", event_id: "ev_keys", title: "Collect the new keys" },
    ], { reaction: "heart" }),
    msg("user", 60 * 25, ["Can you keep an eye on fares to Kyoto? Under £600 would be great"]),
    msg("assistant", 60 * 25 - 1, [
      { type: "step", label: "Checked today’s fares on three sites", state: "done" },
      "On it. The lowest right now is £612, so you’re close. I’ll check twice a day and tell you when it drops below £600. I won’t book anything.",
      { type: "watcher", watcher_id: "wat_kyoto", title: "Kyoto flights under £600" },
    ]),
    msg("assistant", 95, [
      "Your physio overlaps with Roadmap review this afternoon. Riverside has 09:15 tomorrow free, so I drafted the change. Nothing moves until you say so.",
      { type: "approval", approval_id: "apr_physio", title: "Move physio to tomorrow at 09:15" },
    ]),
    // Track chats
    msg("assistant", 60 * 24 * 8, ["I’ve opened this track for the move. First I’ll ask three movers for quotes, then line them up so you can compare."], { track_id: "trk_move" }),
    msg("user", 60 * 24 * 7, ["If anyone goes quiet for five days, nudge them"], { track_id: "trk_move" }),
    msg("assistant", 60 * 24 * 7 - 1, ["Will do. I’ll draft it and let you read it first."], { track_id: "trk_move" }),
    msg("assistant", 38, [
      { type: "step", label: "Read 4 emails from Brightside Movers", state: "done" },
      "Six days without a reply from Brightside. Here’s a short nudge, ready to send.",
      { type: "approval", approval_id: "apr_movers", title: "Send a nudge to Brightside Movers" },
      { type: "suggestions", items: ["Make it friendlier", "Make it shorter", "Which quote is best?"] },
    ], { track_id: "trk_move" }),
    msg("assistant", 60 * 3, [
      { type: "step", label: "Checked fares on three sites", state: "done" }, "Down £18 since yesterday. Tuesday 30 March is the cheapest day to leave.",
      { type: "suggestions", items: ["Draft a message to Lena", "Add the dates to my calendar"] },
    ], { track_id: "trk_kyoto" }),
    msg("assistant", 60 * 22, ["The repair centre confirmed they have the laptop. I’ll ask for a date if they’re quiet for three working days."], { track_id: "trk_laptop" }),
    msg("assistant", 60 * 7, [
      "The bakery needs two weeks’ notice. Shall I put the order on the list you share with Theo?",
      { type: "approval", approval_id: "apr_cake", title: "Add the cake order to the Family list" },
    ], { track_id: "trk_birthday" }),
    msg("assistant", 60 * 28, ["Two insurers are cheaper than your renewal. Oakmere is £71 less but has a higher excess.", { type: "suggestions", items: ["Explain the excess", "Which one would you pick?"] }], { track_id: "trk_insurance" }),
    msg("assistant", 70, ["Omar moved **Call with Omar** from 10:30 to 11:00. It doesn’t clash with anything."], { track_id: "trk_log" }),
  ];

  /* ---------- Watchers ---------- */
  const hist = (vals: number[], stepMin: number) => vals.map((value, i) => ({ at: ago((vals.length - 1 - i) * stepMin + 180), value }));
  const wat = (id: string, x: Partial<Watcher> & Pick<Watcher, "title" | "condition" | "source" | "icon">): Watcher => ({
    id, track_id: null, every_minutes: 720, state: "on", last_result: null, history: [], target: null, unit: null, last_run_at: ago(180),
    next_run_at: nextAt("20:00"), expires_at: at(40, "00:00"), error: null, ...x,
  });
  const watchers: Watcher[] = [
    wat("wat_kyoto", {
      title: "Kyoto flights under £600", condition: "Any return fare from London to Kansai under £600, leaving 28 March to 4 April", source: "Three fare comparison sites",
      icon: "airplane", track_id: "trk_kyoto", last_result: { value: "£612", note: "Leaves Tuesday 30 March, one stop" }, history: hist([742, 731, 738, 702, 688, 690, 655, 648, 630, 612], 720), target: 600, unit: "£",
    }),
    wat("wat_tickets", {
      title: "Tickets for Hana Mori", condition: "Tickets go on sale for the Roundhouse show", source: "The venue’s events page", icon: "ticket", every_minutes: 60,
      last_result: { value: "Not on sale yet", note: "The page still says “announced soon”" }, last_run_at: ago(24), next_run_at: ahead(36),
    }),
    wat("wat_desk", {
      title: "Oak desk, second-hand", condition: "An oak desk under £150 within 10 miles", source: "Two local marketplaces", icon: "tag", state: "matched", every_minutes: 240,
      last_result: { value: "£120", note: "Solid oak, 140 cm wide, 4 miles away" }, history: hist([210, 185, 185, 160, 120], 1440), target: 150, unit: "£", last_run_at: ago(210), next_run_at: null,
    }),
    wat("wat_ferry", {
      title: "Ferry times for the offsite", condition: "The winter timetable changes", source: "The ferry company’s website", icon: "boat", state: "failing", every_minutes: 1440,
      last_result: { value: "No change", note: "Seen two days ago" }, last_run_at: ago(95), next_run_at: nextAt("18:00"), error: "The ferry website did not respond. Tamba will try again at 18:00.",
    }),
  ];

  /* ---------- Memory ---------- */
  const fact = (id: string, kind: Memory["kind"], subject: string, text: string, source_kind: Memory["source_kind"], source_label: string, confirmed = true, days = 5): Memory => ({
    id, kind, subject, fact: text, source_kind, source_label, confirmed, updated_at: ago(60 * 24 * days),
  });
  const memory: Memory[] = [
    fact("mem_1", "me", "You", "Works at Northlight as a product manager", "mail", "Email signature, last month"),
    fact("mem_2", "me", "You", "Prefers meetings after 10:00", "calendar", "Your calendar over the past three months"),
    fact("mem_3", "me", "You", "Vegetarian, and doesn’t like mushrooms", "chat", "You said this in chat", true, 20),
    fact("mem_4", "me", "You", "Moving to Harbour Street 14", "track", "Track: Move to Harbour Street", true, 8),
    fact("mem_5", "person", "Grace Chen", "Turns 60 this year", "calendar", "A yearly event in Family"),
    fact("mem_6", "person", "Grace Chen", "Likes lemon cake and gardening", "chat", "You said this in chat", true, 7),
    fact("mem_7", "person", "Lena Fischer", "Allergic to nuts", "chat", "You said this in chat", true, 30),
    fact("mem_8", "person", "Lena Fischer", "May have changed jobs in the autumn", "mail", "Email: “New desk, new me”", false, 2),
    fact("mem_9", "person", "Omar Haddad", "Usually replies before noon", "mail", "62 emails over six months"),
    fact("mem_10", "place", "Riverside Physio", "Opens at 08:00. Closed on Wednesdays", "track", "Their website"),
    fact("mem_11", "place", "Harbour Street 14", "Second floor, no lift", "mail", "Email from the letting agent", true, 9),
    fact("mem_12", "thing", "Laptop", "Bought 14 months ago, two-year warranty", "mail", "Order confirmation", true, 12),
  ];

  const usageDays = [212, 340, 180, 95, 260, 410, 155];
  return {
    version: VERSION, seeded_on: today, touched: false, flags: {},
    tables: {
      account: [{
        id: "acc_maya", email: "maya.chen@post.example", name: "Maya Chen", call_me: "Maya", phone: null, phone_verified: false, time_zone: tz, week_start: 1, hour_24: true,
        units: "metric", plan: "free", assistant_name: "Tamba", personality: "warm", animate_assistant: true, working_hours: { start: "09:00", end: "18:00" },
        default_calendar_id: "cal_personal", notifications: { browser: false, morning_summary: true, evening_summary: false }, personalisation: true, onboarded_at: null,
      }],
      connections, calendars, events, tracks, pages, page_versions, approvals, messages, watchers, memory, contacts,
      todos: ([
        ["Send Jonas the pricing notes", 0, null, false], ["Renew the parking permit", 2, null, false], ["Pack the winter coats", 5, "trk_move", false],
        ["Buy a card for Mum", 20, "trk_birthday", false], ["Water Theo’s plants", 0, null, true], ["Ask about the bike shed", null, "trk_move", false],
      ] as const).map(([title, due, track_id, done], i) => ({
        id: `todo_${i}`, parent_id: null, track_id, title, due_date: due === null ? null : d(due), rrule: null, done_at: done ? ago(120) : null, created_at: ago(2000 - i),
      })),
      someday: [
        { id: "som_1", title: "Learn to make ramen from scratch", note: "Lena has the good book.", icon: "fork", bring_back: "On a quiet weekend", created_at: ago(60 * 24 * 30) },
        { id: "som_2", title: "See the northern lights", note: null, icon: "star", bring_back: "In September, when trips are cheaper to plan", created_at: ago(60 * 24 * 60) },
        { id: "som_3", title: "Pottery class with Mum", note: "She mentioned it twice.", icon: "palette", bring_back: "After her birthday", created_at: ago(60 * 24 * 12) },
        { id: "som_4", title: "Cycle the coast path", note: null, icon: "bike", bring_back: "When the forecast is dry for three days", created_at: ago(60 * 24 * 90) },
      ],
      booking_links: [
        { id: "bl_1", slug: "maya-coffee", title: "Coffee chat", description: "A short, friendly call. No preparation needed.", location: "Video call", minutes: 30, hours: { mon: [["10:00", "12:00"]], tue: [["10:00", "12:00"], ["14:00", "16:00"]], wed: [["14:00", "17:00"]], thu: [["10:00", "12:00"]], fri: [["10:00", "12:00"]], sat: [], sun: [] }, buffer_minutes: 10, notice_minutes: 720, target_calendar: "cal_work", color: "berry", active: true, upcoming: 1 },
        { id: "bl_2", slug: "maya-interview", title: "Customer interview", description: "Forty-five minutes about how you plan your week. We’ll send a thank-you voucher.", location: "Video call", minutes: 45, hours: { mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]], thu: [["09:00", "17:00"]], fri: [], sat: [], sun: [] }, buffer_minutes: 15, notice_minutes: 1440, target_calendar: "cal_work", color: "sage", active: true, upcoming: 0 },
        { id: "bl_3", slug: "maya-mentoring", title: "Mentoring hour", description: "For people new to product work.", location: "Oak & Fig, Mill Lane", minutes: 60, hours: { mon: [], tue: [], wed: [], thu: [["17:00", "19:00"]], fri: [], sat: [["10:00", "13:00"]], sun: [] }, buffer_minutes: 0, notice_minutes: 2880, target_calendar: "cal_personal", color: "plum", active: false, upcoming: 0 },
      ],
      bookings: [],
      ledger: ([
        ["Read 4 emails from Brightside Movers", "mail_read", "trk_move", 38, 14], ["Updated the page", "page_update", "trk_move", 37, 22], ["Drafted a nudge to Brightside Movers", "mail_draft", "trk_move", 36, 18],
        ["Checked today and tomorrow for a free slot", "event_search", null, 96, 11], ["Checked fares on three sites", "web_read", "trk_kyoto", 180, 26], ["Updated the page", "page_update", "trk_kyoto", 179, 16],
        ["Looked up the Family list in Todoist", "task_read", "trk_birthday", 421, 9], ["Found two cheaper insurers", "web_read", "trk_insurance", 60 * 28, 31], ["Checked the repair status", "mail_read", "trk_laptop", 60 * 22, 8],
      ] as const).map(([summary, tool, track_id, min, credits], i) => ({
        id: `led_seed_${i}`, track_id, approval_id: null, actor: "assistant" as const, tool, summary, credits, undoable: false, undone_at: null, created_at: ago(min), undo: [],
      })).concat(usageDays.slice(1).map((credits, i) => ({
        id: `led_day_${i}`, track_id: null as never, approval_id: null, actor: "assistant" as const, tool: "daily_total" as never, summary: "Earlier work" as never, credits: credits as never, undoable: false, undone_at: null, created_at: at(-(i + 1), "12:00"), undo: [],
      }))),
      grants: [],
    },
  };
}
