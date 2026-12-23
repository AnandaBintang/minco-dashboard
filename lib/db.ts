// Used by the Next.js server and by the command-line scripts.
import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const schema = `PRAGMA busy_timeout=5000;
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'user'
);
CREATE TABLE IF NOT EXISTS activities (
 id INTEGER PRIMARY KEY, month TEXT NOT NULL, week INTEGER NOT NULL, date TEXT, sheet_row INTEGER NOT NULL,
 type TEXT NOT NULL, pillar TEXT NOT NULL, campaign TEXT NOT NULL, assigned_by TEXT NOT NULL,
 wording TEXT NOT NULL, other_asset TEXT NOT NULL, executor TEXT NOT NULL, execute_status TEXT NOT NULL,
 shared_by TEXT NOT NULL, share_status TEXT NOT NULL, notes TEXT NOT NULL, imported_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pas_totals (
 date TEXT PRIMARY KEY, total INTEGER NOT NULL, imported_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pas_volume_totals (
 date TEXT NOT NULL REFERENCES pas_totals(date), volume INTEGER NOT NULL, total INTEGER NOT NULL,
 PRIMARY KEY (date, volume)
);
CREATE TABLE IF NOT EXISTS pas_profiles (
 id INTEGER PRIMARY KEY, region TEXT NOT NULL, date TEXT, name TEXT NOT NULL, username TEXT NOT NULL,
 followers INTEGER, niche TEXT NOT NULL, gmv TEXT NOT NULL, shopee INTEGER NOT NULL, volume INTEGER,
 imported_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);`;

/** Opens the dashboard database, readable by its owner only. */
export function openDB(path: string): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  closeSync(openSync(path, "a", 0o600));
  const db = new DatabaseSync(path);
  db.exec(schema);
  return db;
}

const shared = globalThis as { dashboardDB?: DatabaseSync };

/** The process-wide connection, opened on first use. */
export function getDB(): DatabaseSync {
  return (shared.dashboardDB ??= openDB(process.env.SQLITE_PATH || "./data/dashboard.db"));
}
