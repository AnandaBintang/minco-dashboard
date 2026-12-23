// Fills a synthetic chatbot database, then reads conversations and unrecognized messages.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "./app.ts";
import { at, createChatbotDB, jakartaDay } from "./chatbot-db.ts";

const app = await createApp();
let cookie: string;

const list = "/chatbot-analytics/conversations";
const unrecognized = "/chatbot-analytics/unrecognized";
const thread = (chat: string) => `${list}?chat=${encodeURIComponent(chat)}`;
const read = (path: string) => app.read(path, cookie);

before(async () => {
  assert.equal(app.addUser("cece@example.com", "rahasia-123").status, 0);
  await app.start();
  cookie = await app.session();
});

after(app.stop);

test("without a chatbot database both views say there is no data", async () => {
  assert.match(await read(list), /Belum ada data/);
  assert.match(await read(unrecognized), /Belum ada data/);
});

test("chats are listed with name and number, newest first, and show all three senders in order", async () => {
  const db = await createChatbotDB(app.env.CHATBOT_DATABASE_URL);
  await db.contact("111@lid", "Sari Kreator", "+628111");
  await db.add(
    { chat: "111@lid", at: at(2, "09:00:00"), text: "pertanyaan pertama" },
    { chat: "111@lid", at: at(2, "09:00:01"), direction: "bot", text: "jawaban bot" },
    { chat: "111@lid", at: at(2, "09:05:00"), direction: "minco", text: "jawaban minco" },
    { chat: "222@c.us", at: at(1, "10:00:00"), text: null, media: true },
    { chat: "333@c.us", at: at(100, "10:00:00"), text: null, unrecognized: true },
    { chat: "333@c.us", at: at(1, "08:00:00"), text: "<script>alert(1)</script>", unrecognized: true },
  );
  await db.close();

  assert.match(await read(list), /222@c\.us.*333@c\.us.*Sari Kreator \+628111/);
  assert.match(await read(thread("111@lid")), /Sari Kreator \+628111.*Kreator.*pertanyaan pertama.*Chatbot.*jawaban bot.*Minco.*jawaban minco/);
  assert.match(await read(thread("222@c.us")), /Media \(tidak disimpan\)/);
  assert.match(await read(thread("333@c.us")), /Teks sudah kedaluwarsa/);
  assert.match(await read(thread("999@c.us")), /Percakapan tidak ditemukan/);
});

test("unrecognized messages are listed with date and a link to the conversation", async () => {
  const response = await app.get(unrecognized, cookie);
  const html = await response.text();
  assert.match(html, /href="\/chatbot-analytics\/conversations\?chat=333%40c\.us/);
  const page = await read(unrecognized);
  assert.match(page, /Teks sudah kedaluwarsa/);
  assert.doesNotMatch(page, /pertanyaan pertama/);
});

test("creator text is escaped", async () => {
  for (const path of [thread("333@c.us"), unrecognized]) {
    const html = await (await app.get(path, cookie)).text();
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>alert\(1\)/);
  }
});

test("both views require a session", async () => {
  for (const path of [list, thread("111@lid"), unrecognized]) {
    const response = await app.get(path);
    assert.equal(response.status, 307, path);
    assert.equal(response.headers.get("location"), "/login");
    assert.doesNotMatch(await response.text(), /Sari Kreator|pertanyaan pertama/);
  }
});

test("a long history is split into pages that start at the newest messages", async () => {
  const db = await createChatbotDB(app.env.CHATBOT_DATABASE_URL);
  for (let i = 0; i < 205; i++) await db.add({ chat: "444@c.us", at: at(3, `10:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`), text: `nomor-${i};` });
  await db.close();
  const newest = await read(thread("444@c.us"));
  assert.match(newest, /nomor-204;/);
  assert.doesNotMatch(newest, /nomor-4;/);
  assert.match(await read(`${thread("444@c.us")}&page=2`), /nomor-0;.*nomor-4;/);
});

test("an unrecognized message links to the page that holds it, under its date and period", async () => {
  const db = await createChatbotDB(app.env.CHATBOT_DATABASE_URL);
  await db.add({ chat: "555@c.us", at: at(5, "07:00:00"), text: "tanya-lama;", unrecognized: true });
  for (let i = 0; i < 250; i++) await db.add({ chat: "555@c.us", at: at(4, `10:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`), text: "lain" });
  await db.close();
  const long = (ago: number) => new Date(jakartaDay(ago)).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const short = new Date(jakartaDay(5)).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });

  const page = await read(unrecognized);
  assert.match(page, new RegExp(`sejak ${long(100)}`));
  assert.match(page, new RegExp(`${short}, 07\\.00 tanya-lama;`));

  const html = await (await app.get(unrecognized, cookie)).text();
  const link = [...html.matchAll(/href="([^"]*chat=555%40c\.us[^"]*)"/g)][0][1].replaceAll("&amp;", "&");
  assert.match(await read(link), /tanya-lama;/);
});
