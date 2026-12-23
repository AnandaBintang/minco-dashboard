// Read-only access to the chatbot's database. Its tables are described in
// wa-chatbot/docs/DATABASE.md; days and hours here are Asia/Jakarta.
import type { Pool } from "mysql2/promise";
import { connect, select } from "./db.ts";

/** SQL for the Jakarta local time of a UTC timestamp string; Jakarta has no daylight saving. */
export const jakarta = (column: string) => `(CAST(REPLACE(LEFT(${column}, 19), 'T', ' ') AS DATETIME) + INTERVAL 7 HOUR)`;

const shared = globalThis as { chatbotDB?: Pool };

/** Runs `read` on the chatbot database, or returns null when nothing has been recorded there. */
export async function readChatbot<T>(read: (db: Pool) => Promise<T>): Promise<T | null> {
  const url = process.env.CHATBOT_DATABASE_URL;
  if (!url) return null;
  const db = (shared.chatbotDB ??= connect(url));
  try {
    // Fails unless both tables exist: they appear when the recording version of the chatbot first starts.
    const recorded = await select(db, "SELECT 1 FROM message_log m LEFT JOIN contacts c ON c.chat_id = m.chat_id LIMIT 1");
    if (recorded.length === 0) return null;
  } catch (error) {
    if ((error as { code?: string }).code === "ER_NO_SUCH_TABLE") return null;
    throw error;
  }
  return read(db);
}
