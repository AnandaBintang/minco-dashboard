import { Chart } from "./chart.tsx";
import { analytics } from "../lib/analytics.ts";
import { readChatbot } from "../lib/chatbot.ts";
import { getDB } from "../lib/db.ts";
import { dayMonth, importedLabel, longDate, monthLabel, number, shortDate, signed } from "../lib/format.ts";
import { currentWeek, filterOptions, listActivities } from "../lib/minco-plan.ts";
import { dailyChanges, recapImportedAt } from "../lib/pas.ts";

const empty = <p className="card empty">Belum ada data.</p>;
const chatbotDays = 30;

/** The month Minco Plan opens on. */
function Activities() {
  const db = getDB();
  const current = currentWeek(db, new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }));
  if (!current) return empty;
  const activities = listActivities(db, { month: current.month, week: "", executor: "", type: "", status: "", share: "" });
  const done = activities.filter((activity) => activity.executeStatus === "done").length;
  const { importedAt } = filterOptions(db, current.month);
  const caption = `${monthLabel(current.month)} · ${importedLabel(importedAt!)}`;
  return (
    <>
      <p className="note">{caption}</p>
      <ul className="card stats">
        <li><strong>{number(activities.length)}</strong> aktivitas</li>
        <li><strong>{number(done)}</strong> selesai</li>
        <li><strong>{number(activities.length - done)}</strong> belum selesai</li>
      </ul>
      <Chart caption={caption} data={{ title: "Status aktivitas", kind: "doughnut", labels: ["Selesai", "Belum"], series: [{ name: "Aktivitas", values: [done, activities.length - done] }] }} />
    </>
  );
}

function Members() {
  const db = getDB();
  const days = dailyChanges(db);
  if (days.length === 0) return empty;
  const latest = days[days.length - 1];
  const previous = days.at(-2);
  const imported = importedLabel(recapImportedAt(db)!);
  return (
    <>
      <p className="note">per {longDate(latest.date)} · {imported}</p>
      <ul className="card stats">
        <li><strong>{number(latest.total)}</strong> anggota</li>
        {previous && <li><strong>{signed(latest.change)}</strong> dari catatan sebelumnya ({longDate(previous.date)})</li>}
      </ul>
      <Chart
        caption={`${longDate(days[0].date)} – ${longDate(latest.date)} · ${imported}`}
        data={{ title: "Tren total PAS", kind: "line", labels: days.map((day) => shortDate(day.date)), series: [{ name: "Total", values: days.map((day) => day.total) }] }}
      />
    </>
  );
}

function Chatbot() {
  const data = readChatbot((db) => analytics(db, chatbotDays));
  if (!data) return empty;
  const period = `${longDate(data.from)} – ${longDate(data.to)}`;
  return (
    <>
      <p className="note">{period} · pencatatan sejak {longDate(data.since)} · pesan terakhir {longDate(data.latest)}</p>
      <ul className="card stats">
        <li><strong>{number(data.conversations)}</strong> percakapan</li>
        <li><strong>{number(data.creators)}</strong> kreator unik</li>
      </ul>
      <Chart
        caption={period}
        data={{
          title: "Pesan per hari",
          kind: "line",
          labels: data.days.map((day) => dayMonth(day.day)),
          series: [
            { name: "Masuk dari kreator", values: data.days.map((day) => day.creator) },
            { name: "Keluar (chatbot dan Minco)", values: data.days.map((day) => day.bot + day.minco) },
          ],
        }}
      />
    </>
  );
}

export function Overview() {
  return (
    <div className="modules">
      <section>
        <h2><a href="/minco-plan">Minco Plan</a></h2>
        <Activities />
      </section>
      <section>
        <h2><a href="/pas-members">PAS Members</a></h2>
        <Members />
      </section>
      <section>
        <h2><a href="/chatbot-analytics">Chatbot</a></h2>
        <Chatbot />
      </section>
    </div>
  );
}
