import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Pending } from "./pending.tsx";
import { Icon } from "./ui.tsx";
import { cookieName, isSignedIn } from "../lib/auth.ts";
import { getDB } from "../lib/db.ts";

const pages = [
  { href: "/", title: "Overview", icon: "overview", about: "Ringkasan komunitas, aktivitas Minco, dan chatbot." },
  { href: "/minco-plan", title: "Minco Plan", icon: "plan", about: "Rencana dan pelaksanaan aktivitas Minco per minggu." },
  { href: "/pas-members", title: "PAS Members", icon: "members", about: "Pertumbuhan dan profil anggota komunitas PAS." },
  { href: "/chatbot-analytics", title: "Chatbot Analytics", icon: "chat", about: "Interaksi kreator dengan chatbot WhatsApp." },
] as const;

/**
 * The frame of every signed-in page. It checks the session, so each page must be
 * wrapped in it; load page data only inside components rendered as children.
 */
export async function Shell({ path, title, tabs, children }: { path: (typeof pages)[number]["href"]; title?: string; tabs?: ReactNode; children: ReactNode }) {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !(await isSignedIn(await getDB(), token))) redirect("/login");
  const current = pages.find((page) => page.href === path)!;

  return (
    <div className="shell">
      <header className="sidebar dots">
        <p className="wordmark">
          SUPERSTAR <span>AGENCY</span>
        </p>
        <nav aria-label="Utama">
          {pages.map((page) => (
            <Link key={page.href} href={page.href} aria-current={page === current ? "page" : undefined}>
              <Icon name={page.icon} />
              <span>{page.title}</span>
              <Pending />
            </Link>
          ))}
        </nav>
        <form method="post" action="/auth/logout">
          <button type="submit">
            <Icon name="signout" />
            <span>Keluar</span>
          </button>
        </form>
      </header>
      <main className="content">
        <div className="banner dots">
          <h1>{title ?? current.title}</h1>
          <p>{current.about}</p>
          {tabs}
        </div>
        {children}
      </main>
    </div>
  );
}
