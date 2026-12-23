// Reading member profiles: the directory and the community's make-up.
import type { Pool } from "mysql2/promise";
import { select } from "./db.ts";
import { paginate } from "./paginate.ts";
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

export async function searchMembers(db: Pool, filter: MemberFilter, asked: number): Promise<{ total: number; page: number; pages: number; members: Member[] }> {
  const conditions = ["1"];
  const values: (string | number)[] = [];
  const add = (condition: string, ...parameters: (string | number)[]) => {
    conditions.push(condition);
    values.push(...parameters);
  };
  const query = filter.q.trim().replace(/^@/, "");
  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    // Backslash is MySQL's default LIKE escape.
    add("(name LIKE ? OR username LIKE ?)", pattern, pattern);
  }
  if (filter.region) add("region = ?", filter.region);
  if (filter.niche) add("niche = ?", filter.niche);
  if (filter.platform === "shopee" || filter.platform === "tiktok") add("shopee = ?", Number(filter.platform === "shopee"));
  if (filter.volume) add("volume = ?", Number(filter.volume) || 0);

  const where = conditions.join(" AND ");
  const [{ n: total }] = await select<{ n: number }>(db, `SELECT count(*) AS n FROM pas_profiles WHERE ${where}`, values);
  const { page, pages, offset } = paginate(total, pageSize, asked);
  const members = await select<Member>(
    db,
    `SELECT region, name, username, followers, niche, gmv, shopee, volume FROM pas_profiles
      WHERE ${where} ORDER BY name, id LIMIT ? OFFSET ?`,
    [...values, pageSize, offset],
  );
  return { total, page, pages, members };
}

export async function memberOptions(db: Pool) {
  const list = async (column: "region" | "niche" | "volume") =>
    (await select<{ value: unknown }>(db, `SELECT DISTINCT ${column} AS value FROM pas_profiles WHERE LENGTH(${column}) > 0 ORDER BY value`))
      .map((row) => String(row.value));
  return { regions: await list("region"), niches: await list("niche"), volumes: await list("volume") };
}

/** How many profiles there are, the sheets' data dates and the import time. */
export async function profileSummary(db: Pool) {
  const [summary] = await select<{ count: number; first: string | null; last: string | null; importedAt: string | null }>(
    db,
    "SELECT count(*) AS count, min(date) AS first, max(date) AS last, max(imported_at) AS importedAt FROM pas_profiles",
  );
  return summary;
}

export type Distribution = { title: string; entries: [string, number][] };

export async function distributions(db: Pool): Promise<Distribution[]> {
  const members = await select<Member>(db, "SELECT region, followers, niche, gmv, shopee, volume FROM pas_profiles ORDER BY id");
  const { volumes } = await memberOptions(db);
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
    count("PAS Volume", (m) => (m.volume ? `Vol ${roman[m.volume - 1]}` : ""), volumes.map((v) => `Vol ${roman[Number(v) - 1]}`)),
    count("GMV TikTok", (m) => m.gmv, gmvRanges),
    count("Followers", (m) => (m.followers === null ? "" : brackets.find(([from]) => m.followers! >= from)![1]), brackets.map(([, label]) => label).reverse()),
  ];
}
