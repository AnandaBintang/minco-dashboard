// Drives the built app over HTTP with a temporary database: `pnpm test`.
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { createLimiter, maxFailedSignIns, signInWindowMs } from "../lib/limiter.ts";

const pages = { "/": "Overview", "/minco-plan": "Minco Plan", "/pas-members": "PAS Members", "/chatbot-analytics": "Chatbot Analytics" };
const directory = mkdtempSync(join(tmpdir(), "dashboard-"));
const env = { ...process.env, SQLITE_PATH: join(directory, "dashboard.db"), NEXT_TELEMETRY_DISABLED: "1" };
let server: ChildProcess;
let base: string;

const addUser = (email: string, password: string) =>
  spawnSync(process.execPath, ["scripts/user-add.ts", email], { env, input: `${password}\n`, encoding: "utf8" });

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

async function expectSignInPage(path: string, cookie?: string) {
  const response = await get(path, cookie);
  assert.equal(response.status, 307, path);
  assert.equal(response.headers.get("location"), "/login");
}

before(async () => {
  assert.equal(addUser("Cece@Example.com", "rahasia-123").status, 0);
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
});

after(() => {
  server.kill();
  rmSync(directory, { recursive: true, force: true });
});

test("every page requires a session", async () => {
  for (const path of Object.keys(pages)) {
    await expectSignInPage(path);
    await expectSignInPage(path, "session=forged");
  }
});

test("a signed-in user sees every page, uncached", async () => {
  const response = await signIn("cece@example.com", "rahasia-123");
  const [cookie] = response.headers.getSetCookie();
  for (const attribute of ["HttpOnly", "Secure", "SameSite=Strict"]) assert.match(cookie, new RegExp(attribute));
  for (const [path, title] of Object.entries(pages)) {
    const page = await get(path, cookie.split(";")[0]);
    assert.equal(page.status, 200, path);
    assert.match(page.headers.get("cache-control") ?? "", /no-store/);
    assert.match(await page.text(), new RegExp(`<h1>${title}</h1>`));
  }
});

test("wrong password and unknown email are rejected alike", async () => {
  for (const [email, password] of [["cece@example.com", "salah-sandi"], ["nobody@example.com", "rahasia-123"]]) {
    const response = await signIn(email, password);
    assert.equal(response.headers.get("location"), "/login?error=failed");
    assert.deepEqual(response.headers.getSetCookie(), []);
  }
  assert.match(await (await get("/login?error=failed")).text(), /Email atau password salah/);
});

test("signing out ends the session", async () => {
  const cookie = await session();
  const response = await post("/auth/logout", {}, { cookie });
  assert.equal(response.headers.get("location"), "/login");
  await expectSignInPage("/", cookie);
});

test("an expired session is refused", async () => {
  const cookie = await session();
  const db = new DatabaseSync(env.SQLITE_PATH);
  db.exec("UPDATE sessions SET expires_at = unixepoch() - 1");
  db.close();
  await expectSignInPage("/", cookie);
});

test("form posts from another site are blocked", async () => {
  const form = { email: "cece@example.com", password: "rahasia-123" };
  for (const headers of [{ "sec-fetch-site": "cross-site" }, { origin: "https://evil.example" }] as Record<string, string>[]) {
    assert.equal((await post("/auth/login", form, headers)).status, 403);
    assert.equal((await post("/auth/logout", {}, headers)).status, 403);
  }
});

test("repeated failures are throttled, even with the right password", async () => {
  assert.equal(addUser("aida@example.com", "rahasia-123").status, 0);
  for (let i = 0; i < maxFailedSignIns; i++) await signIn("aida@example.com", "salah-sandi");
  const response = await signIn(" AIDA@example.com", "rahasia-123");
  assert.equal(response.headers.get("location"), "/login?error=throttled");
  assert.deepEqual(response.headers.getSetCookie(), []);
});

test("the throttle lifts after its window and clears on success", () => {
  const limiter = createLimiter();
  for (let i = 0; i < maxFailedSignIns; i++) assert.ok(limiter.attempt("a", 0));
  assert.equal(limiter.attempt("a", signInWindowMs), false);
  assert.ok(limiter.attempt("a", signInWindowMs + 1));
  for (let i = 0; i < maxFailedSignIns; i++) limiter.attempt("b", 0);
  limiter.forget("b");
  assert.ok(limiter.attempt("b", 0));
});

test("the account command validates input and stores a bcrypt hash", () => {
  for (const [email, password] of [
    ["cece@example.com", "rahasia-123"],
    ["new@example.com", "pendek"],
    ["new@example.com", "x".repeat(73)],
    ["not-an-email", "rahasia-123"],
  ]) {
    assert.notEqual(addUser(email, password).status, 0, `${email} accepted`);
  }
  const db = new DatabaseSync(env.SQLITE_PATH);
  const user = db.prepare("SELECT role, password_hash FROM users WHERE email = 'cece@example.com'").get()!;
  db.close();
  assert.equal(user.role, "user");
  assert.match(user.password_hash as string, /^\$2[aby]\$/);
  assert.equal(statSync(env.SQLITE_PATH).mode & 0o077, 0);
});

test("a flood of sign-ins is turned away before password hashing", async () => {
  const responses = await Promise.all(Array.from({ length: 12 }, (_, i) => signIn(`flood${i}@example.com`, "salah-sandi")));
  const locations = responses.map((response) => response.headers.get("location"));
  assert.ok(locations.includes("/login?error=busy"), locations.join());
  assert.ok(locations.includes("/login?error=failed"), locations.join());
  await session();
});

test("an unreadable sign-in body is a bad request", async () => {
  const response = await fetch(`${base}/auth/login`, { method: "POST", headers: { "content-type": "text/plain" }, body: "nonsense" });
  assert.equal(response.status, 400);
});
