// Reading member profiles: the directory and the community's make-up.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { gmvRanges, roman } from "./pas-profiles.ts";

export const unknown = "Tidak diketahui";
export const platforms = { shopee: "TikTok & Shopee", tiktok: "TikTok saja" };

export type Member = {
  region: string;
  name: string;
  username: string;
  followers: number | null;
  niche: string;
  gmv: string;
  shopee: number;
  volume: number | null;
};

/** Empty strings mean "no filter". */
export type MemberFilter = { q: string; region: string; niche: string; platform: string; volume: string };

export const pageSize = 50;

/** A page number out of range, or not a number, is moved to the nearest page. */
export function searchMembers(db: DatabaseSync, filter: MemberFilter, asked: number): { total: number; page: number; pages: number; members: Member[] } {
  const conditions = ["1"];
  const values: SQLInputValue[] = [];
  const add = (condition: string, ...parameters: SQLInputValue[]) => {
    conditions.push(condition);
    values.push(...parameters);
  };
  const query = filter.q.trim().replace(/^@/, "");
  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    add("(name LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\')", pattern, pattern);
  }
  if (filter.region) add("region = ?", filter.region);
  if (filter.niche) add("niche = ?", filter.niche);
  if (filter.platform === "shopee" || filter.platform === "tiktok") add("shopee = ?", Number(filter.platform === "shopee"));
  if (filter.volume) add("volume = ?", Number(filter.volume));

  const where = conditions.join(" AND ");
  const total = db.prepare(`SELECT count(*) AS n FROM pas_profiles WHERE ${where}`).get(...values)!.n as number;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(asked) || 1));
  const members = db
    .prepare(`SELECT region, name, username, followers, niche, gmv, shopee, volume FROM pas_profiles
      WHERE ${where} ORDER BY name COLLATE NOCASE, id LIMIT ? OFFSET ?`)
    .all(...values, pageSize, (page - 1) * pageSize) as unknown as Member[];
  return { total, page, pages, members };
}

export function memberOptions(db: DatabaseSync) {
  const list = (column: "region" | "niche" | "volume") =>
    db
      .prepare(`SELECT DISTINCT ${column} AS value FROM pas_profiles WHERE ${column} IS NOT NULL AND ${column} <> '' ORDER BY value`)
      .all()
      .map((row) => String(row.value));
  return { regions: list("region"), niches: list("niche"), volumes: list("volume") };
}

/** How many profiles there are, the sheets' data dates and the import time. */
export function profileSummary(db: DatabaseSync) {
  return db
    .prepare("SELECT count(*) AS count, min(date) AS first, max(date) AS last, max(imported_at) AS importedAt FROM pas_profiles")
    .get() as unknown as { count: number; first: string | null; last: string | null; importedAt: string | null };
}

export type Distribution = { title: string; entries: [string, number][] };

export function distributions(db: DatabaseSync): Distribution[] {
  const members = db.prepare("SELECT region, followers, niche, gmv, shopee, volume FROM pas_profiles").all() as unknown as Member[];
  /** `order` fixes the categories; otherwise the largest comes first. Unknown is last. */
  const count = (title: string, key: (member: Member) => string, order?: string[]): Distribution => {
    const counts = new Map<string, number>(order?.map((label) => [label, 0]));
    for (const member of members) {
      const label = key(member) || unknown;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const entries = [...counts];
    if (!order) entries.sort(([, a], [, b]) => b - a);
    entries.sort(([a], [b]) => Number(a === unknown) - Number(b === unknown));
    return { title, entries };
  };
  const brackets: [number, string][] = [
    [100_000, "100.000+"], [50_000, "50.000 - 99.999"], [10_000, "10.000 - 49.999"], [1_000, "1.000 - 9.999"], [0, "< 1.000"],
  ];
  return [
    count("Wilayah", (m) => m.region),
    count("Niche", (m) => m.niche),
    count("Platform", (m) => (m.shopee ? platforms.shopee : platforms.tiktok)),
    count("PAS Volume", (m) => (m.volume ? `Vol ${roman[m.volume - 1]}` : ""), memberOptions(db).volumes.map((v) => `Vol ${roman[Number(v) - 1]}`)),
    count("GMV TikTok", (m) => m.gmv, gmvRanges),
    count("Followers", (m) => (m.followers === null ? "" : brackets.find(([from]) => m.followers! >= from)![1]), brackets.map(([, label]) => label).reverse()),
  ];
}
