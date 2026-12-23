// Imports the PAS Members workbook: pnpm import:pas "PAS Members.xlsx" [--apply]
import { parseRecap } from "../lib/pas-import.ts";
import { saveRecap } from "../lib/pas.ts";
import { runImport, shortMonth } from "./import.ts";

await runImport({
  command: "import:pas",
  parse: parseRecap,
  summary: (recap) =>
    [...Map.groupBy(recap.days, (day) => day.date.slice(0, 7))].map(
      ([month, days]) => `${shortMonth(month)}: ${days.length} days, latest total ${days[days.length - 1].total}`,
    ),
  save: saveRecap,
  replaces: "replace all earlier recap data",
  replaced: "All earlier recap data was replaced.",
});
