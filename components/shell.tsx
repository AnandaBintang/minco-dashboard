import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { cookieName, isSignedIn } from "../lib/auth.ts";
import { getDB } from "../lib/db.ts";

const pages = [
  { href: "/", title: "Overview" },
  { href: "/minco-plan", title: "Minco Plan" },
  { href: "/pas-members", title: "PAS Members" },
  { href: "/chatbot-analytics", title: "Chatbot Analytics" },
] as const;

/**
 * The frame of every signed-in page. It checks the session, so each page must be
 * wrapped in it; load page data only inside components rendered as children.
 */
export async function Shell({ path, title, children }: { path: (typeof pages)[number]["href"]; title?: string; children?: ReactNode }) {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !isSignedIn(getDB(), token)) redirect("/login");

  return (
    <>
      <header className="topbar">
        <p className="wordmark">
          SUPERSTAR <span>AGENCY</span>
        </p>
        <nav aria-label="Utama">
          {pages.map((page) => (
            <a key={page.href} href={page.href} aria-current={page.href === path ? "page" : undefined}>
              {page.title}
            </a>
          ))}
        </nav>
        <form method="post" action="/auth/logout">
          <button type="submit">Keluar</button>
        </form>
      </header>
      <main className="content">
        <h1>{title ?? pages.find((page) => page.href === path)!.title}</h1>
        {children ?? <p className="card empty">Belum ada data.</p>}
      </main>
    </>
  );
}
