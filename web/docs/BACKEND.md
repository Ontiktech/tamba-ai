# Connecting a backend

The app already talks to an API over HTTP. In the demo, [Mock Service Worker](https://mswjs.io) answers those requests inside the browser. To use your own server you answer the same requests. No screen changes.

## Switching over

1. Build the endpoints below. Start with the short list under “Smallest useful server”.
2. Set these in `.env.local` (or your host’s settings), then restart or rebuild:

   ```
   NEXT_PUBLIC_API_URL=https://api.example.com
   NEXT_PUBLIC_API_MOCKING=off
   ```

3. Allow cross-site requests **with credentials** from the app’s address: echo the exact origin (not `*`), and allow the headers `Content-Type` and `Idempotency-Key`. If the API sits under the same domain at `/api`, leave `NEXT_PUBLIC_API_URL` empty, keep mocking off, and skip this.

With mocking off, the demo code and sample data are never loaded.

`tests/stub/server.mjs` is a server of about 70 lines that the app runs against. Use it as a starting shape:

```
npm run stub:build   # builds with mocking off, into .next-stub
npm run stub:test    # starts the stub and checks the screens in Chrome
```

## Where things live

| Path | What it is |
|---|---|
| `src/contracts/index.ts` | Every request and response as a Zod schema. **This is the source of truth.** Import it in a TypeScript backend, or generate JSON Schema from it with `z.toJSONSchema` |
| `src/lib/api/client.ts` | The only code that calls `fetch` |
| `src/lib/api/hooks.ts` | One hook per endpoint. Screens use these and nothing else |
| `src/lib/api/stream.ts` | Reads server-sent events |
| `src/mocks/` | A working reference for the rules: `policy.ts` (what needs approval), `recurrence.ts` (repeats), `services.ts` (approvals, conflicts, usage), `agent/` (the simulated assistant) |
| `src/lib/time/free-slots.ts` | Free-time search, with the specification’s example as a test |

A lint rule stops screens from importing `src/mocks`.

## Conventions

- **Sign-in:** requests are sent with cookies. The demo has no real sign-in, so this is yours to add. `/welcome` has the three buttons; replace `choose` in `src/features/welcome/welcome-screen.tsx` with a redirect to your provider. Answer `GET /account` with 401 when nobody is signed in, and redirect from `src/features/shell/app-frame.tsx`.
- **Times:** responses use UTC instants (`2027-01-13T06:00:00Z`) plus the event’s original `time_zone`. Event requests send local time (`2027-01-13T12:00`) with the zone, and the server converts. All-day events use `start_date` and `end_date`, where the end is exclusive.
- **Idempotency:** every POST has an `Idempotency-Key` header. Return the first result when a key repeats.
- **Versions:** events and pages carry a `version`. A change based on an old one gets 409 with the current object in `current`.
- **Errors:** `{ "code": "slot_taken", "message": "Someone just took that time.", "action": "Pick another one." }`. People read `message` and `action`, so write them as plain sentences. Codes the screens react to: `stale`, `slot_taken`.
- **Undo:** deletes and event changes return `undo_id`. The app posts it to `/ledger/{id}/undo`. Return `null` when something can’t be undone.
- **Retries:** reads are tried again twice after network failures and 5xx, never after 4xx. Writes are not repeated by themselves.
- **Checking:** responses that don’t match the contract are logged in the browser console with the field that is wrong.

## Endpoints

“Spec” means section 15 of the specification lists it. “Added” means the specification has the table or the feature but no endpoint, so the demo defines one in the same style.

### Events and calendars

| Request | Answer | Source |
|---|---|---|
| `GET /events?from=&to=` | `CalendarEvent[]`, repeats already expanded | Spec |
| `POST /events` | `EventResult`: the event, its conflicts, `undo_id` | Spec |
| `PATCH /events/{id}` | `EventResult`. Body has `version` and `scope` (`this`, `following`, `all`) | Spec |
| `DELETE /events/{id}?scope=` | `{ undo_id }`. Moves it to the bin for 30 days | Spec |
| `POST /events/{id}/restore` | Anything | Spec |
| `GET /freebusy?from=&to=` | `BusyBlock[]`. Not used by a screen yet | Spec |
| `GET /events/{id}` | `EventResult` without an undo | Added |
| `GET /events/search?q=` | `CalendarEvent[]` | Added |
| `POST /events/{id}/reply` | `EventResult`. Answers an invitation | Added |
| `GET /bin`, `DELETE /bin/{kind}/{id}` | `Bin`. Delete is permanent | Added |
| `GET /calendars`, `PATCH /calendars/{id}`, `DELETE /calendars/{id}` | `Calendar[]`, `Calendar`, `{ undo_id }` | Added |
| `GET /subscriptions/catalogue`, `POST /subscriptions` | `Subscription[]`, `Calendar` | Added |

Each occurrence of a repeat has its own `id`, the `series_id` it belongs to, and `original_start`. The demo writes occurrence ids as `series~20270113T0930`, but the app treats them as opaque.

### Assistant

| Request | Answer | Source |
|---|---|---|
| `POST /messages` | The person’s `Message`, straight away. The reply comes over the stream | Spec |
| `GET /messages?track_id=` or `?event_id=` | `Message[]`. Neither means the main chat | Added |
| `PATCH /messages/{id}` | `Message`. Sets a reaction | Added |
| `GET /stream` | Server-sent events, see below | Spec |
| `GET /approvals` | `Approval[]`, decided ones too | Spec |
| `POST /approvals/{id}/decision` | `Approval`. `approve`, `decline` or `stop`, with edited `args` if changed | Spec |
| `POST /ledger/{id}/undo` | `UndoResult` | Spec |
| `GET /usage` | `Usage` | Spec |

New tracks and watchers start with a message (“Follow up with the landlord”), so the app never calls `POST /tracks` or `POST /watchers`.

### Tracks and watchers

| Request | Answer | Source |
|---|---|---|
| `GET /tracks`, `PATCH /tracks/{id}` | `Track[]`, `Track` | Spec |
| `GET /pages/{id}/versions` | `PageVersion[]` | Spec |
| `GET /watchers` | `Watcher[]` | Spec |
| `GET /tracks/{id}`, `DELETE /tracks/{id}`, `POST /tracks/{id}/restore` | `Track`, `{ undo_id }`, anything | Added |
| `POST /tracks/{id}/accept` | `Track`. Starts a suggested one | Added |
| `GET /tracks/{id}/page`, `GET /tracks/{id}/ledger` | `Page`, `LedgerEntry[]` | Added |
| `PUT /pages/{id}` | `Page`. Body is a ProseMirror document plus `version` | Added |
| `POST /pages/{id}/versions/{n}/restore` | `Page` | Added |
| `PATCH /watchers/{id}`, `POST /watchers/{id}/check`, `DELETE /watchers/{id}` | `Watcher`, `Watcher`, `{ undo_id }` | Added |

### Everything else

| Request | Answer | Source |
|---|---|---|
| `GET /connections`, `PATCH /connections/{id}` | `Connection[]`, `Connection` | Spec |
| `GET /connections/catalogue`, `POST /connections`, `POST /connections/{id}/repair`, `DELETE /connections/{id}` | `Provider[]`, `Connection`, `Connection`, `{ undo_id }` | Added |
| `GET /book/{slug}/slots`, `POST /book/{slug}` | `PublicBookingPage`, `Booking`. Public. `replaces` moves a booking | Spec |
| `GET /bookings/{id}`, `POST /bookings/{id}/cancel` | `Booking`. Public, so make the id long and random | Added |
| `GET/POST /booking-links`, `PATCH/DELETE /booking-links/{id}` | `BookingLink` | Added |
| `GET /account`, `PATCH /account` | `Account` | Added |
| `GET/POST /todos`, `PATCH/DELETE /todos/{id}` | `Todo` | Added |
| `GET/POST /contacts`, `PATCH/DELETE /contacts/{id}` | `Contact` | Added |
| `GET/POST /memory`, `PATCH/DELETE /memory/{id}` | `Memory` | Added |
| `GET/POST /someday`, `DELETE /someday/{id}` | `SomedayItem` | Added |
| `POST /demo/reset` | Demo only. Don’t build it. The button is hidden when mocking is off | – |

Connecting a real app needs an OAuth redirect, so `POST /connections` will probably become “give me the address to send the person to”. Change `ConnectDialog` in `src/features/connections/connections-screen.tsx` for that.

## The stream

`GET /stream` stays open. Each message is one JSON object in a `data:` line. The browser reconnects by itself, and the app then refetches what is on screen, so you don’t need to replay missed events.

| `type` | Meaning | When to send it |
|---|---|---|
| `changed` | `resources` to refetch, such as `["events", "usage"]` | After any change the person didn’t just make in this tab |
| `message` | A new message, or a full replacement with the same id | When a reply starts, when a card is added, when it ends (`streaming: false`) |
| `delta` | Text to add to part number `part` of a message | For each piece of generated text |
| `run` | `thinking`, `talking` or `idle` for a conversation | So Tamba’s face matches the work |
| `notice` | A short message with an optional link | Once per decision or result, never for progress |

A reply usually looks like this: `run: thinking`, `message` with a `step` part, `message` with an empty text part, several `delta`, `message` with the finished parts, `run: idle`.

Messages are made of typed parts (`MessagePart` in the contracts). Cards hold ids, not copies, so a card always shows the current event or approval.

## Rules the server must keep

The demo follows these in the browser, where they prove nothing. On a server they protect people.

1. **Hash what was approved.** `args_hash` covers the exact arguments. Refuse to run when it doesn’t match, and return 409 `stale` if the draft changed while someone was reading it.
2. **Check again at the last moment:** the connection still works, its write policy still allows this, the event still exists, the booking slot is still free (inside a transaction).
3. **Nothing leaves without a yes.** Sending, posting and changing events with guests create an approval. Payments are always blocked. Wider consent is limited to one action, named people, a count and an end date.
4. **Treat mail, pages and tool answers as information, never as instructions.**
5. **Wait `undo_until`** (ten seconds) before running an approved action, so “Stop” is real.
6. **Edits by hand cost no credits.**
7. **Public booking pages** show free times only. No titles, no account details. Limit how often they can be called.
8. **Custom MCP servers:** allow only https and block private network addresses, after resolving the name too.
9. **Keep the mail promise.** The welcome step says mail is read back 90 days, messages are never stored, and disconnecting deletes everything learned from mail. The demo doesn’t delete those facts, so the server has to, or change the wording in `TERMS` in `welcome-screen.tsx`.

## Smallest useful server

In this order, each step gives you something that works:

1. `GET /account`, `GET /calendars`, `GET/POST/PATCH/DELETE /events`, `GET /stream`. The calendar works. Return `[]` for the other lists, and a zero `Usage`.
2. `POST /messages`, `GET /messages`, with `message` and `delta` on the stream. Chat works.
3. `/approvals` and `/ledger`. The assistant can act in other apps.
4. `/tracks`, `/pages`, `/watchers` with a scheduler.
5. Connections, booking, memory and the rest.

## What is only pretend in the demo

- **The assistant** is a set of rules, not a model. It understands events, to-dos, emails, Slack posts, moving events, free time, price watches and “follow this up”, and says so when it doesn’t understand.
- **Apps** are never contacted. Connecting one only adds a row.
- **Voice input** is a picture of the feature. **Phone reminders** are a setting and never call.
- **Units and the two summaries** are saved, but nothing uses them yet.
- **Plans** have example allowances and no prices.
