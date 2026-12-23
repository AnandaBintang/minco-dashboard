// A synthetic chatbot database with the tables the chatbot writes (see
// wa-chatbot/docs/DATABASE.md), filled relative to today.
import { DatabaseSync } from "node:sqlite";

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

export function createChatbotDB(path: string, { existing = false } = {}) {
  const db = new DatabaseSync(path);
  if (!existing) db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE message_log (
      event_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, direction TEXT NOT NULL, at TEXT NOT NULL,
      text TEXT, menu TEXT NOT NULL DEFAULT '', choice TEXT NOT NULL DEFAULT '',
      unrecognized INTEGER NOT NULL DEFAULT 0, media INTEGER NOT NULL DEFAULT 0,
      help_request INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE contacts (chat_id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL);`);
  const insert = db.prepare("INSERT INTO message_log VALUES (?,?,?,?,?,?,?,?,?,?)");
  let events = existing ? (db.prepare("SELECT count(*) AS n FROM message_log").get()!.n as number) : 0;
  return {
    add(...messages: Message[]) {
      for (const m of messages) {
        insert.run(`e${events++}`, m.chat, m.direction ?? "creator", m.at, m.text === undefined ? "halo" : m.text, m.menu ?? "",
          m.choice ?? "", Number(m.unrecognized ?? false), Number(m.media ?? false), Number(m.help ?? false));
      }
    },
    contact(chat: string, name: string, phone: string) {
      db.prepare("INSERT INTO contacts VALUES (?,?,?)").run(chat, name, phone);
    },
    close: () => db.close(),
  };
}
