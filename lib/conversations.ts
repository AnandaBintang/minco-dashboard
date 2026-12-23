// Reading the chatbot's history: chats, one chat's messages, and the questions
// it could not answer.
import type { DatabaseSync } from "node:sqlite";
import { paginate } from "./paginate.ts";

export type Contact = { chat: string; name: string | null; phone: string | null };
export type Chat = Contact & { last: string; messages: number };
export type Message = { at: string; direction: "creator" | "bot" | "minco"; text: string | null; media: number };
export type Unrecognized = Contact & { id: number; at: string; text: string | null; media: number };

const chatsPerPage = 50;
const messagesPerPage = 200;
const unrecognizedPerPage = 50;

const count = (db: DatabaseSync, sql: string, ...values: string[]) => db.prepare(sql).get(...values)!.n as number;

/** Chats, the most recently active first. */
export function listChats(db: DatabaseSync, asked: number) {
  const paging = paginate(count(db, "SELECT count(DISTINCT chat_id) AS n FROM message_log"), chatsPerPage, asked);
  const chats = db
    .prepare(`SELECT m.chat_id AS chat, c.name, c.phone, max(m.at) AS last, count(*) AS messages
      FROM message_log m LEFT JOIN contacts c ON c.chat_id = m.chat_id
      GROUP BY m.chat_id ORDER BY last DESC, chat LIMIT ? OFFSET ?`)
    .all(chatsPerPage, paging.offset) as unknown as Chat[];
  return { ...paging, chats };
}

/** The page of a chat that holds a message, counting newer messages before it. */
function pageOf(db: DatabaseSync, chat: string, id: number): number {
  const newer = count(db, `SELECT count(*) AS n FROM message_log m, (SELECT at, rowid AS id FROM message_log WHERE rowid = ?) t
    WHERE m.chat_id = ? AND (m.at > t.at OR (m.at = t.at AND m.rowid > t.id))`, String(id), chat);
  return Math.floor(newer / messagesPerPage) + 1;
}

/** One chat in time order. Page 1 holds the newest messages; `message` overrides the page. */
export function thread(db: DatabaseSync, chat: string, asked: number, message?: number) {
  const total = count(db, "SELECT count(*) AS n FROM message_log WHERE chat_id = ?", chat);
  if (total === 0) return null;
  const paging = paginate(total, messagesPerPage, message ? pageOf(db, chat, message) : asked);
  const messages = db
    .prepare("SELECT at, direction, text, media FROM message_log WHERE chat_id = ? ORDER BY at DESC, rowid DESC LIMIT ? OFFSET ?")
    .all(chat, messagesPerPage, paging.offset) as unknown as Message[];
  const contact = db.prepare("SELECT name, phone FROM contacts WHERE chat_id = ?").get(chat) as Omit<Contact, "chat"> | undefined;
  return { ...paging, messages: messages.reverse(), contact: { chat, name: contact?.name ?? null, phone: contact?.phone ?? null } };
}

export function listUnrecognized(db: DatabaseSync, asked: number) {
  const total = count(db, "SELECT count(*) AS n FROM message_log WHERE unrecognized = 1");
  const paging = paginate(total, unrecognizedPerPage, asked);
  const messages = db
    .prepare(`SELECT m.rowid AS id, m.chat_id AS chat, c.name, c.phone, m.at, m.text, m.media
      FROM message_log m LEFT JOIN contacts c ON c.chat_id = m.chat_id
      WHERE m.unrecognized = 1 ORDER BY m.at DESC, m.rowid DESC LIMIT ? OFFSET ?`)
    .all(unrecognizedPerPage, paging.offset) as unknown as Unrecognized[];
  const since = db.prepare("SELECT min(at) AS at FROM message_log").get()!.at as string;
  return { ...paging, total, since, messages };
}
