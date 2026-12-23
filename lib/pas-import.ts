// Reads the quarterly recap sheets ("Q1".."Q4") of the PAS Members workbook:
// month blocks side by side, each with a DATE column, optional per PAS Volume
// columns and a total. The GAP and CHART columns are not read.
import type { Sheet } from "./minco-import.ts";

export type Day = {
  date: string; // YYYY-MM-DD
  total: number;
  volumes: { volume: number; total: number }[];
};

export type Recap = { days: Day[]; warnings: string[] };

const monthNames = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];
const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const totalHeaders = ["TOTAL PESERTA", "TOTAL MEMBER"];

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

type Found = Day & { where: string; row: number };

/** "4-25, 31" for ascending row numbers. */
function ranges(rows: number[]): string {
  const runs: [number, number][] = [];
  for (const row of rows) {
    const run = runs.at(-1);
    if (run && row <= run[1] + 1) run[1] = row;
    else runs.push([row, row]);
  }
  return runs.map(([first, last]) => (last - first > 1 ? `${first}-${last}` : first === last ? `${first}` : `${first}, ${last}`)).join(", ");
}

/** Parses every recap sheet, or throws when the layout is not the expected one. */
export function parseRecap(sheets: Sheet[]): Recap {
  const quarters = sheets.filter((sheet) => /^Q[1-4]$/.test(sheet.sheet.trim()));
  if (quarters.length === 0) throw new Error('no quarterly recap sheet named "Q1" to "Q4"');

  const found: Found[] = [];
  const warnings: string[] = [];
  for (const sheet of quarters) parseSheet(sheet, found, warnings);

  const days: Day[] = [];
  for (const [date, entries] of Map.groupBy(found, (day) => day.date)) {
    if (entries.length > 1) {
      const where = [...new Set(entries.map((entry) => entry.where))].join(", ");
      warnings.push(`${date} appears more than once (${where} rows ${entries.map((entry) => entry.row).join(", ")}); left out`);
    } else {
      const { total, volumes } = entries[0];
      days.push({ date, total, volumes });
    }
  }
  if (days.length === 0) throw new Error("no usable totals in the recap sheets");
  return { days: days.sort((a, b) => a.date.localeCompare(b.date)), warnings };
}

function parseSheet({ sheet, data }: Sheet, found: Found[], warnings: string[]): void {
  const name = sheet.trim();
  const titles = (data[0] ?? []).map(text);
  const header = (data[1] ?? []).map((cell) => text(cell).toUpperCase());
  const starts = header.flatMap((value, column) => (value === "DATE" ? [column] : []));
  if (starts.length === 0) throw new Error(`sheet "${name}": no "DATE" column in row 2`);
  // Every titled block needs its own DATE column, or its month would be skipped.
  titles.forEach((title, column) => {
    if (title && !starts.includes(column)) {
      throw new Error(`sheet "${name}": "${title.replace(/\s+/g, "")}" has no "DATE" column below it`);
    }
  });
  const firstMonth = (Number(name[1]) - 1) * 3;

  starts.forEach((start, block) => {
    // Some titles are letter-spaced, like "O C T O B E R".
    const title = (titles[start] ?? "").replace(/\s+/g, "").toUpperCase();
    const month = monthNames.indexOf(title);
    if (month < firstMonth || month > firstMonth + 2) {
      throw new Error(`sheet "${name}": "${title}" is not a month of ${name}`);
    }
    const columns = header.slice(start, starts[block + 1] ?? header.length);
    const totalOffset = columns.findIndex((value) => totalHeaders.includes(value));
    if (totalOffset < 0) throw new Error(`sheet "${name}": ${title} has no "TOTAL PESERTA" or "TOTAL MEMBER" column`);
    const volumeColumns = columns.flatMap((value, offset) => {
      if (!value.startsWith("VOL")) return [];
      const volume = roman.indexOf(/^VOL\s+([IVX]+)$/.exec(value)?.[1] ?? "") + 1;
      if (!volume) throw new Error(`sheet "${name}": ${title} has an unknown column "${value}"`);
      return [{ volume, column: start + offset }];
    });

    const where = `${name} ${title}`;
    const problems = new Map<string, number[]>(); // problem -> sheet rows
    const report = (problem: string, row: number) => {
      const rows = problems.get(problem);
      if (rows) rows.push(row);
      else problems.set(problem, [row]);
    };

    for (let index = 2; index < data.length; index++) {
      const date = data[index][start];
      const total = data[index][start + totalOffset];
      const row = index + 1;
      if (!(date instanceof Date)) {
        const label = text(date);
        // The first row carries the previous month's total over under its name.
        if (!label || monthNames.includes(label.toUpperCase())) continue;
        report(`cannot read the date "${label}"`, row);
      } else if (date.getUTCMonth() !== month) {
        report(`date is not in ${title}`, row);
      } else if (total === null || total === undefined || total === 0) {
        report("total is zero or missing", row);
      } else if (!isCount(total)) {
        report(`total "${text(total)}" is not a whole number`, row);
      } else {
        const volumes = volumeColumns.flatMap(({ volume, column }) => {
          const value = data[index][column];
          // An empty cell means the recap does not provide this Volume.
          if (value === 0) report(`Vol ${roman[volume - 1]} total is zero`, row);
          else if (text(value) && !isCount(value)) report(`Vol ${roman[volume - 1]} "${text(value)}" is not a whole number`, row);
          return isCount(value) ? [{ volume, total: value }] : [];
        });
        found.push({ date: date.toISOString().slice(0, 10), total, volumes, where, row });
      }
    }
    for (const [problem, rows] of problems) {
      warnings.push(`${where} ${rows.length > 1 ? "rows" : "row"} ${ranges(rows)}: ${problem}; left out`);
    }
  });
}
