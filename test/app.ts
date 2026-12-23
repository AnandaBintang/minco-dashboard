// Runs the built app on a free port with temporary databases on TEST_DATABASE_URL.
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect, select } from "../lib/db.ts";

const testServer = process.env.TEST_DATABASE_URL || "mysql://root@127.0.0.1:3399";

async function onServer(...statements: string[]): Promise<void> {
  const db = connect(testServer);
  try {
    for (const statement of statements) await db.query(statement);
  } finally {
    await db.end();
  }
}

export async function createApp() {
  const directory = mkdtempSync(join(tmpdir(), "dashboard-"));
  const id = randomBytes(6).toString("hex");
  const databases = { dashboard: `test_dashboard_${id}`, chatbot: `test_chatbot_${id}` };
  const url = (database: string) => Object.assign(new URL(testServer), { pathname: `/${database}` }).href;
  await onServer(...Object.values(databases).map((database) => `CREATE DATABASE ${database}`));
  const env = {
    ...process.env,
    DATABASE_URL: url(databases.dashboard),
    CHATBOT_DATABASE_URL: url(databases.chatbot),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  let server: ChildProcess | undefined;
  let base = "";

  /** Runs one of the operator scripts. */
  const script = (name: string, args: string[], input = "") =>
    spawnSync(process.execPath, [`scripts/${name}.ts`, ...args], { env, input, encoding: "utf8" });
  const addUser = (email: string, password: string) => script("user-add", [email], `${password}\n`);
  const get = (path: string, cookie?: string) =>
    fetch(base + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  const post = (path: string, form: Record<string, string>, headers: Record<string, string> = {}) =>
    fetch(base + path, { method: "POST", redirect: "manual", headers, body: new URLSearchParams(form) });
  const signIn = (email: string, password: string) => post("/auth/login", { email, password });

  async function session(): Promise<string> {
    const response = await signIn("cece@example.com", "rahasia-123");
    assert.equal(response.headers.get("location"), "/");
    return response.headers.getSetCookie()[0].split(";")[0];
  }

  async function start(): Promise<void> {
    const port = await new Promise<number>((resolve) => {
      const probe = createServer().listen(0, "127.0.0.1", () => {
        const { port } = probe.address() as { port: number };
        probe.close(() => resolve(port));
      });
    });
    base = `http://127.0.0.1:${port}`;
    server = spawn("node_modules/.bin/next", ["start", "-H", "127.0.0.1", "-p", String(port)], { env, stdio: "ignore" });
    for (let attempt = 0; ; attempt++) {
      try {
        await get("/login");
        return;
      } catch (error) {
        if (attempt > 100) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  }

  /** The text a signed-in user reads on a page. */
  async function read(path: string, cookie: string): Promise<string> {
    const response = await get(path, cookie);
    assert.equal(response.status, 200);
    const html = await response.text();
    return html
      .replace(/<script.*?<\/script>|<select.*?<\/select>|<!--.*?-->/gs, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  }

  /** Queries one of the temporary databases. */
  async function query<T>(sql: string, database = env.DATABASE_URL): Promise<T[]> {
    const db = connect(database);
    try {
      return await select<T>(db, sql);
    } finally {
      await db.end();
    }
  }

  async function stop(): Promise<void> {
    server?.kill();
    rmSync(directory, { recursive: true, force: true });
    await onServer(...Object.values(databases).map((database) => `DROP DATABASE IF EXISTS ${database}`));
  }

  return {
    directory,
    env,
    query,
    script,
    addUser,
    get,
    post,
    signIn,
    session,
    read,
    start,
    stop,
    get base() {
      return base;
    },
  };
}
