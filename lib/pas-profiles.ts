// Reads the regional profile sheets of the PAS Members workbook: every sheet
// that is not a quarterly recap. Row 1 is the data date, row 2 the header.
import type { Sheet } from "./minco-import.ts";

export const gmvRanges = ["< 1 juta", "1 - 10 juta", "10 - 50 juta", "50 - 100 juta", "> 100 juta"];
export const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/** Contact numbers, addresses and gender are deliberately not kept. */
export type Profile = {
  region: string;
  date: string | null; // YYYY-MM-DD of the sheet
  name: string;
  username: string; // without "@"
  followers: number | null;
  niche: string;
  gmv: string;
  shopee: boolean;
  volume: number | null;
};

export type Profiles = { profiles: Profile[]; warnings: string[] };

const months = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

const columns = {
  name: ["NAMA", "NAMA LENGKAP"],
  username: ["USERNAME", "USERNAME AKUN TIKTOK"],
  followers: ["FOLLOWERS", "JUMLAH FOLLOWERS"],
  niche: ["NICHE"],
  gmv: ["GMV TIKTOK"],
  shopee: ["KREATOR SHOPEE?"],
  volume: ["PAS VOL"],
};

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());

/** A whole number, or a decimal with "k"/"rb"/"ribu". undefined: do not guess. */
function followerCount(value: unknown): number | null | undefined {
  if (value === null || value === undefined || text(value) === "") return null;
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? value : undefined;
  if (typeof value !== "string") return undefined;
  const written = value.trim();
  if (/^\d+$/.test(written)) return Number(written);
  const short = /^(\d+(?:[.,]\d{1,2})?)\s*(?:k|rb|ribu)$/i.exec(written);
  return short ? Math.round(Number(short[1].replace(",", ".")) * 1000) : undefined;
}

/** "Vol. VII" or "VII (Tujuh)". */
function volumeNumber(value: string): number | null | undefined {
  if (!value) return null;
  const numeral = /^(?:Vol\.?\s*)?([IVX]+)(?:\s*\([A-Za-z ]+\))?$/i.exec(value)?.[1].toUpperCase();
  const volume = roman.indexOf(numeral ?? "") + 1;
  return volume || undefined;
}

/** "14 OCTOBER 2026" */
function sheetDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const written = /^(\d{1,2}) ([A-Z]+) (\d{4})$/.exec(text(value).toUpperCase());
  const month = written ? months.indexOf(written[2]) : -1;
  if (!written || month < 0) return null;
  return `${written[3]}-${String(month + 1).padStart(2, "0")}-${written[1].padStart(2, "0")}`;
}

/** Parses every regional sheet, or throws when one has an unexpected layout. */
export function parseProfiles(sheets: Sheet[]): Profiles {
  const regions = sheets.filter((sheet) => !/^Q[1-4]$/.test(sheet.sheet.trim()));
  if (regions.length === 0) throw new Error("no regional profile sheet");

  const profiles: Profile[] = [];
  const warnings: string[] = [];
  const usernames = new Map<string, string[]>(); // username -> "Region row"

  for (const { sheet, data } of regions) {
    const region = sheet.trim();
    const header = (data[1] ?? []).map((cell) => text(cell).toUpperCase());
    const at = Object.fromEntries(
      Object.entries(columns).map(([field, names]) => {
        const column = header.findIndex((value) => names.includes(value));
        if (column < 0) throw new Error(`sheet "${region}": no "${names[0]}" column in row 2`);
        return [field, column];
      }),
    ) as Record<keyof typeof columns, number>;

    const date = sheetDate(data[0]?.[0]);
    if (!date) warnings.push(`${region} row 1: cannot read the data date "${text(data[0]?.[0])}"`);

    for (let index = 2; index < data.length; index++) {
      const cells = data[index];
      const row = index + 1;
      const where = `${region} row ${row}`;
      const name = text(cells[at.name]);
      const username = text(cells[at.username]).replace(/^@+/, "").trim();
      if (!name && !username) continue;

      const followers = followerCount(cells[at.followers]);
      if (followers === undefined) {
        const written = cells[at.followers] instanceof Date ? "a date" : `"${text(cells[at.followers])}"`;
        warnings.push(`${where}: followers ${written} is ambiguous; left unknown`);
      }
      const gmv = text(cells[at.gmv]);
      if (gmv && !gmvRanges.includes(gmv)) warnings.push(`${where}: GMV "${gmv}" is not a known range; left unknown`);
      const shopee = text(cells[at.shopee]).toLowerCase();
      if (shopee && shopee !== "ya" && shopee !== "tidak") {
        warnings.push(`${where}: Kreator Shopee "${shopee}" is not Ya or Tidak; counted as TikTok only`);
      }
      const volume = volumeNumber(text(cells[at.volume]));
      if (volume === undefined) warnings.push(`${where}: PAS Vol "${text(cells[at.volume])}" is not recognized; left unknown`);

      if (/[\s/]/.test(username)) warnings.push(`${where}: username does not look like a handle; kept as written`);
      if (username) {
        const key = username.toLowerCase();
        usernames.set(key, [...(usernames.get(key) ?? []), where]);
      }
      profiles.push({
        region,
        date,
        name,
        username,
        followers: followers ?? null,
        niche: text(cells[at.niche]),
        gmv: gmvRanges.includes(gmv) ? gmv : "",
        shopee: shopee === "ya",
        volume: volume ?? null,
      });
    }
  }

  for (const [username, places] of usernames) {
    if (places.length === 1) continue;
    const oneRegion = places.every((place) => place.split(" row ")[0] === places[0].split(" row ")[0]);
    const where = oneRegion
      ? `${places[0].split(" row ")[0]} rows ${places.map((place) => place.split(" row ")[1]).join(", ")}`
      : places.join(", ");
    warnings.push(`username "${username}" appears more than once (${where}); kept`);
  }
  if (profiles.length === 0) throw new Error("no member profiles in the regional sheets");
  return { profiles, warnings };
}
