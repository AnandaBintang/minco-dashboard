// Drives the built app over HTTP with a temporary database: `pnpm test`.
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { createApp } from "./app.ts";
import { createLimiter, maxFailedSignIns, signInWindowMs } from "../lib/limiter.ts";

const pages = { "/": "Overview", "/minco-plan": "Minco Plan", "/pas-members": "PAS Members", "/chatbot-analytics": "Chatbot Analytics" };
const app = createApp();
const { env, addUser, get, post, signIn, session } = app;

async function expectSignInPage(path: string, cookie?: string) {
  const response = await get(path, cookie);
  assert.equal(response.status, 307, path);
  assert.equal(response.headers.get("location"), "/login");
}

before(async () => {
  assert.equal(addUser("Cece@Example.com", "rahasia-123").status, 0);
  await app.start();
});

after(app.stop);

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
  const response = await fetch(`${app.base}/auth/login`, { method: "POST", headers: { "content-type": "text/plain" }, body: "nonsense" });
  assert.equal(response.status, 400);
});
