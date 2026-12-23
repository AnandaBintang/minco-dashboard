import { cookies } from "next/headers";
import { cookieName, signOut } from "../../../lib/auth.ts";
import { getDB } from "../../../lib/db.ts";
import { isSameOrigin, seeOther, sessionCookie } from "../../../lib/http.ts";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("forbidden", { status: 403 });
  const token = (await cookies()).get(cookieName)?.value;
  if (token) await signOut(await getDB(), token);
  return seeOther("/login", sessionCookie(cookieName, "", 0));
}
