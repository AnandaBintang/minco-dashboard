// Imports both workbooks' data and a synthetic chatbot database, then reads the first page.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { openDB } from "../lib/db.ts";
import { savePlan } from "../lib/minco-plan.ts";
import type { Activity } from "../lib/minco-import.ts";
import { saveMembers } from "../lib/pas.ts";
import { createApp } from "./app.ts";
import { at, createChatbotDB, jakartaDay } from "./chatbot-db.ts";

const app = await createApp();
let cookie: string;

const format = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleDateString("id-ID", { ...options, timeZone: "UTC" });
const long = (date: string) => format(date, { day: "numeric", month: "long", year: "numeric" });
const month = jakartaDay(0).slice(0, 7);

const activity = (sheetRow: number, executeStatus: "done" | ""): Activity => ({
  month, week: 1, date: `${month}-01`, sheetRow, type: "Blast", pillar: "Campaign", campaign: "X", assignedBy: "", wording: "",
  otherAsset: "", executor: "Cece", executeStatus, sharedBy: "", shareStatus: "", notes: "",
});

before(async () => {
  assert.equal(app.addUser("cece@example.com", "rahasia-123").status, 0);
  await app.start();
  cookie = await app.session();
});

after(app.stop);

test("with no data every module says so", async () => {
  const page = await app.read("/", cookie);
  assert.equal(page.match(/Belum ada data/g)?.length, 3);
});

test("the three modules are summarized with their periods and data dates", async () => {
  const db = await openDB(app.env.DATABASE_URL);
  await savePlan(db, { months: [month], activities: [activity(1, "done"), activity(2, "done"), activity(3, "")], warnings: [] });
  await saveMembers(db, {
    recap: { days: [{ date: "2026-10-01", total: 100, volumes: [] }, { date: "2026-10-02", total: 1130, volumes: [] }], warnings: [] },
    profiles: [],
  });
  await db.end();
  const chatbot = await createChatbotDB(app.env.CHATBOT_DATABASE_URL);
  await chatbot.add(
    { chat: "a", at: at(1, "10:00:00") },
    { chat: "a", at: at(0, "00:00:00") },
    { chat: "b", at: at(0, "00:00:00") },
    { chat: "old", at: at(45, "10:00:00") },
  );
  await chatbot.close();

  const page = await app.read("/", cookie);
  const imported = `data diimpor ${long(jakartaDay(0))}`;
  assert.match(page, new RegExp(`${format(`${month}-01`, { month: "long", year: "numeric" })} · ${imported}`));
  assert.match(page, /3 aktivitas 2 selesai 1 belum selesai/);
  assert.match(page, new RegExp(`per 2 Oktober 2026 · ${imported} 1\\.130 anggota \\+1\\.030 dari catatan sebelumnya`));
  assert.match(page, /3 percakapan 2 kreator unik/);
  assert.match(page, new RegExp(`pesan terakhir ${long(jakartaDay(0))}`));
  // The trend can span years, so its labels carry one.
  assert.match(page, /1 Okt 2026 100/);
  assert.match(page, new RegExp(`${long(jakartaDay(29))} – ${long(jakartaDay(0))}`));
  for (const chart of ["Status aktivitas", "Tren total PAS", "Pesan per hari"]) assert.match(page, new RegExp(chart));
});
