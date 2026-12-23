import { Chart } from "./chart.tsx";
import { Select, type Query } from "./select.tsx";
import { analytics, periods } from "../lib/analytics.ts";
import { readChatbot } from "../lib/chatbot.ts";
import { dayMonth, longDate } from "../lib/format.ts";

/** The log keeps menu ids; these are their names in the chatbot's configs/faq.json. */
const menuNames: Record<string, string> = {
  main: "Menu utama",
  komunitas: "Komunitas PAS",
  agency: "Agency",
  campaign: "Campaign & TAP/SAP",
  reporting: "Reporting Campaign",
};

export function ChatbotAnalytics({ query }: { query: Query }) {
  const length = periods.find((days) => String(days) === query.days) ?? 30;
  const data = readChatbot((db) => analytics(db, length));
  if (!data) return <p className="card empty">Belum ada data.</p>;

  const period = `${longDate(data.from)} – ${longDate(data.to)}`;
  const labels = data.days.map((day) => dayMonth(day.day));
  const number = (value: number) => value.toLocaleString("id-ID");

  return (
    <>
      <form className="card filters" method="get">
        <Select name="days" label="Periode" value={String(length)} options={periods.map((days) => [String(days), `${days} hari terakhir`])} />
        <button type="submit">Terapkan</button>
      </form>
      <p className="note">
        Pencatatan sejak {longDate(data.since)} · menampilkan {period}
      </p>
      <ul className="card stats">
        <li><strong>{number(data.conversations)}</strong> percakapan</li>
        <li><strong>{number(data.creators)}</strong> kreator unik</li>
        <li><strong>{number(data.helpRequests)}</strong> permintaan bantuan</li>
      </ul>
      <div className="charts">
        <Chart
          caption={period}
          data={{
            title: "Pesan per hari",
            kind: "line",
            labels,
            series: [
              { name: "Masuk dari kreator", values: data.days.map((day) => day.creator) },
              { name: "Balasan chatbot", values: data.days.map((day) => day.bot) },
              { name: "Balasan Minco", values: data.days.map((day) => day.minco) },
            ],
          }}
        />
        <Chart
          caption={`${period} · satu kreator per hari = satu percakapan`}
          data={{ title: "Percakapan per hari", kind: "bar", labels, series: [{ name: "Percakapan", values: data.days.map((day) => day.conversations) }] }}
        />
        <Chart
          caption={period}
          data={{
            title: "Penanganan percakapan",
            kind: "doughnut",
            labels: ["Ditangani chatbot", "Diteruskan ke Minco"],
            series: [{ name: "Percakapan", values: [data.conversations - data.passed, data.passed] }],
          }}
        />
        <Chart
          caption={period}
          data={{
            title: "Menu yang paling dipilih",
            kind: "bar",
            labels: data.menu.map((item) => `${menuNames[item.menu] ?? item.menu} · ${item.choice}`),
            series: [{ name: "Dipilih", values: data.menu.map((item) => item.count) }],
          }}
        />
        <Chart
          caption={`${period} · pesan masuk, WIB`}
          data={{
            title: "Aktivitas per jam",
            kind: "bar",
            labels: data.hours.map((_, hour) => `${String(hour).padStart(2, "0")}:00`),
            series: [{ name: "Pesan masuk", values: data.hours }],
          }}
        />
      </div>
    </>
  );
}
