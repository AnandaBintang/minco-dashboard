// Copies the data of the earlier SQLite versions into MySQL:
// pnpm migrate:sqlite [--chatbot sessions.db] [--dashboard dashboard.db] [--apply]
// DATABASE_URL is the dashboard database. CHATBOT_DATABASE_URL is the chatbot
// database and here needs a user that may write; the chatbot must have created
// its tables. Sessions are not copied, so everyone signs in again.
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import type { PoolConnection } from "mysql2/promise";
import { connect, databaseURL, insertRows, openDB, select, transaction } from "../lib/db.ts";

// In insert order, so referenced rows come first.
const targets = {
  chatbot: {
    variable: "CHATBOT_DATABASE_URL",
    tables: {
      chat_sessions: "phone_number current_menu created_at updated_at expires_at handoff_at paused_at pause_reminded_at last_message",
      processed_events: "event_id processed_at",
      message_log: "event_id chat_id direction at text menu choice unrecognized media help_request",
      contacts: "chat_id name phone",
    },
  },
  dashboard: {
    variable: "DATABASE_URL",
    tables: {
      users: "id email password_hash role",
      activities: "id month week date sheet_row type pillar campaign assigned_by wording other_asset executor execute_status shared_by share_status notes imported_at",
      pas_totals: "date total imported_at",
      pas_volume_totals: "date volume total",
      pas_profiles: "id region date name username followers niche gmv shopee volume imported_at",
    },
  },
};

// Free text that SQLite did not limit is cut to fit; an identifier that does not
// fit fails the migration instead.
const limits: Record<string, number> = { "chat_sessions.last_message": 255, "contacts.name": 255, "contacts.phone": 64 };

type Copy = { table: string; columns: string[]; rows: unknown[][] };

/** The known tables and columns a file has; older versions lack some. */
function readSource(path: string, tables: Record<string, string>): Copy[] {
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    const copies = Object.entries(tables).flatMap(([table, wanted]) => {
      const present = new Set(source.prepare("SELECT name FROM pragma_table_info(?)").all(table).map((row) => row.name));
      const columns = wanted.split(" ").filter((column) => present.has(column));
      if (columns.length === 0) return [];
      const rows = source
        .prepare(`SELECT ${columns.join()} FROM ${table} ORDER BY rowid`)
        .all()
        .map((row) =>
          columns.map((column) => {
            const value = row[column];
            const limit = limits[`${table}.${column}`];
            // MySQL counts characters, not UTF-16 units.
            return limit && typeof value === "string" && value.length > limit ? [...value].slice(0, limit).join("") : value;
          }),
        );
      return [{ table, columns, rows }];
    });
    if (copies.length === 0) throw new Error(`${path} has none of the expected tables`);
    return copies;
  } finally {
    source.close();
  }
}

async function hasRows(db: PoolConnection, table: string, mayBeMissing: boolean): Promise<boolean> {
  try {
    return (await select(db, `SELECT 1 FROM ${table} LIMIT 1`)).length > 0;
  } catch (error) {
    if ((error as { code?: string }).code !== "ER_NO_SUCH_TABLE") throw error;
    if (mayBeMissing) return false;
    throw new Error(`the destination has no ${table} table; start the new chatbot once to create it`);
  }
}

async function migrate(name: keyof typeof targets, path: string, apply: boolean): Promise<void> {
  const { variable, tables } = targets[name];
  const copies = readSource(path, tables);
  const url = databaseURL(variable);
  // The dashboard creates its own tables; a preview must not.
  const db = apply && name === "dashboard" ? await openDB(url) : connect(url);
  try {
    await transaction(db, async (connection) => {
      for (const { table, rows } of copies) {
        if (rows.length > 0 && (await hasRows(connection, table, name === "dashboard"))) {
          throw new Error(`${table} in the destination already has rows`);
        }
      }
      if (!apply) return;
      for (const { table, columns, rows } of copies) await insertRows(connection, table, columns, rows);
    });
  } finally {
    await db.end();
  }
  console.log(`${name}: ${copies.map(({ table, rows }) => `${table} ${rows.length}`).join(", ")}${apply ? " (copied)" : ""}`);
}

let target = "arguments";
try {
  const { values } = parseArgs({ options: { chatbot: { type: "string" }, dashboard: { type: "string" }, apply: { type: "boolean" } } });
  if (!values.chatbot && !values.dashboard) {
    throw new Error("usage: pnpm migrate:sqlite [--chatbot sessions.db] [--dashboard dashboard.db] [--apply]");
  }
  for (const name of ["chatbot", "dashboard"] as const) {
    const path = values[name];
    target = name;
    if (path) await migrate(name, path, values.apply ?? false);
  }
  if (!values.apply) console.log("\nPreview only, nothing changed. Run again with --apply to copy.");
} catch (error) {
  console.error(`Not migrated (${target}): ${(error as Error).message}`);
  process.exit(1);
}
