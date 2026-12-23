import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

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

export async function addUser(db: DatabaseSync, email: string, password: string): Promise<void> {
  email = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error(`"${email}" is not an email address`);
  if (password.length < minPasswordLength) throw new Error(`password must be at least ${minPasswordLength} characters`);
  // bcrypt silently ignores everything past 72 bytes.
  if (bcrypt.truncates(password)) throw new Error("password is longer than 72 bytes");
  const hash = await bcrypt.hash(password, cost);
  db.prepare("INSERT INTO users(email,password_hash) VALUES(?,?)").run(email, hash);
}

/**
 * Returns a new session token, or null for wrong credentials. Only the token's
 * hash is stored, so the database cannot be used to impersonate anyone.
 */
export async function signIn(db: DatabaseSync, email: string, password: string, now = new Date()): Promise<string | null> {
  const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(normalizeEmail(email));
  const matches = await bcrypt.compare(password, (user?.password_hash as string) ?? unknownUserHash);
  if (!user || !matches) return null;
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(seconds(now));
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").run(tokenHash(token), user.id as number, seconds(now) + sessionSeconds);
  return token;
}

export function isSignedIn(db: DatabaseSync, token: string, now = new Date()): boolean {
  return db.prepare("SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?").get(tokenHash(token), seconds(now)) !== undefined;
}

export function signOut(db: DatabaseSync, token: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash(token));
}
