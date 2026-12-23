// Reading the chatbot's history: chats, one chat's messages, and the questions
// it could not answer.
import type { Pool } from "mysql2/promise";
import { select } from "./db.ts";
import { paginate } from "./paginate.ts";

export type Contact = { chat: string; name: string | null; phone: string | null };
export type Chat = Contact & { last: string; messages: number };
export type Message = { at: string; direction: "creator" | "bot" | "minco"; text: string | null; media: number };
export type Unrecognized = Contact & { id: number; at: string; text: string | null; media: number };

const chatsPerPage = 50;
const messagesPerPage = 200;
const unrecognizedPerPage = 50;

const count = async (db: Pool, sql: string, ...values: string[]) => (await select<{ n: number }>(db, sql, values))[0].n;

/** Chats, the most recently active first. */
export async function listChats(db: Pool, asked: number) {
  const paging = paginate(await count(db, "SELECT count(DISTINCT chat_id) AS n FROM message_log"), chatsPerPage, asked);
  const chats = await select<Chat>(
    db,
    `SELECT m.chat_id AS chat, c.name, c.phone, max(m.at) AS last, count(*) AS messages
      FROM message_log m LEFT JOIN contacts c ON c.chat_id = m.chat_id
      GROUP BY m.chat_id, c.name, c.phone ORDER BY last DESC, chat LIMIT ? OFFSET ?`,
    [chatsPerPage, paging.offset],
  );
  return { ...paging, chats };
}

/** The page of a chat that holds a message, counting newer messages before it. */
async function pageOf(db: Pool, chat: string, id: number): Promise<number> {
  const newer = await count(db, `SELECT count(*) AS n FROM message_log m, (SELECT at, id FROM message_log WHERE id = ?) t
    WHERE m.chat_id = ? AND (m.at > t.at OR (m.at = t.at AND m.id > t.id))`, String(id), chat);
  return Math.floor(newer / messagesPerPage) + 1;
}

/** One chat in time order. Page 1 holds the newest messages; `message` overrides the page. */
export async function thread(db: Pool, chat: string, asked: number, message?: number) {
  const total = await count(db, "SELECT count(*) AS n FROM message_log WHERE chat_id = ?", chat);
  if (total === 0) return null;
  const paging = paginate(total, messagesPerPage, message ? await pageOf(db, chat, message) : asked);
  const messages = await select<Message>(
    db,
    "SELECT at, direction, text, media FROM message_log WHERE chat_id = ? ORDER BY at DESC, id DESC LIMIT ? OFFSET ?",
    [chat, messagesPerPage, paging.offset],
  );
  const [contact] = await select<Omit<Contact, "chat">>(db, "SELECT name, phone FROM contacts WHERE chat_id = ?", [chat]);
  return { ...paging, messages: messages.reverse(), contact: { chat, name: contact?.name ?? null, phone: contact?.phone ?? null } };
}

export async function listUnrecognized(db: Pool, asked: number) {
  const total = await count(db, "SELECT count(*) AS n FROM message_log WHERE unrecognized = 1");
  const paging = paginate(total, unrecognizedPerPage, asked);
  const messages = await select<Unrecognized>(
    db,
    `SELECT m.id, m.chat_id AS chat, c.name, c.phone, m.at, m.text, m.media
      FROM message_log m LEFT JOIN contacts c ON c.chat_id = m.chat_id
      WHERE m.unrecognized = 1 ORDER BY m.at DESC, m.id DESC LIMIT ? OFFSET ?`,
    [unrecognizedPerPage, paging.offset],
  );
  const [{ at: since }] = await select<{ at: string }>(db, "SELECT min(at) AS at FROM message_log");
  return { ...paging, total, since, messages };
}
