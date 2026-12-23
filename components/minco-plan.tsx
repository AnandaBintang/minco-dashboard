import { Chart } from "./chart.tsx";
import { mincoCharts } from "../lib/minco-charts.ts";
import type { Activity } from "../lib/minco-import.ts";
import { currentWeek, filterOptions, listActivities, type Filter } from "../lib/minco-plan.ts";
import { getDB } from "../lib/db.ts";

export type Query = Record<string, string | string[] | undefined>;

const utc = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleDateString("id-ID", { ...options, timeZone: "UTC" });
const monthLabel = (month: string) => utc(`${month}-01`, { month: "long", year: "numeric" });
const dayLabel = (date: string | null) =>
  date ? utc(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Tanggal tidak diketahui";

const shareLabels = { shared: "Shared", hold: "Hold", "": "Belum dibagikan" };

function readFilter(query: Query): Filter {
  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const filter = { month: one("month"), week: one("week"), executor: one("executor"), type: one("type"), status: one("status"), share: one("share") };
  if (filter.month) return filter;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return { ...filter, ...currentWeek(getDB(), today) };
}

function Select({ name, label, value, all, options }: { name: string; label: string; value: string; all?: string; options: [string, string][] }) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value} key={value}>
        {all && <option value="">{all}</option>}
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Item({ activity }: { activity: Activity }) {
  const details = [
    ["Pillar", activity.pillar],
    ["Campaign", activity.campaign],
    ["Diberikan oleh", activity.assignedBy],
    ["Dikerjakan oleh", activity.executor],
    ["Dibagikan oleh", activity.sharedBy],
    ["Wording", activity.wording],
    ["Aset lain", activity.otherAsset],
    ["Catatan", activity.notes],
  ];
  return (
    <details>
      <summary>
        <span className="type">{activity.type || "Tanpa tipe"}</span>
        <span className="campaign">{activity.campaign || "Tanpa nama"}</span>
        <span className="who">{activity.executor || "Belum ada pelaksana"}</span>
        <span className={`badge ${activity.executeStatus || "pending"}`}>{activity.executeStatus ? "Selesai" : "Belum"}</span>
        <span className={`badge ${activity.shareStatus || "pending"}`}>{shareLabels[activity.shareStatus]}</span>
      </summary>
      <dl>
        {details.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value || "-"}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function MincoPlan({ query }: { query: Query }) {
  const filter = readFilter(query);
  if (!filter.month) return <p className="card empty">Belum ada data.</p>;

  const db = getDB();
  const { months, weeks, executors, types, importedAt } = filterOptions(db, filter.month);
  // The week selector still holds the old month's choice after changing month.
  if (!weeks.includes(filter.week)) filter.week = "";
  const activities = listActivities(db, filter);
  const days = Map.groupBy(activities, (activity) => `${activity.week}|${activity.date ?? ""}`);
  const monthActivities = filter.week ? listActivities(db, { ...filter, week: "" }) : activities;
  const charts = mincoCharts(activities, monthActivities, weeks);
  const imported = importedAt
    ? `data diimpor ${new Date(importedAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })}`
    : "";
  const caption = (week: string) =>
    [monthLabel(filter.month), week ? `Minggu ${week}` : "semua minggu", imported].filter(Boolean).join(" · ");
  const same = (values: string[]) => values.map((value): [string, string] => [value, value]);

  return (
    <>
      <form className="card filters" method="get">
        <Select name="month" label="Bulan" value={filter.month} options={months.map((month) => [month, monthLabel(month)])} />
        <Select name="week" label="Minggu" value={filter.week} all="Semua minggu" options={weeks.map((week) => [week, `Minggu ${week}`])} />
        <Select name="executor" label="Minco" value={filter.executor} all="Semua" options={same(executors)} />
        <Select name="type" label="Tipe" value={filter.type} all="Semua" options={same(types)} />
        <Select name="status" label="Pelaksanaan" value={filter.status} all="Semua" options={[["done", "Selesai"], ["pending", "Belum"]]} />
        <Select name="share" label="Sharing" value={filter.share} all="Semua" options={[["shared", "Shared"], ["hold", "Hold"], ["none", "Belum dibagikan"]]} />
        <button type="submit">Terapkan</button>
      </form>
      <p className="note">
        {activities.length} aktivitas
        {imported && ` · ${imported}`}
      </p>
      {activities.length === 0 && <p className="card empty">Tidak ada aktivitas untuk filter ini.</p>}
      {monthActivities.length > 0 && (
        <div className="charts">
          {activities.length > 0 &&
            [charts.execution, charts.sharing, charts.perExecutor, charts.perPillar].map((data) => (
              <Chart key={data.title} data={data} caption={caption(filter.week)} />
            ))}
          <Chart data={charts.trend} caption={caption("")} />
        </div>
      )}
      {[...days].map(([key, items]) => (
        <section key={key} className="card day">
          <h2>
            {dayLabel(items[0].date)} <small>Minggu {items[0].week}</small>
          </h2>
          {items.map((activity) => (
            <Item key={`${activity.week}-${activity.sheetRow}`} activity={activity} />
          ))}
        </section>
      ))}
    </>
  );
}
