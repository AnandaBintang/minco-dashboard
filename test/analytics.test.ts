// Fills a synthetic chatbot database, then reads the analytics page.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readChatbot } from "../lib/chatbot.ts";
import { createApp } from "./app.ts";
import { at, createChatbotDB, jakartaDay } from "./chatbot-db.ts";

const app = await createApp();
let cookie: string;
let chatbot: Awaited<ReturnType<typeof createChatbotDB>>;

const label = (ago: number) =>
  new Date(jakartaDay(ago)).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const read = (query = "") => app.read(`/chatbot-analytics${query}`, cookie);

before(async () => {
  assert.equal(app.addUser("cece@example.com", "rahasia-123").status, 0);
  await app.start();
  cookie = await app.session();
});

after(app.stop);

test("without a chatbot database the page says there is no data", async () => {
  assert.match(await read(), /Belum ada data/);
});

test("messages, conversations and hours are counted by Jakarta day", async () => {
  chatbot = await createChatbotDB(app.env.CHATBOT_DATABASE_URL);
  assert.match(await read(), /Belum ada data/);
  await chatbot.add(
    // 23:59 and 00:00 Jakarta are the same UTC day but different days here.
    { chat: "a", at: at(3, "23:59:59") },
    { chat: "a", at: at(2, "00:00:00") },
    { chat: "a", at: at(2, "00:00:01"), direction: "bot" },
    { chat: "b", at: at(2, "09:15:00"), menu: "main", choice: "Agency" },
    { chat: "b", at: at(2, "09:16:00"), menu: "agency", choice: "Cara bergabung" },
    { chat: "b", at: at(2, "09:17:00"), help: true },
    { chat: "c", at: at(2, "09:30:00"), menu: "komunitas", choice: "Cara bergabung" },
    { chat: "c", at: at(2, "10:00:00"), direction: "minco" },
    // A Minco message without a creator message that day is no conversation.
    { chat: "d", at: at(1, "08:00:00"), direction: "minco" },
  );
  const page = await read();
  assert.match(page, new RegExp(`Pencatatan sejak ${new Date(jakartaDay(3)).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`));
  // day: creator, bot, Minco
  assert.match(page, new RegExp(`${label(3)} 1 0 0 ${label(2)} 5 1 1 ${label(1)} 0 0 1 ${label(0)} 0 0 0`));
  // day: conversations
  assert.match(page, new RegExp(`${label(3)} 1 ${label(2)} 3 ${label(1)} 0`));
  assert.match(page, /4 percakapan/);
  assert.match(page, /3 kreator unik/);
  assert.match(page, /1 permintaan bantuan/);
  assert.match(page, /Ditangani chatbot 2 Diteruskan ke Minco 2/);
  assert.match(page, /00:00 1 01:00 0/);
  assert.match(page, /09:00 4 10:00 0/);
  assert.match(page, /23:00 1/);
  assert.match(page, /Agency · Cara bergabung 1/);
  assert.match(page, /Komunitas PAS · Cara bergabung 1/);
  assert.match(page, /Menu utama · Agency 1/);
});

test("the period limits what is counted", async () => {
  await chatbot.add({ chat: "old", at: at(10, "12:00:00") });
  assert.match(await read("?days=30"), /5 percakapan/);
  const week = await read("?days=7");
  assert.match(week, /4 percakapan/);
  assert.match(week, /3 kreator unik/);
  await chatbot.close();
});

test("an unconfigured chatbot database is no data, an unreachable one is an error", async () => {
  const read = () => readChatbot(async () => "read");
  delete process.env.CHATBOT_DATABASE_URL;
  assert.equal(await read(), null);
  process.env.CHATBOT_DATABASE_URL = "mysql://root@127.0.0.1:1/chatbot";
  await assert.rejects(read, /ECONNREFUSED/);
});
