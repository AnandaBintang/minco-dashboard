// Imports the Minco Plan workbook: pnpm import:minco "Minco Plan.xlsx" [--apply]
import { parsePlan } from "../lib/minco-import.ts";
import { savePlan } from "../lib/minco-plan.ts";
import { runImport, shortMonth } from "./import.ts";

await runImport({
  command: "import:minco",
  parse: parsePlan,
  summary: (plan) =>
    plan.months.map((month) => `${shortMonth(month)}: ${plan.activities.filter((activity) => activity.month === month).length} activities`),
  save: savePlan,
  replaces: "replace the months above",
  replaced: "The months above were replaced.",
});
