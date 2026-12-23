// Turns the listed Activities into the numbers each Minco Plan chart shows.
import type { Activity } from "./minco-import.ts";

export type ChartData = {
  title: string;
  kind: "doughnut" | "bar" | "line";
  labels: string[];
  series: { name: string; values: number[] }[];
};

const done = (activities: Activity[]) => activities.filter((activity) => activity.executeStatus === "done").length;

/** Groups by a field, largest first, with blank values under `blank` at the end. */
function groupBy(activities: Activity[], field: "executor" | "pillar", blank: string) {
  return [...Map.groupBy(activities, (activity) => activity[field])]
    .sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y.length - x.length || a.localeCompare(b))
    .map(([name, items]) => ({ label: name || blank, items }));
}

/**
 * `listed` follows every page filter. `month` follows all but the week, so the
 * weekly trend has more than one point. `weekNumbers` are all weeks of the
 * month, so that a week without matches shows as zero.
 */
export function mincoCharts(listed: Activity[], month: Activity[], weekNumbers: string[]) {
  const share = (status: Activity["shareStatus"]) => listed.filter((activity) => activity.shareStatus === status).length;
  const executors = groupBy(listed, "executor", "Belum ada pelaksana");
  const pillars = groupBy(listed, "pillar", "Tanpa pillar");
  const byWeek = Map.groupBy(month, (activity) => activity.week);
  const weeks = weekNumbers.map((week): [number, Activity[]] => [Number(week), byWeek.get(Number(week)) ?? []]);
  const planned = (groups: Activity[][]) => [
    { name: "Direncanakan", values: groups.map((items) => items.length) },
    { name: "Selesai", values: groups.map(done) },
  ];

  const execution: ChartData = {
    title: "Status pelaksanaan",
    kind: "doughnut",
    labels: ["Selesai", "Belum"],
    series: [{ name: "Aktivitas", values: [done(listed), listed.length - done(listed)] }],
  };
  const sharing: ChartData = {
    title: "Status sharing",
    kind: "doughnut",
    labels: ["Shared", "Hold", "Belum dibagikan"],
    series: [{ name: "Aktivitas", values: [share("shared"), share("hold"), share("")] }],
  };
  const perExecutor: ChartData = {
    title: "Rencana vs selesai per Minco",
    kind: "bar",
    labels: executors.map((group) => group.label),
    series: planned(executors.map((group) => group.items)),
  };
  const perPillar: ChartData = {
    title: "Aktivitas per pillar",
    kind: "bar",
    labels: pillars.map((group) => group.label),
    series: [{ name: "Aktivitas", values: pillars.map((group) => group.items.length) }],
  };
  const trend: ChartData = {
    title: "Tren aktivitas mingguan",
    kind: "line",
    labels: weeks.map(([week]) => `Minggu ${week}`),
    series: planned(weeks.map(([, items]) => items)),
  };
  return { execution, sharing, perExecutor, perPillar, trend };
}
