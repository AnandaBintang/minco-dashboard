// Imports synthetic Minco Plan workbooks through the command, then reads pages.
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, test } from "node:test";
import writeXlsxFile from "write-excel-file/node";
import { createApp } from "./app.ts";

const app = await createApp();

type Cell = string | Date | null;
/** type, pillar, campaign, assigner, wording, another, executor, execute status, sharer, share status, notes */
type Row = Cell[];

const header = ["Type", "Pillar", "Campaign Name", "Assign by", "Asset", null, "Execute by", "Status", "Shared by", "Share Status", "Notes (if any)"];
const subheader = [null, null, null, null, "Wording", "Another", null, null, null, null, null];
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const activity = (campaign: string, over: Partial<Record<"type" | "assigner" | "executor" | "done" | "share" | "wording" | "pillar", string>> = {}): Row => [
  over.type ?? "Broadcast",
  over.pillar ?? "Campaign",
  campaign,
  over.assigner ?? "Lukas",
  over.wording ?? null,
  null,
  over.executor ?? "Valen",
  over.done ?? "Done",
  "Valen",
  over.share ?? "Shared",
  null,
];

/** Lays week blocks side by side, as the team's workbook does. */
function sheet(name: string, weeks: { first: Cell; rows: Row[] }[], columns: Cell[] = header) {
  const height = Math.max(...weeks.map((week) => week.rows.length));
  const lines: Cell[][] = [
    weeks.flatMap((_, i) => [`WEEK ${i + 1}`, ...Array(11).fill(null)]),
    [],
    weeks.flatMap((week) => [week.first, ...Array(11).fill(null)]),
    weeks.flatMap(() => [...columns, null]),
    weeks.flatMap(() => [...subheader, null]),
  ];
  for (let i = 0; i < height; i++) {
    lines.push(weeks.flatMap((week) => [...Array.from({ length: 11 }, (_, c) => week.rows[i]?.[c] ?? null), null]));
  }
  const data = lines.map((line) =>
    line.map((value) => (value instanceof Date ? { value, type: Date, format: "d mmm" } : value === null ? null : { value, type: String })),
  );
  return { sheet: name, data };
}

let files = 0;
async function workbook(...sheets: ReturnType<typeof sheet>[]): Promise<string> {
  const path = join(app.directory, `plan-${files++}.xlsx`);
  await writeXlsxFile(sheets).toFile(path);
  return path;
}

const run = (...args: string[]) => app.script("import-minco", args);

function apply(path: string) {
  const result = run(path, "--apply");
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

let cookie: string;

/** The text a signed-in user reads on the page. */
async function read(query = ""): Promise<string> {
  const response = await app.get(`/minco-plan${query}`, cookie);
  assert.equal(response.status, 200);
  const html = await response.text();
  return html
    .replace(/<script.*?<\/script>|<select.*?<\/select>|<!--.*?-->/gs, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

const october = () =>
  sheet("Oct 26", [
    {
      first: "1 Oct",
      rows: [activity("Hari Batik", { type: "Poster", executor: "Cece", wording: "Headline batik" }), ["2 Oct"], activity("Eiyoskin", { done: "", share: "Hold" })],
    },
    { first: day("2026-10-05"), rows: [activity("Implora", { share: "" })] },
  ]);

before(async () => {
  assert.equal(app.addUser("cece@example.com", "rahasia-123").status, 0);
  await app.start();
  cookie = await app.session();
});

after(app.stop);

test("a preview changes nothing until it is applied", async () => {
  const path = await workbook(october());
  const preview = run(path);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /Oct 2026: 3 activities/);
  assert.match(preview.stdout, /--apply/);
  assert.match(await read(), /Belum ada data/);

  apply(path);
  const page = await read("?month=2026-10&week=1");
  assert.match(page, /Kamis, 1 Oktober 2026.*Hari Batik.*Jumat, 2 Oktober 2026.*Eiyoskin/);
  assert.doesNotMatch(page, /Implora/);
});

test("statuses and details are shown for each activity", async () => {
  const page = await read("?month=2026-10&week=1");
  assert.match(page, /Hari Batik.*Selesai.*Shared/);
  assert.match(page, /Eiyoskin.*Belum.*Hold/);
  assert.match(page, /Headline batik/);
  assert.match(await read("?month=2026-10&week=2"), /Implora.*Selesai.*Belum dibagikan/);
});

test("the list filters by executor, type, status and share status", async () => {
  for (const [query, expected] of [
    ["executor=Cece", "Hari Batik"],
    ["type=Poster", "Hari Batik"],
    ["status=pending", "Eiyoskin"],
    ["share=hold", "Eiyoskin"],
    ["share=none", "Implora"],
  ]) {
    const page = await read(`?month=2026-10&week=&${query}`);
    for (const campaign of ["Hari Batik", "Eiyoskin", "Implora"]) {
      assert.equal(page.includes(campaign), campaign === expected, `${query}: ${campaign}`);
    }
  }
});

test("re-importing replaces only the months in the file", async () => {
  apply(await workbook(sheet("Nov 26", [{ first: day("2026-11-02"), rows: [activity("Arioz")] }])));
  apply(await workbook(sheet("Oct 26", [{ first: "1 Oct", rows: [activity("Mossdoom")] }])));
  const october = await read("?month=2026-10&week=");
  assert.match(october, /Mossdoom/);
  assert.doesNotMatch(october, /Hari Batik|Eiyoskin/);
  assert.match(await read("?month=2026-11&week=1"), /Arioz/);
});

test("a broken workbook is rejected and existing data stays", async () => {
  const good = sheet("Nov 26", [{ first: day("2026-11-02"), rows: [activity("Fipper")] }]);
  const renamed = header.map((name) => (name === "Execute by" ? "Executor" : name));
  for (const [path, error] of [
    [await workbook(good, sheet("Oct 26", [{ first: "1 Oct", rows: [activity("X")] }], renamed)), /Oct 26.*column G.*Execute by/],
    [await workbook(sheet("Rekap", [{ first: "1 Oct", rows: [activity("X")] }])), /Rekap/],
    [join(app.directory, "missing.xlsx"), /missing\.xlsx/],
  ] as const) {
    const result = run(path, "--apply");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, error);
  }
  const november = await read("?month=2026-11&week=");
  assert.match(november, /Arioz/);
  assert.doesNotMatch(november, /Fipper/);
});

test("ambiguous values are reported with sheet and row, not guessed", async () => {
  const path = await workbook(
    sheet("Dec 26", [
      {
        first: day("2026-12-01"),
        rows: [
          activity("Satu", { assigner: "Aida", done: "Proses", share: "Nanti" }),
          activity("Dua", { assigner: "Aidah" }),
          ["2 Des"],
          activity("Tiga"),
          [day("2026-10-15")],
          activity(""),
        ],
      },
    ]),
  );
  const output = apply(path);
  for (const warning of [
    /Dec 26 row 6: execute status "Proses"/,
    /Dec 26 row 6: share status "Nanti"/,
    /"Aida" \(Dec 26 row 6\) and "Aidah" \(Dec 26 row 7\)/,
    /Dec 26 row 8: cannot read the date "2 Des"/,
    /Dec 26 row 10: date 2026-10-15 is outside Dec 2026/,
    /Dec 26 row 11: no campaign name/,
  ]) {
    assert.match(output, warning);
  }
  const page = await read("?month=2026-12&week=1");
  assert.match(page, /Selasa, 1 Desember 2026.*Satu.*Belum.*Belum dibagikan.*Tanggal tidak diketahui.*Tiga/);
  // The calendar has no cell for undated activities, so it lists them below.
  assert.match(await read("?month=2026-12&week=1&view=calendar"), /Sen 30 Nov .*Sel 1 Des .*Satu.*Tanggal tidak diketahui.*Tiga/);
});

test("repeated, backwards and unknown day labels are reported", async () => {
  const path = await workbook(
    sheet("Jan 27", [
      {
        first: day("2027-01-04"),
        rows: [activity("A"), [day("2027-01-05")], activity("B"), [day("2027-01-05")], activity("C"), [day("2027-01-04")], activity("D"), ["Jumat"], activity("E"), ["Broadcast"]],
      },
    ]),
    sheet("Feb 27", [{ first: day("2027-02-01"), rows: [] }]),
  );
  const output = apply(path);
  assert.match(output, /Jan 27 row 9: date 2027-01-05 does not come after 2027-01-05/);
  assert.match(output, /Jan 27 row 11: date 2027-01-04 does not come after 2027-01-05/);
  assert.match(output, /Jan 27 row 13: cannot read the date "Jumat"/);
  assert.doesNotMatch(output, /row 15/);
  assert.match(output, /Feb 27: no activities/);
});

test("a week left over from another month is ignored", async () => {
  const page = await read("?month=2026-11&week=5");
  assert.match(page, /Arioz/);
});

test("the page opens on the latest week that has started", async () => {
  const jakarta = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const [year, month] = jakarta(0).split("-");
  const name = `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(month) - 1]} ${year.slice(2)}`;
  apply(await workbook(sheet(name, [{ first: day(jakarta(-1)), rows: [activity("Kemarin")] }, { first: day(jakarta(1)), rows: [activity("Besok")] }])));
  const page = await read();
  assert.match(page, /Kemarin/);
  assert.doesNotMatch(page, /Besok/);
});

test("imported activities are not served without a session", async () => {
  const response = await app.get("/minco-plan?month=2026-11&week=1");
  assert.equal(response.status, 307);
  assert.doesNotMatch(await response.text(), /Arioz/);
});

/** The numbers behind one chart, as "label: value, value" lines. */
async function chart(query: string, title: string): Promise<string[]> {
  const html = (await (await app.get(`/minco-plan${query}`, cookie)).text()).replaceAll("<!-- -->", "");
  const figure = [...html.matchAll(/<figure.*?<\/figure>/gs)].map(([found]) => found).find((found) => found.includes(`>${title}</figcaption>`));
  assert.ok(figure, `no chart "${title}"`);
  return [...figure.split("<tbody>")[1].matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map(([, row]) => {
    const [label, ...values] = [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map(([, cell]) => cell.replace(/<[^>]+>/g, ""));
    return `${label}: ${values.join(", ")}`;
  });
}

const march = () =>
  sheet("Mar 27", [
    {
      first: day("2027-03-01"),
      rows: [
        activity("A", { executor: "Cece", pillar: "Education" }),
        activity("B", { executor: "Cece", done: "", share: "Hold" }),
        activity("C", { executor: "Valen", share: "" }),
      ],
    },
    { first: day("2027-03-08"), rows: [activity("D", { executor: "Valen", done: "" }), activity("E", { executor: "", pillar: " ", done: "", share: "" })] },
  ]);

test("charts summarise status, executors, pillars and weeks", async () => {
  apply(await workbook(march()));
  const query = "?month=2027-03&week=";
  assert.deepEqual(await chart(query, "Status pelaksanaan"), ["Selesai: 2", "Belum: 3"]);
  assert.deepEqual(await chart(query, "Status sharing"), ["Shared: 2", "Hold: 1", "Belum dibagikan: 2"]);
  assert.deepEqual(await chart(query, "Rencana vs selesai per Minco"), ["Cece: 2, 1", "Valen: 2, 1", "Belum ada pelaksana: 1, 0"]);
  assert.deepEqual(await chart(query, "Aktivitas per pillar"), ["Campaign: 3", "Education: 1", "Tanpa pillar: 1"]);
  assert.deepEqual(await chart(query, "Tren aktivitas mingguan"), ["Minggu 1: 3, 2", "Minggu 2: 2, 0"]);
});

test("charts follow the filters and state their period and data date", async () => {
  const query = "?month=2027-03&week=2&executor=Valen";
  assert.deepEqual(await chart(query, "Status pelaksanaan"), ["Selesai: 0", "Belum: 1"]);
  // The trend keeps every week of the month, otherwise it would be one point.
  assert.deepEqual(await chart(query, "Tren aktivitas mingguan"), ["Minggu 1: 1, 1", "Minggu 2: 1, 0"]);
  const page = await read(query);
  assert.match(page, /Maret 2027 · Minggu 2 · data diimpor \d/);
  assert.match(page, /Maret 2027 · semua minggu · data diimpor \d/);
});

test("each chart part links to the list filtered by it, and back when already chosen", async () => {
  const links = async (query: string, title: string) => {
    const html = await (await app.get(`/minco-plan${query}`, cookie)).text();
    const figure = [...html.matchAll(/<figure.*?<\/figure>/gs)].map(([found]) => found).find((found) => found.includes(`>${title}</figcaption>`))!;
    return [...figure.matchAll(/href="([^"#]*)#aktivitas"/g)].map(([, href]) => href.replaceAll("&amp;", "&"));
  };
  const query = "?month=2027-03&week=";
  const [education] = (await links(query, "Aktivitas per pillar")).filter((href) => href.includes("Education"));
  assert.deepEqual(await chart(education, "Aktivitas per pillar"), ["Education: 1"]);
  // Clicking the chosen part again removes the filter.
  const [back] = await links(education, "Aktivitas per pillar");
  assert.deepEqual(await chart(back, "Aktivitas per pillar"), ["Campaign: 3", "Education: 1", "Tanpa pillar: 1"]);
  const [, pending] = await links(query, "Status pelaksanaan");
  assert.deepEqual(await chart(pending, "Status pelaksanaan"), ["Selesai: 0", "Belum: 3"]);
  // Blank groups have no filter of their own.
  assert.equal((await links(query, "Rencana vs selesai per Minco")).length, 2);
});

test("the calendar lays activities out from Monday to Sunday", async () => {
  const march = await read("?month=2027-03&week=2&view=calendar");
  assert.match(march, /Sen 8 Mar .*D .*Sel 9 Mar .*Min 14 Mar/);
  assert.doesNotMatch(march, /Sen 1 Mar/);
});

test("the trend shows quiet weeks and survives an empty selected week", async () => {
  apply(
    await workbook(
      sheet("Apr 27", [
        { first: day("2027-04-05"), rows: [activity("A", { executor: "Cece" })] },
        { first: day("2027-04-12"), rows: [activity("B", { executor: "Valen" })] },
        { first: day("2027-04-19"), rows: [activity("C", { executor: "Cece" })] },
      ]),
    ),
  );
  const expected = ["Minggu 1: 1, 1", "Minggu 2: 0, 0", "Minggu 3: 1, 1"];
  assert.deepEqual(await chart("?month=2027-04&week=&executor=Cece", "Tren aktivitas mingguan"), expected);
  assert.deepEqual(await chart("?month=2027-04&week=2&executor=Cece", "Tren aktivitas mingguan"), expected);
});
