import { cookieName, normalizeEmail, sessionSeconds, signIn } from "../../../lib/auth.ts";
import { getDB } from "../../../lib/db.ts";
import { isSameOrigin, seeOther, sessionCookie } from "../../../lib/http.ts";
import { createLimiter } from "../../../lib/limiter.ts";

const limiter = createLimiter();

// Password hashing is deliberately slow and runs on the server's only thread.
// Capping it keeps a flood of made-up emails from stalling every page, and
// bounds how many accounts the limiter has to remember.
const maxHashing = 3;
let hashing = 0;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("forbidden", { status: 403 });
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 4096) return new Response("invalid request", { status: 400 });

  const form = await request.formData().catch(() => null);
  if (!form) return new Response("invalid request", { status: 400 });
  if (hashing >= maxHashing) return seeOther("/login?error=busy");
  const email = String(form.get("email") ?? "");
  const account = normalizeEmail(email);
  if (!limiter.attempt(account)) return seeOther("/login?error=throttled");

  hashing++;
  const token = await getDB()
    .then((db) => signIn(db, email, String(form.get("password") ?? "")))
    .finally(() => hashing--);
  if (!token) {
    console.warn("sign in failed");
    return seeOther("/login?error=failed");
  }
  limiter.forget(account);
  return seeOther("/", sessionCookie(cookieName, token, sessionSeconds));
}
