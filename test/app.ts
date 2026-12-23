// Runs the built app on a free port with a temporary database.
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function createApp() {
  const directory = mkdtempSync(join(tmpdir(), "dashboard-"));
  const env = {
    ...process.env,
    SQLITE_PATH: join(directory, "dashboard.db"),
    CHATBOT_DB_PATH: join(directory, "chatbot.db"),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  let server: ChildProcess;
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

  function stop(): void {
    server.kill();
    rmSync(directory, { recursive: true, force: true });
  }

  return {
    directory,
    env,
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
