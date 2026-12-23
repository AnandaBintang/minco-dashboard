// Read-only access to the chatbot's database. Its tables are described in
// wa-chatbot/docs/DATABASE.md; days and hours here are Asia/Jakarta.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

/** SQL for the Jakarta local time of a UTC column; Jakarta has no daylight saving. */
export const jakarta = (column: string) => `datetime(${column}, '+7 hours')`;

/** Runs `read` on the chatbot database, or returns null when nothing has been recorded there. */
export function readChatbot<T>(read: (db: DatabaseSync) => T): T | null {
  const path = process.env.CHATBOT_DB_PATH || "../wa-chatbot/backend/data/sessions.db";
  if (!existsSync(path)) return null;
  const db = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    // The tables appear when the recording version of the chatbot first starts.
    const tables = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('message_log', 'contacts')").get()!.n;
    if (tables !== 2 || !db.prepare("SELECT 1 FROM message_log LIMIT 1").get()) return null;
    return read(db);
  } finally {
    db.close();
  }
}
