// Imports the PAS Members workbook: pnpm import:pas "PAS Members.xlsx" [--apply]
import type { Sheet } from "../lib/minco-import.ts";
import { parseRecap } from "../lib/pas-import.ts";
import { parseProfiles } from "../lib/pas-profiles.ts";
import { saveMembers } from "../lib/pas.ts";
import { runImport, shortMonth } from "./import.ts";

await runImport({
  command: "import:pas",
  parse: (sheets: Sheet[]) => {
    const recap = parseRecap(sheets);
    const { profiles, warnings } = parseProfiles(sheets);
    return { recap, profiles, warnings: [...recap.warnings, ...warnings] };
  },
  summary: ({ recap, profiles }) => [
    ...[...Map.groupBy(recap.days, (day) => day.date.slice(0, 7))].map(
      ([month, days]) => `${shortMonth(month)}: ${days.length} days, latest total ${days[days.length - 1].total}`,
    ),
    `${profiles.length} profiles`,
  ],
  save: saveMembers,
  replaces: "replace all earlier recap data and profiles",
  replaced: "All earlier recap data and profiles were replaced.",
});
