// A synthetic chatbot database with the tables the chatbot writes (see
// wa-chatbot/docs/DATABASE.md), filled relative to today.
import { connect, insertRows, select } from "../lib/db.ts";

const hour = 3_600_000;
const jakarta = 7 * hour;

/** YYYY-MM-DD in Jakarta, `ago` days before today. */
export const jakartaDay = (ago: number) => new Date(Date.now() + jakarta - ago * 24 * hour).toISOString().slice(0, 10);

/** The UTC timestamp of a Jakarta wall-clock time, `ago` days before today. */
export const at = (ago: number, time: string) => new Date(Date.parse(`${jakartaDay(ago)}T${time}Z`) - jakarta).toISOString();

export type Message = {
  chat: string;
  at: string;
  direction?: "creator" | "bot" | "minco";
  text?: string | null;
  menu?: string;
  choice?: string;
  unrecognized?: boolean;
  media?: boolean;
  help?: boolean;
};

const id = "VARCHAR(191) COLLATE utf8mb4_bin";
const time = "VARCHAR(35) CHARACTER SET ascii COLLATE ascii_bin NOT NULL";
const options = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
const tables = [
  `CREATE TABLE IF NOT EXISTS chat_sessions (
    phone_number ${id} PRIMARY KEY, current_menu ${id} NOT NULL DEFAULT 'main',
    created_at ${time}, updated_at ${time}, expires_at ${time},
    handoff_at ${time} DEFAULT '', paused_at ${time} DEFAULT '', pause_reminded_at ${time} DEFAULT '',
    last_message VARCHAR(255) NOT NULL DEFAULT '', INDEX (expires_at)
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS processed_events (event_id ${id} PRIMARY KEY, processed_at ${time}, INDEX (processed_at)) ${options}`,
  `CREATE TABLE IF NOT EXISTS message_log (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE, event_id ${id} PRIMARY KEY, chat_id ${id} NOT NULL,
    direction VARCHAR(16) COLLATE utf8mb4_bin NOT NULL, at ${time}, text MEDIUMTEXT NULL,
    menu ${id} NOT NULL DEFAULT '', choice ${id} NOT NULL DEFAULT '', unrecognized TINYINT NOT NULL DEFAULT 0,
    media TINYINT NOT NULL DEFAULT 0, help_request TINYINT NOT NULL DEFAULT 0, INDEX (at), INDEX (chat_id, at)
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS contacts (chat_id ${id} PRIMARY KEY, name VARCHAR(255) NOT NULL, phone VARCHAR(64) NOT NULL) ${options}`,
];

/** Creates the tables that are missing and returns helpers that add rows. */
export async function createChatbotDB(url: string) {
  const db = connect(url);
  for (const table of tables) await db.query(table);
  let events = (await select<{ n: number }>(db, "SELECT count(*) AS n FROM message_log"))[0].n;
  return {
    async add(...messages: Message[]) {
      await insertRows(
        db,
        "message_log",
        ["event_id", "chat_id", "direction", "at", "text", "menu", "choice", "unrecognized", "media", "help_request"],
        messages.map((m) => [`e${events++}`, m.chat, m.direction ?? "creator", m.at, m.text === undefined ? "halo" : m.text,
          m.menu ?? "", m.choice ?? "", Number(m.unrecognized ?? false), Number(m.media ?? false), Number(m.help ?? false)]),
      );
    },
    async contact(chat: string, name: string, phone: string) {
      await insertRows(db, "contacts", ["chat_id", "name", "phone"], [[chat, name, phone]]);
    },
    close: () => db.end(),
  };
}
