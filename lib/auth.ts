import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "mysql2/promise";
import { select } from "./db.ts";

export const cookieName = "session";
export const sessionSeconds = 12 * 60 * 60;
const minPasswordLength = 8;
const cost = 12;

// Compared against when no account matches, so response time does not reveal
// which emails exist.
const unknownUserHash = bcrypt.hashSync("unknown user", cost);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const seconds = (now: Date) => Math.floor(now.getTime() / 1000);

export async function addUser(db: Pool, email: string, password: string): Promise<void> {
  email = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error(`"${email}" is not an email address`);
  if (password.length < minPasswordLength) throw new Error(`password must be at least ${minPasswordLength} characters`);
  // bcrypt silently ignores everything past 72 bytes.
  if (bcrypt.truncates(password)) throw new Error("password is longer than 72 bytes");
  const hash = await bcrypt.hash(password, cost);
  await db.query("INSERT INTO users(email,password_hash) VALUES(?,?)", [email, hash]);
}

/**
 * Returns a new session token, or null for wrong credentials. Only the token's
 * hash is stored, so the database cannot be used to impersonate anyone.
 */
export async function signIn(db: Pool, email: string, password: string, now = new Date()): Promise<string | null> {
  const [user] = await select<{ id: number; password_hash: string }>(db, "SELECT id, password_hash FROM users WHERE email = ?", [normalizeEmail(email)]);
  const matches = await bcrypt.compare(password, user?.password_hash ?? unknownUserHash);
  if (!user || !matches) return null;
  await db.query("DELETE FROM sessions WHERE expires_at <= ?", [seconds(now)]);
  const token = randomBytes(32).toString("base64url");
  await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)", [tokenHash(token), user.id, seconds(now) + sessionSeconds]);
  return token;
}

export async function isSignedIn(db: Pool, token: string, now = new Date()): Promise<boolean> {
  return (await select(db, "SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?", [tokenHash(token), seconds(now)])).length > 0;
}

export async function signOut(db: Pool, token: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = ?", [tokenHash(token)]);
}
