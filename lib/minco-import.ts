// Reads the Minco Plan workbook layout the team already uses: one sheet per
// month named like "Oct 26", week blocks side by side, and date rows that
// separate the days inside a block.

export type Sheet = { sheet: string; data: unknown[][] };

export type Activity = {
  month: string; // YYYY-MM of the sheet
  week: number;
  date: string | null; // YYYY-MM-DD, null when the workbook does not say
  sheetRow: number;
  type: string;
  pillar: string;
  campaign: string;
  assignedBy: string;
  wording: string;
  otherAsset: string;
  executor: string;
  executeStatus: "done" | "";
  sharedBy: string;
  shareStatus: "shared" | "hold" | "";
  notes: string;
};

export type Plan = { months: string[]; activities: Activity[]; warnings: string[] };

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Values an unused template row may carry in the Type column.
const templateTypes = ["Poster", "Blast", "Broadcast", "Video"];

// Columns of one week block, in order. null is an unnamed column.
const columns = ["Type", "Pillar", "Campaign Name", "Assign by", "Asset", null, "Execute by", "Execute Status|Status", "Shared by", "Share Status", "Notes (if any)"];
const blockWidth = columns.length;

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());
const isoDate = (date: Date) => date.toISOString().slice(0, 10);

function columnName(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter;
}

function noteText(value: unknown): string {
  if (!(value instanceof Date)) return text(value);
  const time = value.toISOString().slice(11, 16);
  const date = `${value.getUTCDate()} ${monthNames[value.getUTCMonth()]} ${value.getUTCFullYear()}`;
  return time === "00:00" ? date : `${date} ${time}`;
}

/** Parses a whole workbook, or throws when its layout is not the expected one. */
export function parsePlan(sheets: Sheet[]): Plan {
  const plan: Plan = { months: [], activities: [], warnings: [] };
  const names = new Map<string, string>(); // spelling -> where it was first seen
  for (const sheet of sheets) parseSheet(sheet, plan, names);
  plan.warnings.push(...similarNames(names));
  return plan;
}

function parseSheet({ sheet, data }: Sheet, plan: Plan, names: Map<string, string>): void {
  const match = /^([A-Z][a-z]{2}) (\d{2})$/.exec(sheet.trim());
  const monthIndex = match ? monthNames.indexOf(match[1]) : -1;
  if (!match || monthIndex < 0) throw new Error(`sheet "${sheet}" is not named like "Oct 26"`);
  const year = 2000 + Number(match[2]);
  const month = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  if (plan.months.includes(month)) throw new Error(`two sheets describe ${month}`);
  plan.months.push(month);

  const headerIndex = data.slice(0, 10).findIndex((row) => row.some((cell) => text(cell) === "Type"));
  if (headerIndex < 1) throw new Error(`sheet "${sheet}": no header row with a "Type" column`);
  const header = data[headerIndex].map(text);
  const subheader = (data[headerIndex + 1] ?? []).map(text);
  const starts = header.flatMap((name, column) => (name === "Type" ? [column] : []));

  const expect = (row: string[], column: number, wanted: string) => {
    if (!wanted.split("|").includes(row[column] ?? "")) {
      throw new Error(`sheet "${sheet}": column ${columnName(column)} should be "${wanted.split("|")[0]}", found "${row[column] ?? ""}"`);
    }
  };
  for (const start of starts) {
    columns.forEach((wanted, offset) => wanted && expect(header, start + offset, wanted));
    expect(subheader, start + 4, "Wording");
    expect(subheader, start + 5, "Another");
  }
  header.forEach((name, column) => {
    if (name && !starts.some((start) => column >= start && column < start + blockWidth)) {
      throw new Error(`sheet "${sheet}": column ${columnName(column)} "${name}" is outside every week block`);
    }
  });

  // A week may spill into the neighbouring month by a few days, not more.
  const earliest = isoDate(new Date(Date.UTC(year, monthIndex, 1 - 6)));
  const latest = isoDate(new Date(Date.UTC(year, monthIndex + 1, 6)));
  const before = plan.activities.length;

  starts.forEach((start, block) => {
    const readDate = (value: unknown, row: number): string | null => {
      let date: string | null = null;
      if (value instanceof Date) date = isoDate(value);
      else {
        const written = /^(\d{1,2}) ([A-Z][a-z]{2})$/.exec(text(value));
        const named = written ? monthNames.indexOf(written[2]) : -1;
        if (written && named >= 0) {
          // "1 Jan" on a December sheet belongs to the next year, and back.
          const offset = named - monthIndex;
          const parsed = new Date(Date.UTC(year + (offset < -6 ? 1 : offset > 6 ? -1 : 0), named, Number(written[1])));
          if (parsed.getUTCDate() === Number(written[1])) date = isoDate(parsed);
        }
      }
      if (!date) plan.warnings.push(`${sheet} row ${row}: cannot read the date "${text(value)}"; activities below have no date`);
      else if (date < earliest || date > latest) {
        plan.warnings.push(`${sheet} row ${row}: date ${date} is outside ${monthNames[monthIndex]} ${year}; activities below have no date`);
        return null;
      }
      return date;
    };

    // The first day of a block sits just above its header.
    let date = readDate(data[headerIndex - 1][start], headerIndex);

    for (let index = headerIndex + 2; index < data.length; index++) {
      const cells = data[index].slice(start, start + blockWidth);
      const row = index + 1;
      const [type, pillar, campaign, assignedBy, wording, otherAsset, executor, execute, sharedBy, share] = Array.from({ length: blockWidth - 1 }, (_, i) => text(cells[i]));
      const notes = noteText(cells[blockWidth - 1]);
      if (cells.slice(1).every((cell) => text(cell) === "")) {
        // Only the Type column: a day separator, or an unused template row.
        if (type && !templateTypes.includes(type)) {
          const next = readDate(cells[0], row);
          if (next && date && next <= date) plan.warnings.push(`${sheet} row ${row}: date ${next} does not come after ${date}; kept as written`);
          date = next;
        }
        continue;
      }

      const executeStatus = execute.toLowerCase() === "done" ? "done" : "";
      const shareStatus = share.toLowerCase() === "shared" ? "shared" : share.toLowerCase() === "hold" ? "hold" : "";
      if (execute && !executeStatus) plan.warnings.push(`${sheet} row ${row}: execute status "${execute}" is not Done or blank; counted as not done`);
      if (share && !shareStatus) plan.warnings.push(`${sheet} row ${row}: share status "${share}" is not Shared, Hold or blank; counted as not shared`);
      if (!campaign) plan.warnings.push(`${sheet} row ${row}: no campaign name`);
      for (const name of [assignedBy, executor, sharedBy]) {
        if (name && !names.has(name)) names.set(name, `${sheet} row ${row}`);
      }
      plan.activities.push({ month, week: block + 1, date, sheetRow: row, type, pillar, campaign, assignedBy, wording, otherAsset, executor, executeStatus, sharedBy, shareStatus, notes });
    }
  });

  if (plan.activities.length === before) plan.warnings.push(`${sheet}: no activities; applying leaves that month empty`);
}

/** Spellings that probably name one person. They are reported, never merged. */
function similarNames(names: Map<string, string>): string[] {
  const person = (name: string) => (/^BD \((.+)\)$/i.exec(name)?.[1] ?? name).toLowerCase();
  const entries = [...names];
  return entries.flatMap(([first, where], i) =>
    entries
      .slice(i + 1)
      .filter(([second]) => alike(person(first), person(second)))
      .map(([second, there]) => `"${first}" (${where}) and "${second}" (${there}) look like the same person`),
  );
}

/** Equal, or one edit apart for names long enough for that to mean something. */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [skipA, skipB] = a.length === b.length ? [1, 1] : a.length > b.length ? [1, 0] : [0, 1];
  return a.slice(i + skipA) === b.slice(i + skipB);
}
