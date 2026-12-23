// Copies synthetic SQLite files, shaped like earlier versions wrote them, into MySQL.
import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { createApp } from "./app.ts";
import { createChatbotDB } from "./chatbot-db.ts";

const app = await createApp();
const chatbot = app.env.CHATBOT_DATABASE_URL;
after(app.stop);

function sqlite(name: string, sql: string): string {
  const path = join(app.directory, name);
  const db = new DatabaseSync(path);
  db.exec(sql);
  db.close();
  return path;
}

const run = (...args: string[]) => app.script("migrate-sqlite", args);
const count = async (table: string, database?: string) =>
  (await app.query<{ n: number }>(`SELECT count(*) AS n FROM ${table}`, database))[0].n;

// The chatbot before it recorded messages: no message log, contacts or handoff columns.
const oldSessions = (name: string, event: string) =>
  sqlite(name, `
    CREATE TABLE chat_sessions (phone_number TEXT PRIMARY KEY, current_menu TEXT NOT NULL, created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE processed_events (event_id TEXT PRIMARY KEY, processed_at TEXT NOT NULL);
    INSERT INTO chat_sessions VALUES ('628@c.us', 'agency', '2026-01-01T00:00:00.000000000Z',
      '2026-01-01T00:00:00.000000000Z', '2026-01-02T00:00:00.000000000Z');
    INSERT INTO processed_events VALUES ('${event}', '2026-01-01T00:00:00.000000000Z');`);

test("the chatbot's tables must exist, and a failure copies nothing", async () => {
  const path = oldSessions("old.db", "e1");
  const missing = run("--chatbot", path);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /start the new chatbot once/);

  await (await createChatbotDB(chatbot)).close();
  // The session fits but the event id does not, after the session was inserted.
  const failed = run("--chatbot", oldSessions("long.db", "x".repeat(192)), "--apply");
  assert.equal(failed.status, 1, failed.stdout);
  assert.equal(await count("chat_sessions", chatbot), 0);
});

test("an old chatbot database is previewed, then copied once with defaults", async () => {
  const path = join(app.directory, "old.db");
  const preview = run("--chatbot", path);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /chat_sessions 1, processed_events 1/);
  assert.equal(await count("chat_sessions", chatbot), 0);

  const applied = run("--chatbot", path, "--apply");
  assert.equal(applied.status, 0, applied.stderr);
  const [session] = await app.query<Record<string, string>>("SELECT * FROM chat_sessions", chatbot);
  assert.equal(session.current_menu, "agency");
  assert.equal(session.paused_at, "");
  assert.equal(session.last_message, "");
  assert.equal(await count("processed_events", chatbot), 1);

  const again = run("--chatbot", path, "--apply");
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already has rows/);
});

test("messages keep their order and dashboard data keeps its ids, without sessions", async () => {
  // Rowid order differs from event id order.
  const messages = sqlite("log.db", `
    CREATE TABLE message_log (event_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, direction TEXT NOT NULL, at TEXT NOT NULL, text TEXT);
    INSERT INTO message_log VALUES ('b', 'c', 'creator', '2026-01-01T00:00:00.000000000Z', 'first'),
      ('a', 'c', 'bot', '2026-01-01T00:00:00.000000000Z', NULL);
    CREATE TABLE contacts (chat_id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL);
    INSERT INTO contacts VALUES ('c', '${"n".repeat(300)}', '+62');`);
  const dashboard = sqlite("dashboard.db", `
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user');
    INSERT INTO users VALUES (7, 'cece@example.com', 'hash', 'user');
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL);
    INSERT INTO sessions VALUES ('t', 7, 9999999999);
    CREATE TABLE pas_totals (date TEXT PRIMARY KEY, total INTEGER NOT NULL, imported_at TEXT NOT NULL);
    CREATE TABLE pas_volume_totals (date TEXT NOT NULL, volume INTEGER NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (date, volume));
    INSERT INTO pas_totals VALUES ('2026-01-01', 10, '2026-01-01T00:00:00.000Z');
    INSERT INTO pas_volume_totals VALUES ('2026-01-01', 1, 10);`);

  const applied = run("--chatbot", messages, "--dashboard", dashboard, "--apply");
  assert.equal(applied.status, 0, applied.stderr);
  assert.deepEqual(
    (await app.query<{ event_id: string }>("SELECT event_id FROM message_log ORDER BY id", chatbot)).map((row) => row.event_id),
    ["b", "a"],
  );
  assert.equal((await app.query<{ name: string }>("SELECT name FROM contacts", chatbot))[0].name.length, 255);
  assert.equal((await app.query<{ id: number }>("SELECT id FROM users"))[0].id, 7);
  assert.equal(await count("pas_volume_totals"), 1);
  assert.equal(await count("sessions"), 0);
});
