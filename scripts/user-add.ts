// Creates an account: pnpm user:add you@example.com
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { addUser } from "../lib/auth.ts";
import { openDB } from "../lib/db.ts";

async function readPassword(): Promise<string> {
  // Typed characters are swallowed so the password never shows on screen.
  const hidden = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = process.stdin.isTTY === true;
  const lines = createInterface({ input: process.stdin, output: hidden, terminal });
  if (terminal) process.stdout.write("Password: ");
  const password = await new Promise<string>((resolve) => {
    lines.once("line", resolve);
    lines.once("close", () => resolve(""));
  });
  lines.close();
  if (terminal) process.stdout.write("\n");
  return password;
}

const [email, ...rest] = process.argv.slice(2);
if (!email || rest.length > 0) {
  console.error("usage: pnpm user:add EMAIL");
  process.exit(1);
}
try {
  const db = openDB(process.env.SQLITE_PATH || "./data/dashboard.db");
  await addUser(db, email, await readPassword());
  db.close();
  console.log("Account created.");
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
