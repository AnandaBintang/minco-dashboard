// Storing imported PAS data, and reading the recap totals for pages.
import type { DatabaseSync } from "node:sqlite";
import type { Recap } from "./pas-import.ts";
import type { Profile } from "./pas-profiles.ts";

/** Replaces all recap data and profiles together, all or nothing. */
export function saveMembers(db: DatabaseSync, { recap, profiles }: { recap: Recap; profiles: Profile[] }, now = new Date()): void {
  const insertProfile = db.prepare(`INSERT INTO pas_profiles(region, date, name, username, followers, niche, gmv, shopee, volume, imported_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const insert = db.prepare("INSERT INTO pas_totals(date, total, imported_at) VALUES (?,?,?)");
  const insertVolume = db.prepare("INSERT INTO pas_volume_totals(date, volume, total) VALUES (?,?,?)");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec("DELETE FROM pas_volume_totals; DELETE FROM pas_totals; DELETE FROM pas_profiles");
    for (const m of profiles) {
      insertProfile.run(m.region, m.date, m.name, m.username, m.followers, m.niche, m.gmv, Number(m.shopee), m.volume, now.toISOString());
    }
    for (const day of recap.days) {
      insert.run(day.date, day.total, now.toISOString());
      for (const { volume, total } of day.volumes) insertVolume.run(day.date, volume, total);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export type Total = { date: string; total: number };
/**
 * `since` is set when the change is not against the month just before: a month
 * (YYYY-MM) after a gap, or the first record's date for the first month.
 */
export type MonthChange = Total & { month: string; change: number; since: string | null };

/** Each record with its net change from the one before; the first has none. */
export function dailyChanges(db: DatabaseSync): (Total & { change: number | null })[] {
  const rows = db.prepare("SELECT date, total FROM pas_totals ORDER BY date").all() as unknown as Total[];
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
export function latestVolumes(db: DatabaseSync): { date: string; volume: number; total: number }[] {
  return db
    .prepare(`SELECT date, volume, total FROM pas_volume_totals
      WHERE date = (SELECT max(date) FROM pas_volume_totals) ORDER BY volume`)
    .all() as unknown as { date: string; volume: number; total: number }[];
}

export function recapImportedAt(db: DatabaseSync): string | undefined {
  return db.prepare("SELECT imported_at FROM pas_totals LIMIT 1").get()?.imported_at as string | undefined;
}
