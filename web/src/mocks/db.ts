/**
 * The demo's stand-in for a server database. Rows live in memory and are saved
 * to this browser's localStorage, so changes survive a refresh.
 */
import type {
  Account, Approval, Booking, BookingLink, Calendar, Connection, Contact, LedgerEntry, Memory, Message,
  Page, PageVersion, Resource, SomedayItem, StreamEvent, Todo, Track, Watcher,
} from "@/contracts";
import type { Grant } from "./policy";
import type { EventRow } from "./recurrence";

export interface Tables {
  account: Account;
  connections: Connection;
  calendars: Calendar;
  events: EventRow;
  todos: Todo;
  tracks: Track;
  pages: Page;
  page_versions: PageVersion & { id: string };
  approvals: Approval;
  messages: Message;
  watchers: Watcher;
  someday: SomedayItem;
  memory: Memory;
  contacts: Contact;
  booking_links: BookingLink;
  bookings: Booking & { event_id: string };
  ledger: LedgerEntry & { undo: Change[] };
  grants: Grant;
}
export type TableName = keyof Tables;

interface Change {
  table: TableName;
  id: string;
  before: unknown;
}

export interface Snapshot {
  version: number;
  seeded_on: string;
  touched: boolean;
  flags: Record<string, boolean>;
  tables: { [K in TableName]: Tables[K][] };
}

const KEY = "tamba-demo";
export const VERSION = 2;

const RESOURCES: Record<TableName, Resource[]> = {
  account: ["account"], connections: ["connections"], calendars: ["calendars", "events"], events: ["events", "bin"],
  todos: ["todos"], tracks: ["tracks", "bin"], pages: ["pages"], page_versions: ["pages"], approvals: ["approvals"],
  messages: ["messages"], watchers: ["watchers"], someday: ["someday"], memory: ["memory"], contacts: ["contacts"],
  booking_links: ["booking"], bookings: ["booking"], ledger: ["ledger", "usage"], grants: [],
};

export const uid = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
export const nowIso = () => new Date().toISOString();

type Listener = (e: StreamEvent) => void;

class Database {
  private data!: Snapshot;
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  init(seed: () => Snapshot, today: string) {
    let stored: Snapshot | null = null;
    try {
      stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Snapshot | null;
    } catch {
      stored = null;
    }
    // An untouched demo is refreshed every day, so its dates stay current
    const usable = stored?.version === VERSION && (stored.touched || stored.seeded_on === today);
    this.data = usable ? stored! : seed();
    // Leaving the page straight after a change must not lose it
    addEventListener("pagehide", () => this.saveTimer && this.save(true));
  }

  reset(seed: () => Snapshot) {
    this.data = seed();
    this.save(true);
  }

  all<K extends TableName>(t: K): Tables[K][] {
    return this.data.tables[t];
  }
  get<K extends TableName>(t: K, id: string): Tables[K] | undefined {
    return this.data.tables[t].find((r) => r.id === id) as Tables[K] | undefined;
  }
  get account(): Account {
    return this.data.tables.account[0];
  }
  flag(name: string): boolean {
    return this.data.flags[name] ?? false;
  }
  setFlag(name: string, v = true) {
    this.data.flags[name] = v;
    this.save();
  }

  /** Write one row without recording it for undo. */
  write<K extends TableName>(t: K, row: Tables[K], announce = true) {
    const rows = this.data.tables[t] as Tables[K][];
    const i = rows.findIndex((r) => r.id === row.id);
    if (i < 0) rows.push(row);
    else rows[i] = row;
    this.data.touched = true;
    this.save();
    if (announce && RESOURCES[t].length) this.emit({ type: "changed", resources: RESOURCES[t] });
  }

  erase(t: TableName, id: string) {
    const tables = this.data.tables as unknown as Record<TableName, { id: string }[]>;
    tables[t] = tables[t].filter((r) => r.id !== id);
    this.data.touched = true;
    this.save();
    this.emit({ type: "changed", resources: RESOURCES[t] });
  }

  /** Group writes into one recorded action that can be undone. */
  act(
    meta: Pick<LedgerEntry, "tool" | "summary" | "actor"> & Partial<Pick<LedgerEntry, "track_id" | "approval_id" | "credits" | "undoable">>,
    fn: (tx: { put: <K extends TableName>(t: K, row: Tables[K]) => void; remove: (t: TableName, id: string) => void }) => void,
  ): LedgerEntry {
    const undo: Change[] = [];
    const remember = (table: TableName, id: string) => {
      if (undo.some((c) => c.table === table && c.id === id)) return;
      const before = this.get(table, id);
      undo.push({ table, id, before: before ? structuredClone(before) : null });
    };
    fn({
      put: (t, row) => {
        remember(t, row.id);
        this.write(t, row);
      },
      remove: (t, id) => {
        remember(t, id);
        this.erase(t, id);
      },
    });
    const entry = {
      id: uid("led"), track_id: null, approval_id: null, credits: 0, undoable: true,
      undone_at: null, created_at: nowIso(), ...meta, undo,
    };
    this.write("ledger", entry);
    return entry;
  }

  undo(ledgerId: string): LedgerEntry | null {
    const entry = this.get("ledger", ledgerId);
    if (!entry || !entry.undoable || entry.undone_at) return null;
    for (const c of [...entry.undo].reverse()) {
      if (c.before === null) this.erase(c.table, c.id);
      else this.write(c.table, c.before as never);
    }
    const done = { ...entry, undone_at: nowIso() };
    this.write("ledger", done);
    return done;
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  emit(e: StreamEvent) {
    for (const l of this.listeners) l(e);
  }

  save(now = false) {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    const run = () => {
      this.saveTimer = null;
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch {
        // Storage is full or blocked. The demo keeps working until a refresh.
      }
    };
    if (now) run();
    else this.saveTimer = setTimeout(run, 150);
  }
}

export const db = new Database();
