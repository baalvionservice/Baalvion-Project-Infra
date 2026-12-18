// Small embedded database (Node's built-in SQLite) stored on the mounted data volume.
// Holds members, quote requests, offers, payments, empty legs and an activity log.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";

let db: DatabaseSync | null = null;
export function getDb(): DatabaseSync {
  if (db) return db;
  const file = process.env.JETS_DB || join(process.cwd(), "data", "jets.db");
  mkdirSync(dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, phone TEXT, company TEXT,
      status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, last_seen TEXT);
    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, member_id TEXT,
      email TEXT NOT NULL, name TEXT NOT NULL, phone TEXT, trip_type TEXT, legs TEXT NOT NULL,
      pax INTEGER, category TEXT, notes TEXT, status TEXT NOT NULL DEFAULT 'new', assigned_to TEXT, ip TEXT);
    CREATE INDEX IF NOT EXISTS quotes_email ON quotes(email);
    CREATE INDEX IF NOT EXISTS quotes_status ON quotes(status);
    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY, quote_id TEXT NOT NULL REFERENCES quotes(id), created_at TEXT NOT NULL,
      operator TEXT NOT NULL, aircraft TEXT NOT NULL, price_minor INTEGER NOT NULL, currency TEXT NOT NULL,
      valid_until TEXT, inclusions TEXT, exclusions TEXT, deposit_pct INTEGER NOT NULL DEFAULT 100,
      balance_due_days INTEGER NOT NULL DEFAULT 0, cancellation_terms TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent');
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY, offer_id TEXT NOT NULL REFERENCES offers(id), quote_id TEXT NOT NULL,
      amount_minor INTEGER NOT NULL, currency TEXT NOT NULL, kind TEXT NOT NULL, provider TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'created', gateway_id TEXT, provider_ref TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT);
    CREATE TABLE IF NOT EXISTS empty_legs (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, from_code TEXT NOT NULL, from_city TEXT NOT NULL,
      to_code TEXT NOT NULL, to_city TEXT NOT NULL, depart_date TEXT NOT NULL, aircraft TEXT NOT NULL,
      seats INTEGER, note TEXT, status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE IF NOT EXISTS operator_leads (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, company TEXT NOT NULL, contact TEXT NOT NULL,
      email TEXT NOT NULL, phone TEXT, country TEXT, fleet TEXT, status TEXT NOT NULL DEFAULT 'new');
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
      entity TEXT, entity_id TEXT, detail TEXT);
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, quote_id TEXT NOT NULL REFERENCES quotes(id), created_at TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS notes_quote ON notes(quote_id);
    CREATE TABLE IF NOT EXISTS passengers (
      id TEXT PRIMARY KEY, quote_id TEXT NOT NULL REFERENCES quotes(id), created_at TEXT NOT NULL, full_name TEXT NOT NULL,
      nationality TEXT NOT NULL, dob TEXT NOT NULL, passport_no TEXT NOT NULL, passport_expiry TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS passengers_quote ON passengers(quote_id);
    CREATE TABLE IF NOT EXISTS staff (
      email TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, added_by TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, quote_id TEXT NOT NULL REFERENCES quotes(id), created_at TEXT NOT NULL, author TEXT NOT NULL,
      side TEXT NOT NULL, body TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS messages_quote ON messages(quote_id);
    CREATE TABLE IF NOT EXISTS operators (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, name TEXT NOT NULL, country TEXT, base_airport TEXT,
      contact_name TEXT, contact_email TEXT, contact_phone TEXT, aoc_number TEXT, aoc_expiry TEXT, insurance_expiry TEXT,
      safety_rating TEXT, safety_checked_on TEXT, fleet TEXT, notes TEXT, status TEXT NOT NULL DEFAULT 'prospect');
    CREATE TABLE IF NOT EXISTS travellers (
      id TEXT PRIMARY KEY, member_id TEXT NOT NULL, created_at TEXT NOT NULL, full_name TEXT NOT NULL, nationality TEXT NOT NULL,
      dob TEXT NOT NULL, passport_no TEXT NOT NULL, passport_expiry TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS travellers_member ON travellers(member_id);
    CREATE TABLE IF NOT EXISTS concierge (
      id TEXT PRIMARY KEY, quote_id TEXT NOT NULL REFERENCES quotes(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, category TEXT NOT NULL,
      detail TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'requested', reply TEXT);
    CREATE INDEX IF NOT EXISTS concierge_quote ON concierge(quote_id);
    CREATE TABLE IF NOT EXISTS feedback (
      quote_id TEXT PRIMARY KEY REFERENCES quotes(id), rating INTEGER NOT NULL, comment TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS delegates (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, email TEXT NOT NULL, access TEXT NOT NULL DEFAULT 'view', created_at TEXT NOT NULL, UNIQUE(owner_id, email));
    CREATE TABLE IF NOT EXISTS itineraries (
      quote_id TEXT PRIMARY KEY REFERENCES quotes(id), data TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL);
  `);
  // Older databases: add columns that were introduced later.
  const cols = (db.prepare("PRAGMA table_info(quotes)").all() as { name: string }[]).map(c => c.name);
  if (!cols.includes("follow_up")) db.exec("ALTER TABLE quotes ADD COLUMN follow_up TEXT");
  const mcols = (db.prepare("PRAGMA table_info(members)").all() as { name: string }[]).map(c => c.name);
  for (const c of ["manager_name", "manager_email", "manager_phone", "prefs"]) if (!mcols.includes(c)) db.exec("ALTER TABLE members ADD COLUMN " + c + " TEXT");
  return db;
}
export const now = () => new Date().toISOString();
export const newId = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex").toUpperCase()}`;
export function logEvent(actor: string, action: string, entity?: string, entityId?: string, detail?: string) {
  getDb().prepare("INSERT INTO events (ts, actor, action, entity, entity_id, detail) VALUES (?,?,?,?,?,?)").run(now(), actor, action, entity ?? null, entityId ?? null, detail ?? null);
}
