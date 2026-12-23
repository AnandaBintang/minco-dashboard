// Stored Minco Plan activities: replacing them on import, reading them for pages.
import type { Pool } from "mysql2/promise";
import { insertRows, select, transaction } from "./db.ts";
import type { Activity, Plan } from "./minco-import.ts";

/** Replaces every month present in the plan, all or nothing. */
export async function savePlan(db: Pool, plan: Plan, now = new Date()): Promise<void> {
  const columns = ["month", "week", "date", "sheet_row", "type", "pillar", "campaign", "assigned_by", "wording",
    "other_asset", "executor", "execute_status", "shared_by", "share_status", "notes", "imported_at"];
  const rows = plan.activities.map((a) => [a.month, a.week, a.date, a.sheetRow, a.type, a.pillar, a.campaign, a.assignedBy,
    a.wording, a.otherAsset, a.executor, a.executeStatus, a.sharedBy, a.shareStatus, a.notes, now.toISOString()]);
  await transaction(db, async (connection) => {
    for (const month of plan.months) await connection.query("DELETE FROM activities WHERE month = ?", [month]);
    await insertRows(connection, "activities", columns, rows);
  });
}

/** Empty strings mean "no filter". */
export type Filter = { month: string; week: string; executor: string; type: string; pillar: string; status: string; share: string };

export async function listActivities(db: Pool, filter: Filter): Promise<Activity[]> {
  const conditions = ["month = ?"];
  const values = [filter.month];
  for (const [column, value] of [["week", filter.week], ["executor", filter.executor], ["type", filter.type], ["pillar", filter.pillar]]) {
    if (value) {
      conditions.push(`${column} = ?`);
      values.push(value);
    }
  }
  if (filter.status === "done" || filter.status === "pending") {
    conditions.push("execute_status = ?");
    values.push(filter.status === "done" ? "done" : "");
  }
  if (filter.share === "shared" || filter.share === "hold" || filter.share === "none") {
    conditions.push("share_status = ?");
    values.push(filter.share === "none" ? "" : filter.share);
  }
  return select<Activity>(
    db,
    `SELECT month, week, date, sheet_row AS sheetRow, type, pillar, campaign, assigned_by AS assignedBy,
      wording, other_asset AS otherAsset, executor, execute_status AS executeStatus, shared_by AS sharedBy,
      share_status AS shareStatus, notes
      FROM activities WHERE ${conditions.join(" AND ")} ORDER BY week, date IS NULL, date, sheet_row`,
    values,
  );
}

/** The month and week to show first: the one holding today, or the latest before it. */
export async function currentWeek(db: Pool, today: string): Promise<{ month: string; week: string } | null> {
  type Week = { month: string; week: number };
  const [dated] = await select<Week>(db, "SELECT month, week FROM activities WHERE date <= ? ORDER BY date DESC, month DESC LIMIT 1", [today]);
  const row = dated ?? (await select<Week>(db, "SELECT month, week FROM activities ORDER BY month, week LIMIT 1"))[0];
  return row ? { month: row.month, week: String(row.week) } : null;
}

/** Dated activities on Monday-to-Sunday weeks; weeks without any are left out. */
export function calendarWeeks(activities: Activity[]): { date: string; items: Activity[] }[][] {
  const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
  const byDate = Map.groupBy(activities.filter((activity) => activity.date), (activity) => activity.date!);
  const mondays = new Set([...byDate.keys()].sort().map((date) => addDays(date, -((new Date(date).getUTCDay() + 6) % 7))));
  return [...mondays].map((monday) =>
    Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((date) => ({ date, items: byDate.get(date) ?? [] })),
  );
}

export async function filterOptions(db: Pool, month: string) {
  const list = async (sql: string, ...values: string[]) => (await select<{ value: unknown }>(db, sql, values)).map((row) => String(row.value));
  const [imported] = await select<{ imported_at: string }>(db, "SELECT imported_at FROM activities WHERE month = ? LIMIT 1", [month]);
  return {
    months: await list("SELECT DISTINCT month AS value FROM activities ORDER BY value DESC"),
    weeks: await list("SELECT DISTINCT week AS value FROM activities WHERE month = ? ORDER BY value", month),
    executors: await list("SELECT DISTINCT executor AS value FROM activities WHERE executor <> '' ORDER BY value"),
    types: await list("SELECT DISTINCT type AS value FROM activities WHERE type <> '' ORDER BY value"),
    pillars: await list("SELECT DISTINCT pillar AS value FROM activities WHERE pillar <> '' ORDER BY value"),
    importedAt: imported?.imported_at,
  };
}
