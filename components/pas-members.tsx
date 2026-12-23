import { Chart } from "./chart.tsx";
import { getDB } from "../lib/db.ts";
import { formatDate, importedLabel, monthLabel } from "../lib/format.ts";
import type { ChartData } from "../lib/minco-charts.ts";
import { dailyChanges, latestVolumes, monthlyChanges, recapImportedAt } from "../lib/pas.ts";

const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const number = (value: number) => value.toLocaleString("id-ID");
const signed = (value: number | null) => (value === null ? "-" : value > 0 ? `+${number(value)}` : number(value));
const longDate = (date: string) => formatDate(date, { day: "numeric", month: "long", year: "numeric" });
const shortDate = (date: string) => formatDate(date, { day: "numeric", month: "short", year: "numeric" });

function Changes({ title, label, rows }: { title: string; label: string; rows: [string, number, number | null][] }) {
  return (
    <details className="card changes">
      <summary>{title}</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col">Total</th>
            <th scope="col">Perubahan bersih</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, total, change]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{number(total)}</td>
              <td>{signed(change)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function PASMembers() {
  const db = getDB();
  const days = dailyChanges(db);
  const importedAt = recapImportedAt(db);
  if (days.length === 0 || !importedAt) return <p className="card empty">Belum ada data.</p>;

  const latest = days[days.length - 1];
  const previous = days.at(-2);
  const months = monthlyChanges(days).map((entry) => ({
    ...entry,
    label: entry.since
      ? `${monthLabel(entry.month)} (sejak ${entry.since.length > 7 ? longDate(entry.since) : monthLabel(entry.since)})`
      : monthLabel(entry.month),
  }));
  const volumes = latestVolumes(db);
  const imported = importedLabel(importedAt);
  const period = `${shortDate(days[0].date)} – ${shortDate(latest.date)}`;
  const caption = `${period} · ${imported}`;

  const trend: ChartData = {
    title: "Total anggota PAS",
    kind: "line",
    labels: days.map((day) => shortDate(day.date)),
    series: [{ name: "Total", values: days.map((day) => day.total) }],
  };
  const monthly: ChartData = {
    title: "Perubahan bersih per bulan",
    kind: "bar",
    labels: months.map((month) => month.label),
    series: [{ name: "Perubahan", values: months.map((month) => month.change) }],
  };
  const perVolume: ChartData = {
    title: "Total per PAS Volume",
    kind: "bar",
    labels: volumes.map((entry) => `Vol ${roman[entry.volume - 1]}`),
    series: [{ name: "Anggota", values: volumes.map((entry) => entry.total) }],
  };

  return (
    <>
      <section className="card total">
        <p>
          Total resmi <strong>{number(latest.total)}</strong> anggota per {longDate(latest.date)}
        </p>
        {previous && (
          <p>
            {signed(latest.change)} dari catatan sebelumnya ({longDate(previous.date)})
          </p>
        )}
        <p className="note">Dari rekap kuartalan · {imported}</p>
      </section>
      <div className="charts">
        <Chart data={trend} caption={caption} />
        <Chart data={monthly} caption={caption} />
        {volumes.length > 0 && <Chart data={perVolume} caption={`per ${longDate(volumes[0].date)} · ${imported}`} />}
      </div>
      <Changes title="Perubahan per bulan" label="Bulan" rows={months.map((m): [string, number, number] => [m.label, m.total, m.change]).reverse()} />
      <Changes title="Perubahan per hari" label="Tanggal" rows={days.map((d): [string, number, number | null] => [shortDate(d.date), d.total, d.change]).reverse()} />
      <p className="note">Perubahan dihitung dari selisih total antar tanggal yang tercatat, bukan jumlah anggota masuk atau keluar.</p>
    </>
  );
}
