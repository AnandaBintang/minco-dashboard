// The numbers behind Chatbot Analytics. A conversation is one chat on one day
// in which the creator sent a message.
import type { DatabaseSync } from "node:sqlite";
import { jakarta } from "./chatbot.ts";

export const periods = [7, 30, 90];

export type DayActivity = { day: string; creator: number; bot: number; minco: number; conversations: number };

export type Analytics = {
  since: string; // first recorded day
  latest: string; // day of the last recorded message
  from: string;
  to: string;
  days: DayActivity[];
  conversations: number;
  creators: number;
  passed: number; // conversations with a help request or a Minco message
  helpRequests: number;
  menu: { menu: string; choice: string; count: number }[];
  hours: number[]; // creator messages per hour of day
};

const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

/** The last `length` days up to today, but not before recording started. */
export function analytics(db: DatabaseSync, length: number, now = new Date()): Analytics {
  const day = `date(${jakarta("at")})`;
  const { since, latest } = db
    .prepare(`SELECT date(${jakarta("min(at)")}) AS since, date(${jakarta("max(at)")}) AS latest FROM message_log`)
    .get() as unknown as { since: string; latest: string };
  const to = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const start = addDays(to, 1 - length);
  const from = since > start ? since : start;
  // ponytail: converts every row's timestamp; filter on the indexed UTC column if pages get slow.
  const within = `${day} BETWEEN ? AND ?`;

  // One row per chat and day that had anything in it.
  const chats = db
    .prepare(`SELECT ${day} AS day, chat_id AS chat,
        sum(direction = 'creator') AS creator, sum(direction = 'bot') AS bot, sum(direction = 'minco') AS minco,
        sum(help_request) AS help
      FROM message_log WHERE ${within} GROUP BY 1, 2`)
    .all(from, to) as unknown as { day: string; chat: string; creator: number; bot: number; minco: number; help: number }[];

  const days = new Map<string, DayActivity>();
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { day: d, creator: 0, bot: 0, minco: 0, conversations: 0 });
  const creators = new Set<string>();
  let conversations = 0;
  let passed = 0;
  let helpRequests = 0;
  for (const row of chats) {
    const total = days.get(row.day)!;
    total.creator += row.creator;
    total.bot += row.bot;
    total.minco += row.minco;
    helpRequests += row.help;
    if (row.creator === 0) continue;
    total.conversations++;
    conversations++;
    creators.add(row.chat);
    if (row.help > 0 || row.minco > 0) passed++;
  }

  const menu = db
    .prepare(`SELECT menu, choice, count(*) AS count FROM message_log
      WHERE direction = 'creator' AND choice <> '' AND ${within} GROUP BY menu, choice ORDER BY count DESC, menu, choice`)
    .all(from, to) as unknown as Analytics["menu"];
  const hours = Array<number>(24).fill(0);
  const perHour = db
    .prepare(`SELECT CAST(strftime('%H', ${jakarta("at")}) AS INTEGER) AS hour, count(*) AS count FROM message_log
      WHERE direction = 'creator' AND ${within} GROUP BY 1`)
    .all(from, to) as unknown as { hour: number; count: number }[];
  for (const { hour, count } of perHour) hours[hour] = count;

  return { since, latest, from, to, days: [...days.values()], conversations, creators: creators.size, passed, helpRequests, menu, hours };
}
