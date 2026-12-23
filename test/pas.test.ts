// Imports synthetic PAS Members workbooks through the command, then reads pages.
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, test } from "node:test";
import writeXlsxFile from "write-excel-file/node";
import { createApp } from "./app.ts";

const app = createApp();

type Cell = string | number | Date | null;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** One month of a quarterly recap: [date or carried-over label, total, ...volume totals]. */
type Month = { name: string; volumes?: string[]; rows: Cell[][] };

type XlsxCell =
  | { value: Date; type: DateConstructor; format: string }
  | { value: number; type: NumberConstructor }
  | { value: string; type: StringConstructor }
  | null;
type XlsxSheet = { sheet: string; data: XlsxCell[][] };

function quarter(name: string, months: Month[], totalHeader = "TOTAL PESERTA"): XlsxSheet {
  const headers = months.map((month) => ["DATE", ...(month.volumes ?? []), totalHeader, "GAP", "CHART", null]);
  const height = Math.max(...months.map((month) => month.rows.length));
  const lines: Cell[][] = [
    months.flatMap((month, i) => [month.name, ...Array(headers[i].length - 1).fill(null)]),
    headers.flat(),
  ];
  for (let row = 0; row < height; row++) {
    lines.push(
      months.flatMap((month, i) => {
        const [date = null, total = null, ...volumes] = month.rows[row] ?? [];
        const count = month.volumes?.length ?? 0;
        // The gap column is deliberately wrong: it must not be read.
        return [date, ...Array.from({ length: count }, (_, v) => volumes[v] ?? null), total, 999, "Naik", null].slice(0, headers[i].length);
      }),
    );
  }
  const data = lines.map((line) =>
    line.map((value): XlsxCell =>
      value instanceof Date
        ? { value, type: Date, format: "d mmm" }
        : value === null
          ? null
          : typeof value === "number"
            ? { value, type: Number }
            : { value, type: String },
    ),
  );
  return { sheet: name, data };
}

let files = 0;
async function workbook(...sheets: XlsxSheet[]): Promise<string> {
  const path = join(app.directory, `pas-${files++}.xlsx`);
  await writeXlsxFile(sheets).toFile(path);
  return path;
}

const run = (...args: string[]) => app.script("import-pas", args);

function apply(path: string) {
  const result = run(path, "--apply");
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

let cookie: string;

/** The text a signed-in user reads on the page. */
async function read(): Promise<string> {
  const response = await app.get("/pas-members", cookie);
  assert.equal(response.status, 200);
  const html = await response.text();
  return html
    .replace(/<script.*?<\/script>|<!--.*?-->/gs, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

const q3 = () =>
  quarter("Q3", [{ name: "SEPTEMBER", rows: [["August", 70], [day("2026-09-29"), 80], [day("2026-09-30"), 90]] }]);

const q4 = () =>
  quarter(
    "Q4",
    [
      {
        name: "O C T O B E R",
        volumes: ["VOl I", " Vol IX"],
        rows: [["September", 90], [day("2026-10-01"), 100, 60, 40], [day("2026-10-02"), 130, 75, 55], [day("2026-10-05"), 124, 70, 54]],
      },
    ],
    "TOTAL MEMBER",
  );

before(async () => {
  assert.equal(app.addUser("cece@example.com", "rahasia-123").status, 0);
  await app.start();
  cookie = await app.session();
});

after(app.stop);

test("a preview changes nothing until it is applied", async () => {
  const path = await workbook(q3(), q4());
  const preview = run(path);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Sep 2026: 2 days/);
  assert.match(preview.stdout, /Oct 2026: 3 days/);
  assert.match(preview.stdout, /--apply/);
  assert.match(preview.stdout, /replace all earlier recap data/);
  assert.match(await read(), /Belum ada data/);

  apply(path);
  assert.doesNotMatch(await read(), /Belum ada data/);
});

test("the latest total, net changes and volume totals are shown", async () => {
  apply(await workbook(q3(), q4()));
  const page = await read();
  assert.match(page, /Total resmi 124 anggota per 5 Oktober 2026/);
  assert.match(page, /-6 dari catatan sebelumnya \(2 Oktober 2026\)/);
  // Per day: from the previous record, never from the sheet's gap column.
  assert.match(page, /2 Okt 2026 130 \+30/);
  assert.match(page, /30 Sep 2026 90 \+10/);
  assert.doesNotMatch(page, /999/);
  // Per month: closing total against the previous month's closing total.
  assert.match(page, /Oktober 2026 124 \+34/);
  // The first month has no predecessor, so it says where it is measured from.
  assert.match(page, /September 2026 \(sejak 29 September 2026\) 90 \+10/);
  assert.match(page, /Vol I 70/);
  assert.match(page, /Vol IX 54/);
});

test("zero totals and dates outside their month are reported and left out", async () => {
  const bad = quarter("Q4", [
    {
      name: "NOVEMBER",
      rows: [["October", 124], [day("2026-10-01"), 9001], [day("2026-10-02"), 9002], [day("2026-11-03"), 200]],
    },
    {
      name: "DECEMBER",
      rows: [
        ["November", 200],
        [day("2026-12-01"), 210],
        [day("2026-12-02"), 0],
        [day("2026-12-03"), "banyak"],
        [day("2026-12-04"), 220],
        [day("2026-12-04"), 230],
        ["5 Des", 240],
        [null, 0],
      ],
    },
  ]);
  const output = apply(await workbook(bad));
  assert.match(output, /Q4 NOVEMBER rows 4, 5: date is not in NOVEMBER; left out/);
  assert.match(output, /Q4 DECEMBER row 5: total is zero or missing; left out/);
  assert.match(output, /Q4 DECEMBER row 6: total "banyak" is not a whole number; left out/);
  assert.match(output, /2026-12-04 appears more than once \(Q4 DECEMBER rows 7, 8\); left out/);
  assert.match(output, /Q4 DECEMBER row 9: cannot read the date "5 Des"; left out/);
  assert.match(output, /Nov 2026: 1 days/);
  assert.match(output, /Dec 2026: 1 days/);

  const page = await read();
  assert.match(page, /Total resmi 210 anggota per 1 Desember 2026/);
  assert.doesNotMatch(page, /9001|9\.001/);
});

test("a month without data is named in the next month's change", async () => {
  const december = quarter("Q4", [{ name: "DECEMBER", rows: [[day("2026-12-01"), 95]] }]);
  apply(await workbook(q3(), december));
  assert.match(await read(), /Desember 2026 \(sejak September 2026\) 95 \+5/);
});

test("a zero Volume total is reported and left out", async () => {
  const zero = quarter("Q4", [{ name: "OCTOBER", volumes: ["Vol I", "Vol II"], rows: [[day("2026-10-01"), 50, 0, 50]] }]);
  assert.match(apply(await workbook(zero)), /Q4 OCTOBER row 3: Vol I total is zero; left out/);
  assert.doesNotMatch(await read(), /Vol I 0/);
});

test("re-importing replaces all recap data", async () => {
  apply(await workbook(q3(), q4()));
  apply(await workbook(q3()));
  const page = await read();
  assert.match(page, /Total resmi 90 anggota/);
  assert.doesNotMatch(page, /Oktober 2026/);
});

test("a broken workbook is rejected and existing data stays", async () => {
  apply(await workbook(q3()));
  const noTotal = quarter("Q4", [{ name: "OCTOBER", rows: [[day("2026-10-01"), 1]] }], "JUMLAH");
  const wrongMonth = quarter("Q1", [{ name: "OCTOBER", rows: [[day("2026-10-01"), 1]] }]);
  const noRecap = quarter("Bali", [{ name: "OCTOBER", rows: [[day("2026-10-01"), 1]] }]);
  const renamedDate = q4();
  const second = quarter("Q4", [{ name: "NOVEMBER", rows: [[day("2026-11-02"), 5]] }]);
  renamedDate.data.forEach((line, row) => {
    line.push(...(second.data[row] ?? second.data[0].map(() => null)).map((cell) => (row === 1 && cell?.value === "DATE" ? { value: "TANGGAL", type: String } : cell)));
  });
  const eleventh = quarter("Q4", [{ name: "OCTOBER", volumes: ["Vol XI"], rows: [[day("2026-10-01"), 1, 1]] }]);
  const nothingUsable = quarter("Q4", [{ name: "OCTOBER", rows: [[day("2026-10-01"), 0]] }]);

  for (const [sheets, message] of [
    [[noTotal], /TOTAL PESERTA/],
    [[wrongMonth], /OCTOBER.*Q1/],
    [[noRecap], /no quarterly recap sheet/],
    [[renamedDate], /NOVEMBER.*"DATE"/],
    [[eleventh], /VOL XI/],
    [[nothingUsable], /no usable totals/],
  ] as const) {
    const result = run(await workbook(...sheets), "--apply");
    assert.equal(result.status, 1, String(message));
    assert.match(result.stderr, message);
  }
  assert.match(await read(), /Total resmi 90 anggota/);
});
