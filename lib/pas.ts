// Storing imported PAS data, and reading the recap totals for pages.
import type { Pool } from "mysql2/promise";
import { insertRows, select, transaction } from "./db.ts";
import type { Recap } from "./pas-import.ts";
import type { Profile } from "./pas-profiles.ts";

/** Replaces all recap data and profiles together, all or nothing. */
export async function saveMembers(db: Pool, { recap, profiles }: { recap: Recap; profiles: Profile[] }, now = new Date()): Promise<void> {
  const imported = now.toISOString();
  await transaction(db, async (connection) => {
    for (const table of ["pas_volume_totals", "pas_totals", "pas_profiles"]) await connection.query(`DELETE FROM ${table}`);
    await insertRows(
      connection,
      "pas_profiles",
      ["region", "date", "name", "username", "followers", "niche", "gmv", "shopee", "volume", "imported_at"],
      profiles.map((m) => [m.region, m.date, m.name, m.username, m.followers, m.niche, m.gmv, Number(m.shopee), m.volume, imported]),
    );
    await insertRows(connection, "pas_totals", ["date", "total", "imported_at"], recap.days.map((day) => [day.date, day.total, imported]));
    await insertRows(
      connection,
      "pas_volume_totals",
      ["date", "volume", "total"],
      recap.days.flatMap((day) => day.volumes.map(({ volume, total }) => [day.date, volume, total])),
    );
  });
}

export type Total = { date: string; total: number };
/**
 * `since` is set when the change is not against the month just before: a month
 * (YYYY-MM) after a gap, or the first record's date for the first month.
 */
export type MonthChange = Total & { month: string; change: number; since: string | null };

/** Each record with its net change from the one before; the first has none. */
export async function dailyChanges(db: Pool): Promise<(Total & { change: number | null })[]> {
  const rows = await select<Total>(db, "SELECT date, total FROM pas_totals ORDER BY date");
  return rows.map((row, i) => ({ date: row.date, total: row.total, change: i ? row.total - rows[i - 1].total : null }));
}

/**
 * Each month's closing total against the previous recorded month's. The first
 * month has no predecessor, so it is measured from its own first record.
 */
export function monthlyChanges(days: Total[]): MonthChange[] {
  let previous = days[0]?.total ?? 0;
  const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
  const months = [...Map.groupBy(days, (day) => day.date.slice(0, 7))];
  return months.map(([month, records], i) => {
    const { date, total } = records[records.length - 1];
    const change = total - previous;
    previous = total;
    const before = months[i - 1]?.[0];
    const since = !before ? records[0].date : monthNumber(month) - monthNumber(before) > 1 ? before : null;
    return { month, date, total, change, since };
  });
}

/** The newest per Volume totals, which may be older than the newest total. */
export async function latestVolumes(db: Pool): Promise<{ date: string; volume: number; total: number }[]> {
  return select(
    db,
    `SELECT date, volume, total FROM pas_volume_totals
      WHERE date = (SELECT max(date) FROM pas_volume_totals) ORDER BY volume`,
  );
}

export async function recapImportedAt(db: Pool): Promise<string | undefined> {
  return (await select<{ imported_at: string }>(db, "SELECT imported_at FROM pas_totals LIMIT 1"))[0]?.imported_at;
}
