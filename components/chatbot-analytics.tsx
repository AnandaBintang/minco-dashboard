import { Chart } from "./chart.tsx";
import type { Query } from "./select.tsx";
import { Segmented, Stats } from "./ui.tsx";
import { analytics, periods } from "../lib/analytics.ts";
import { readChatbot } from "../lib/chatbot.ts";
import { dayMonth, longDate, number } from "../lib/format.ts";

/** The log keeps menu ids; these are their names in the chatbot's configs/faq.json. */
const menuNames: Record<string, string> = {
  main: "Menu utama",
  komunitas: "Komunitas PAS",
  agency: "Agency",
  campaign: "Campaign & TAP/SAP",
  reporting: "Reporting Campaign",
};

const base = "/chatbot-analytics";
const views = [
  ["", "Ringkasan"],
  ["/conversations", "Riwayat percakapan"],
  ["/unrecognized", "Pesan tidak dikenali"],
] as const;

/** Moves between the chatbot's three views. */
export const ChatbotTabs = ({ current }: { current: (typeof views)[number][0] }) => (
  <Segmented label="Chatbot" options={views.map(([path, text]) => ({ href: base + path, text, current: path === current }))} />
);

export async function ChatbotAnalytics({ query }: { query: Query }) {
  const length = periods.find((days) => String(days) === query.days) ?? 30;
  const data = await readChatbot((db) => analytics(db, length));
  if (!data) return <p className="card empty">Belum ada data.</p>;

  const period = `${longDate(data.from)} – ${longDate(data.to)}`;
  const labels = data.days.map((day) => dayMonth(day.day));

  return (
    <>
      <div className="section-head">
        <p className="note">
          Pencatatan sejak {longDate(data.since)} · pesan terakhir {longDate(data.latest)} · menampilkan {period}
        </p>
        <Segmented label="Periode" options={periods.map((days) => ({ href: `?days=${days}`, text: `${days} hari`, current: days === length }))} />
      </div>
      <Stats
        items={[
          { value: number(data.conversations), label: "percakapan" },
          { value: number(data.creators), label: "kreator unik" },
          { value: number(data.helpRequests), label: "permintaan bantuan" },
        ]}
      />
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
            horizontal: true,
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
