// The preview and apply steps shared by the workbook import commands.
import type { DatabaseSync } from "node:sqlite";
import readExcelFile from "read-excel-file/node";
import { openDB } from "../lib/db.ts";
import type { Sheet } from "../lib/minco-import.ts";

type Importer<T extends { warnings: string[] }> = {
  command: string;
  parse: (sheets: Sheet[]) => T;
  summary: (parsed: T) => string[];
  save: (db: DatabaseSync, parsed: T) => void;
  replaces: string; // said by the preview
  replaced: string; // said after applying
};

export async function runImport<T extends { warnings: string[] }>({ command, parse, summary, save, replaces, replaced }: Importer<T>): Promise<void> {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const [path, ...rest] = args.filter((arg) => arg !== "--apply");
  if (!path || rest.length > 0) {
    console.error(`usage: pnpm ${command} FILE.xlsx [--apply]`);
    process.exit(1);
  }

  try {
    const parsed = parse(await readExcelFile(path));
    console.log(summary(parsed).join("\n"));
    if (parsed.warnings.length > 0) console.log(`\n${parsed.warnings.length} warnings:\n- ${parsed.warnings.join("\n- ")}`);
    if (apply) {
      const db = openDB(process.env.SQLITE_PATH || "./data/dashboard.db");
      save(db, parsed);
      db.close();
      console.log(`\nImported. ${replaced}`);
    } else {
      console.log(`\nPreview only, nothing changed. Run again with --apply to ${replaces}.`);
    }
  } catch (error) {
    console.error(`Not imported: ${(error as Error).message}`);
    process.exit(1);
  }
}

/** "Oct 2026" for a YYYY-MM value. */
export const shortMonth = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
