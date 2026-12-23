// Imports the Minco Plan workbook: pnpm import:minco "Minco Plan.xlsx" [--apply]
import readExcelFile from "read-excel-file/node";
import { openDB } from "../lib/db.ts";
import { parsePlan } from "../lib/minco-import.ts";
import { savePlan } from "../lib/minco-plan.ts";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const [path, ...rest] = args.filter((arg) => arg !== "--apply");
if (!path || rest.length > 0) {
  console.error("usage: pnpm import:minco FILE.xlsx [--apply]");
  process.exit(1);
}

try {
  const plan = parsePlan(await readExcelFile(path));
  for (const month of plan.months) {
    const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
    console.log(`${label}: ${plan.activities.filter((activity) => activity.month === month).length} activities`);
  }
  if (plan.warnings.length > 0) console.log(`\n${plan.warnings.length} warnings:\n- ${plan.warnings.join("\n- ")}`);
  if (apply) {
    const db = openDB(process.env.SQLITE_PATH || "./data/dashboard.db");
    savePlan(db, plan);
    db.close();
    console.log("\nImported. The months above were replaced.");
  } else {
    console.log("\nPreview only, nothing changed. Run again with --apply to replace the months above.");
  }
} catch (error) {
  console.error(`Not imported: ${(error as Error).message}`);
  process.exit(1);
}
