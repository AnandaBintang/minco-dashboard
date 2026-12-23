// Used by the Next.js server and by the command-line scripts.
import mysql, { type Pool, type PoolConnection } from "mysql2/promise";

// Binary collation keeps comparisons case-sensitive; member names and usernames
// are the exception, so that search and sorting ignore case.
const options = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin";
const schema = [
  `CREATE TABLE IF NOT EXISTS users (
   id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, email VARCHAR(191) NOT NULL UNIQUE,
   password_hash VARCHAR(100) NOT NULL, role VARCHAR(16) NOT NULL DEFAULT 'user'
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS activities (
   id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, month VARCHAR(7) NOT NULL, week INT NOT NULL,
   date VARCHAR(10), sheet_row INT NOT NULL, type TEXT NOT NULL, pillar TEXT NOT NULL, campaign TEXT NOT NULL,
   assigned_by TEXT NOT NULL, wording TEXT NOT NULL, other_asset TEXT NOT NULL, executor TEXT NOT NULL,
   execute_status VARCHAR(16) NOT NULL, shared_by TEXT NOT NULL, share_status VARCHAR(16) NOT NULL,
   notes TEXT NOT NULL, imported_at VARCHAR(35) NOT NULL, INDEX (month)
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS pas_totals (
   date VARCHAR(10) NOT NULL PRIMARY KEY, total INT NOT NULL, imported_at VARCHAR(35) NOT NULL
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS pas_volume_totals (
   date VARCHAR(10) NOT NULL, volume INT NOT NULL, total INT NOT NULL,
   PRIMARY KEY (date, volume), FOREIGN KEY (date) REFERENCES pas_totals(date)
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS pas_profiles (
   id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, region VARCHAR(191) NOT NULL, date VARCHAR(10),
   name TEXT COLLATE utf8mb4_unicode_ci NOT NULL, username TEXT COLLATE utf8mb4_unicode_ci NOT NULL,
   followers BIGINT, niche TEXT NOT NULL, gmv VARCHAR(32) NOT NULL, shopee TINYINT NOT NULL, volume INT,
   imported_at VARCHAR(35) NOT NULL
  ) ${options}`,
  `CREATE TABLE IF NOT EXISTS sessions (
   token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
   user_id INT UNSIGNED NOT NULL, expires_at BIGINT NOT NULL,
   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ${options}`,
];

/** The connection URL held by an environment variable. */
export function databaseURL(name = "DATABASE_URL"): string {
  const url = process.env[name];
  if (!url) throw new Error(`${name} is not set`);
  return url;
}

export function connect(url: string): Pool {
  // Checked here because the URL parser's own error carries the whole string, password included.
  if (!url.startsWith("mysql://") || !URL.canParse(url)) {
    throw new Error("a database URL must look like mysql://user:password@host:port/database");
  }
  // decimalNumbers: SUM() would otherwise arrive as a string.
  return mysql.createPool({ uri: url, dateStrings: true, decimalNumbers: true, connectionLimit: 5 });
}

/** Connects to the dashboard database and creates the tables it lacks. */
export async function openDB(url: string): Promise<Pool> {
  const db = connect(url);
  try {
    for (const table of schema) await db.query(table);
  } catch (error) {
    await db.end();
    throw error;
  }
  return db;
}

const shared = globalThis as { dashboardDB?: Promise<Pool> };

/** The process-wide pool, opened on first use; a failed attempt is retried. */
export function getDB(): Promise<Pool> {
  return (shared.dashboardDB ??= (async () => openDB(databaseURL()))().catch((error) => {
    shared.dashboardDB = undefined;
    throw error;
  }));
}

/** The rows of a query. */
export async function select<T>(db: Pool | PoolConnection, sql: string, values: unknown[] = []): Promise<T[]> {
  const [rows] = await db.query(sql, values);
  return rows as T[];
}

/** Inserts many rows in statements small enough for the server's packet limit. */
export async function insertRows(db: Pool | PoolConnection, table: string, columns: string[], rows: unknown[][]): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) {
    await db.query(`INSERT INTO ${table}(${columns.join()}) VALUES ?`, [rows.slice(i, i + 500)]);
  }
}

/** Runs `work` on one connection, committing all of it or none. */
export async function transaction(db: Pool, work: (connection: PoolConnection) => Promise<void>): Promise<void> {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await work(connection);
    await connection.commit();
  } catch (error) {
    // A lost connection cannot roll back; the server does it, and the first error is the one to report.
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}
