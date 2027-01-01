# Tamba AI

**A calendar with an assistant that follows things through until they are done.**

Tamba keeps your calendar, chases replies, watches prices, and asks before anything goes out in your name. This repository is the **frontend demo**. It runs on sample data in your browser, so there is no account, server or API key to set up.

**[Open the live demo](https://tamba-ai.vercel.app)**

![Home: decisions waiting, tracks under way and today's schedule](docs/images/home.webp)

## Run it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
git clone https://github.com/Ontiktech/tamba-ai.git
cd tamba-ai/web
npm install
npm run dev
```

Open **http://localhost:3000**. You look around as Maya Chen, an invented person. Your changes stay in your browser, and **Settings → Demo → Reset demo** undoes them all.

### Five things to try

1. **Calendar:** drag across an empty stretch, type a name, press Enter. Move it, then press `Ctrl+Z`.
2. **Chat:** write “Lunch with Theo tomorrow at 13:00 and invite him”.
3. **Review:** edit the email to Brightside Movers, send it, then look at its track.
4. **Apps:** sign in again to iCloud and watch the calendar warning disappear.
5. **Booking:** open `/book/maya-coffee` and book a time as a visitor.

## Features

### Home
Your day on one screen: what needs a decision, what Tamba is working on, your to-dos, and today's schedule with free time and clashes marked. The box at the top takes questions, events and tasks.

### Calendar
![Calendar, week view](docs/images/calendar.webp)

- **Views:** day, three days, week, month and agenda.
- **By hand, always free:** drag to add, move or stretch events.
- **Plain words:** type “Swim tomorrow at 07:00 for 30 min” and it fills in the rest.
- **Full form:** repeats, guests, place, video link, several reminders, colour and notes. Unfinished drafts are kept.
- **Repeating events:** change one day, the following ones, or all.
- **Clash warnings**, a **30-day bin**, and undo on every change.
- **On each event:** its own chat thread, and a “How did it go?” mark afterwards.
- **Extras:** hide calendars, follow public ones, look back at your week, share a month as text.

| Add in plain words | On a phone |
|---|---|
| ![Adding an event in plain words](docs/images/quick-add.webp) | <img src="docs/images/phone-calendar.webp" alt="Agenda on a phone" width="220"> |

### Chat
![Chat: an event added and an invitation waiting for approval](docs/images/chat.webp)

Ask from any screen. Tamba adds and moves events, finds free time, makes to-dos, drafts emails and Slack posts, and starts tracks and watchers. Answers arrive as cards you can act on. If a date is unclear, it asks. You can also attach a picture, reply to a message, copy it or add a heart.

### Review: nothing goes out without you
![Review: an email waiting for approval](docs/images/review.webp)

Emails, posts, shared tasks and changes that affect guests wait here. You see exactly what will be sent, why, and what Tamba read. Edit it, approve it, or say no with a reason. You have ten seconds to stop it after approving, and old requests expire by themselves.

### Tracks: things that take more than one step
![A track with its page, checklist and chat](docs/images/track.webp)

A track is one thing Tamba follows to the end, such as a house move or a renewal. Each has an editable page with tables and checklists, earlier versions to compare, its own chat, a list of everything Tamba did, and the time of the next check. Pause, finish or bin it at any time. Tamba also suggests tracks, and shows what it saw.

### And the rest

| | |
|---|---|
| **Watchers** look at a price or page on a schedule and tell you when it changes. They show the source, last value and next check, and never buy. | ![Watchers](docs/images/watchers.webp) |
| **Memory** lists every fact Tamba knows and where it came from. Correct it, delete it, or switch memory off. | ![Memory](docs/images/memory.webp) |
| **People** keeps names, nicknames and groups, so “lunch with Theo” finds the right Theo. | ![People](docs/images/people.webp) |
| **Someday** holds plans without a date until you have room for them. | ![Someday](docs/images/someday.webp) |
| **Apps** has over 40 to connect, with separate reading and writing permissions, clear repair steps, and your own MCP server. | ![Apps](docs/images/apps.webp) |
| **Booking links** have their own hours, gaps and notice period. | ![Booking links](docs/images/booking-links.webp) |
| **Public booking page:** visitors pick a time in their own zone, then move or cancel it. They never see your events. | ![Public booking page](docs/images/booking-page.webp) |
| **Usage** shows what each piece of work cost in credits. | ![Usage](docs/images/usage.webp) |
| **Personality:** six ways for Tamba to talk. Time zone, clock, working hours, theme and notifications are in Settings too. | ![Personality](docs/images/personality.webp) |
| **Welcome steps** connect a calendar, and explain exactly what reading mail means before you choose. | ![Welcome](docs/images/welcome.webp) |

### Everywhere
- **Tamba reacts:** he listens, thinks, talks, celebrates and sleeps along with what is really happening. You can switch his movement off.
- **Light and dark themes**, on desktop, tablet and phone.
- **Keyboard first:** `Ctrl+K` search, `C` new event, `Ctrl+Z` undo, `?` all shortcuts. Events can be moved without a mouse.

| Dark theme | Phone | Phone |
|---|---|---|
| <img src="docs/images/dark.webp" alt="Home in the dark theme" width="560"> | <img src="docs/images/phone-home.webp" alt="Home on a phone" width="170"> | <img src="docs/images/phone-track.webp" alt="A track on a phone" width="170"> |

## What is simulated

| Part | In this demo |
|---|---|
| Assistant | Follows rules, not an AI model. It says so when it doesn't understand |
| Sign-in and apps | No real account or app is ever contacted |
| Voice and phone reminders | Shown, but they don't listen or call |
| Units and daily summaries | Saved, but not used yet |
| Plans | Example allowances, no prices |

## For developers

**Built with** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, ReUI Event Calendar, TanStack Query, Zod, Tiptap, Motion and Mock Service Worker.

```
web/
  src/app/         routes
  src/features/    one folder per screen or area
  src/components/  shared parts, calendar and the mascot
  src/contracts/   what the app and any backend agree on
  src/lib/         API client, time, parsing
  src/mocks/       demo server, sample data, simulated assistant
  docs/BACKEND.md  how to connect a real backend
```

| Command (in `web/`) | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build, then serve it |
| `npm run types`, `npm run lint`, `npm test` | Type check, lint, unit tests |
| `npm run test:e2e` | Browser and accessibility tests, needs Chrome |
| `npm run stub:build`, `npm run stub:test` | Proves the app runs on a different backend |

**Connecting a backend:** screens only talk to an HTTP API, so you answer the same requests and set `NEXT_PUBLIC_API_URL`. [BACKEND.md](web/docs/BACKEND.md) lists every endpoint.

**Deploying:** import the repository on [Vercel](https://vercel.com/new) and set **Root Directory** to `web`. No environment variables are needed for the demo. To deploy from your computer instead, run `npx vercel --prod` in `web/`.

## Credits

[ReUI](https://reui.io), [shadcn/ui](https://ui.shadcn.com) and [Phosphor Icons](https://phosphoricons.com) (MIT). Fredoka and Figtree fonts (Open Font License). App logos belong to their owners and only name the apps.
