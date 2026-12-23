import { Chart } from "./chart.tsx";
import { FilterForm } from "./filter-form.tsx";
import { Select, type Query } from "./select.tsx";
import { ActiveFilters, Icon, Segmented, Stats } from "./ui.tsx";
import { mincoCharts } from "../lib/minco-charts.ts";
import type { Activity } from "../lib/minco-import.ts";
import { calendarWeeks, currentWeek, filterOptions, listActivities, type Filter } from "../lib/minco-plan.ts";
import { getDB } from "../lib/db.ts";
import { formatDate, importedLabel, monthLabel, number } from "../lib/format.ts";

const dayLabel = (date: string | null) =>
  date ? formatDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Tanggal tidak diketahui";

const shareLabels = { shared: "Shared", hold: "Hold", "": "Belum dibagikan" };
const statusOptions: [string, string][] = [["done", "Selesai"], ["pending", "Belum"]];
const shareOptions: [string, string][] = [["shared", "Shared"], ["hold", "Hold"], ["none", "Belum dibagikan"]];

const jakartaToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

async function readFilter(query: Query): Promise<Filter> {
  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const filter = {
    month: one("month"), week: one("week"), executor: one("executor"), type: one("type"),
    pillar: one("pillar"), status: one("status"), share: one("share"),
  };
  return filter.month ? filter : { ...filter, ...(await currentWeek(await getDB(), jakartaToday())) };
}

const panelId = (activity: Activity) => `aktivitas-${activity.week}-${activity.sheetRow}`;

const Badges = ({ activity }: { activity: Activity }) => (
  <>
    <span className={`badge ${activity.executeStatus || "pending"}`}>{activity.executeStatus ? "Selesai" : "Belum"}</span>{" "}
    <span className={`badge ${activity.shareStatus || "pending"}`}>{shareLabels[activity.shareStatus]}</span>
  </>
);

/** Opens the activity's panel; the browser handles Escape and clicking outside. */
function Row({ activity }: { activity: Activity }) {
  return (
    <button type="button" className="row" popoverTarget={panelId(activity)}>
      <span className="type">{activity.type || "Tanpa tipe"}</span>{" "}
      <span className="campaign">{activity.campaign || "Tanpa nama"}</span>{" "}
      <span className="who">{activity.executor || "Belum ada pelaksana"}</span>{" "}
      <span className="badges"><Badges activity={activity} /></span>
    </button>
  );
}

function Panel({ activity }: { activity: Activity }) {
  const id = panelId(activity);
  const details = [
    ["Tanggal", dayLabel(activity.date)],
    ["Pillar", activity.pillar],
    ["Diberikan oleh", activity.assignedBy],
    ["Dikerjakan oleh", activity.executor],
    ["Dibagikan oleh", activity.sharedBy],
    ["Wording", activity.wording],
    ["Aset lain", activity.otherAsset],
    ["Catatan", activity.notes],
  ];
  return (
    <div className="panel" id={id} popover="auto" role="dialog" aria-labelledby={`${id}-judul`}>
      <header>
        <p>{activity.type || "Tanpa tipe"}</p>
        <h2 id={`${id}-judul`}>{activity.campaign || "Tanpa nama"}</h2>
        <p className="badges"><Badges activity={activity} /></p>
        <button type="button" className="close" popoverTarget={id} popoverTargetAction="hide" aria-label="Tutup"><Icon name="close" /></button>
      </header>
      <dl>
        {details.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value || "-"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function List({ activities }: { activities: Activity[] }) {
  const days = Map.groupBy(activities, (activity) => `${activity.week}|${activity.date ?? ""}`);
  return [...days].map(([key, items]) => (
    <section key={key} className="card day">
      <h3>
        {dayLabel(items[0].date)} <small>Minggu {items[0].week} · {items.length} aktivitas</small>
      </h3>
      {items.map((activity) => <Row key={panelId(activity)} activity={activity} />)}
    </section>
  ));
}

function Calendar({ activities }: { activities: Activity[] }) {
  const today = jakartaToday();
  const undated = activities.filter((activity) => !activity.date);
  return (
    <>
      {calendarWeeks(activities).map((week) => (
        <ol key={week[0].date} className="card week">
          {week.map(({ date, items }) => (
            <li key={date} className={items.length === 0 ? "quiet" : undefined} aria-current={date === today ? "date" : undefined}>
              <h3>
                <span>{formatDate(date, { weekday: "short" })}</span> <b>{Number(date.slice(8))}</b> <span>{formatDate(date, { month: "short" })}</span>
              </h3>
              {items.map((activity) => (
                <button key={panelId(activity)} type="button" className={`event ${activity.executeStatus || "pending"}`} popoverTarget={panelId(activity)}>
                  <b>{activity.campaign || "Tanpa nama"}</b>{" "}
                  <span>{[activity.type, activity.executor].filter(Boolean).join(" · ")}</span>{" "}
                  <span>{activity.executeStatus ? "Selesai" : "Belum"}</span>
                </button>
              ))}
            </li>
          ))}
        </ol>
      ))}
      {undated.length > 0 && (
        <section className="card day">
          <h3>Tanggal tidak diketahui</h3>
          {undated.map((activity) => <Row key={panelId(activity)} activity={activity} />)}
        </section>
      )}
    </>
  );
}

export async function MincoPlan({ query }: { query: Query }) {
  const filter = await readFilter(query);
  if (!filter.month) return <p className="card empty">Belum ada data.</p>;

  const db = await getDB();
  const { months, weeks, executors, types, pillars, importedAt } = await filterOptions(db, filter.month);
  // The week selector still holds the old month's choice after changing month.
  if (!weeks.includes(filter.week)) filter.week = "";
  const calendar = query.view === "calendar";
  const href = (change: Partial<Filter>, view = calendar) => `?${new URLSearchParams({ ...filter, ...change, ...(view && { view: "calendar" }) })}`;

  const activities = await listActivities(db, filter);
  const monthActivities = filter.week ? await listActivities(db, { ...filter, week: "" }) : activities;
  const charts = mincoCharts(activities, monthActivities, weeks);
  /** Clicking a part of a chart filters by it; clicking the chosen part again clears it. */
  const linked = ({ filter: { key, values }, ...data }: (typeof charts)["trend"]) => ({
    ...data,
    links: values.map((value) => (value === null ? null : `${href({ [key]: filter[key] === value ? "" : value })}#aktivitas`)),
  });

  const imported = importedAt ? importedLabel(importedAt) : "";
  const caption = (week: string) =>
    [monthLabel(filter.month), week ? `Minggu ${week}` : "semua minggu", imported].filter(Boolean).join(" · ");
  const same = (values: string[]) => values.map((value): [string, string] => [value, value]);
  const text = (options: [string, string][], value: string) => options.find(([option]) => option === value)?.[1] ?? value;
  const active = (
    [
      ["week", `Minggu ${filter.week}`],
      ["executor", `Minco: ${filter.executor}`],
      ["type", `Tipe: ${filter.type}`],
      ["pillar", `Pillar: ${filter.pillar}`],
      ["status", `Pelaksanaan: ${text(statusOptions, filter.status)}`],
      ["share", `Sharing: ${text(shareOptions, filter.share)}`],
    ] as const
  ).filter(([key]) => filter[key]);

  const share = (matches: (activity: Activity) => boolean) => {
    const count = activities.filter(matches).length;
    return { value: number(count), share: activities.length ? count / activities.length : 0 };
  };

  return (
    <>
      <FilterForm>
        {calendar && <input type="hidden" name="view" value="calendar" />}
        <Select name="month" label="Bulan" value={filter.month} options={months.map((month) => [month, monthLabel(month)])} />
        <Select name="week" label="Minggu" value={filter.week} all="Semua minggu" options={weeks.map((week) => [week, `Minggu ${week}`])} />
        <Select name="executor" label="Minco" value={filter.executor} all="Semua" options={same(executors)} />
        <Select name="type" label="Tipe" value={filter.type} all="Semua" options={same(types)} />
        <Select name="pillar" label="Pillar" value={filter.pillar} all="Semua" options={same(pillars)} />
        <Select name="status" label="Pelaksanaan" value={filter.status} all="Semua" options={statusOptions} />
        <Select name="share" label="Sharing" value={filter.share} all="Semua" options={shareOptions} />
      </FilterForm>
      <ActiveFilters filters={active.map(([key, label]) => ({ text: label, href: href({ [key]: "" }) }))} />

      {activities.length > 0 && (
        <Stats
          items={[
            { value: number(activities.length), label: "aktivitas" },
            { label: "selesai", ...share((activity) => activity.executeStatus === "done") },
            { label: "sudah dibagikan", ...share((activity) => activity.shareStatus === "shared") },
            { label: "di-hold", ...share((activity) => activity.shareStatus === "hold") },
          ]}
        />
      )}
      {monthActivities.length > 0 && (
        <div className="charts">
          {activities.length > 0 &&
            [charts.execution, charts.sharing, charts.perExecutor, charts.perPillar].map((data) => (
              <Chart key={data.title} data={linked(data)} caption={caption(filter.week)} />
            ))}
          <Chart key="trend" data={linked(charts.trend)} caption={caption("")} />
        </div>
      )}

      <div className="section-head" id="aktivitas">
        <div>
          <h2>Aktivitas</h2>
          <p className="note">{activities.length} aktivitas · {caption(filter.week)}</p>
        </div>
        <Segmented
          label="Tampilan"
          options={[
            { text: "Daftar", href: `${href({}, false)}#aktivitas`, current: !calendar },
            { text: "Kalender", href: `${href({}, true)}#aktivitas`, current: calendar },
          ]}
        />
      </div>
      {activities.length === 0 && <p className="card empty">Tidak ada aktivitas untuk filter ini.</p>}
      {calendar ? <Calendar activities={activities} /> : <List activities={activities} />}
      {activities.map((activity) => <Panel key={panelId(activity)} activity={activity} />)}
    </>
  );
}
