import Link from "next/link";
import type { ReactNode } from "react";
import { Chart } from "./chart.tsx";
import { Pending } from "./pending.tsx";
import { Icon, type IconName, Stats } from "./ui.tsx";
import { analytics } from "../lib/analytics.ts";
import { readChatbot } from "../lib/chatbot.ts";
import { getDB } from "../lib/db.ts";
import { dayMonth, importedLabel, longDate, monthLabel, number, shortDate, signed } from "../lib/format.ts";
import { currentWeek, filterOptions, listActivities } from "../lib/minco-plan.ts";
import { dailyChanges, recapImportedAt } from "../lib/pas.ts";

const empty = <p className="card empty">Belum ada data.</p>;
const chatbotDays = 30;

/** The month Minco Plan opens on. */
async function Activities() {
  const db = await getDB();
  const current = await currentWeek(db, new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }));
  if (!current) return empty;
  const activities = await listActivities(db, { month: current.month, week: "", executor: "", type: "", pillar: "", status: "", share: "" });
  const done = activities.filter((activity) => activity.executeStatus === "done").length;
  const { importedAt } = await filterOptions(db, current.month);
  const caption = `${monthLabel(current.month)} · ${importedLabel(importedAt!)}`;
  const link = (status: string) => `/minco-plan?month=${current.month}&week=&status=${status}#aktivitas`;
  return (
    <>
      <p className="note">{caption}</p>
      <Stats
        items={[
          { value: number(activities.length), label: "aktivitas" },
          { value: number(done), label: "selesai", share: done / activities.length },
          { value: number(activities.length - done), label: "belum selesai" },
        ]}
      />
      <Chart
        caption={caption}
        data={{
          title: "Status aktivitas",
          kind: "doughnut",
          labels: ["Selesai", "Belum"],
          series: [{ name: "Aktivitas", values: [done, activities.length - done] }],
          links: [link("done"), link("pending")],
        }}
      />
    </>
  );
}

async function Members() {
  const db = await getDB();
  const days = await dailyChanges(db);
  if (days.length === 0) return empty;
  const latest = days[days.length - 1];
  const previous = days.at(-2);
  const imported = importedLabel((await recapImportedAt(db))!);
  return (
    <>
      <p className="note">per {longDate(latest.date)} · {imported}</p>
      <Stats
        items={[
          { value: number(latest.total), label: "anggota" },
          ...(previous ? [{ value: signed(latest.change), label: `dari catatan sebelumnya (${longDate(previous.date)})` }] : []),
        ]}
      />
      <Chart
        caption={`${longDate(days[0].date)} – ${longDate(latest.date)} · ${imported}`}
        data={{
          title: "Tren total PAS",
          kind: "line",
          labels: days.map((day) => shortDate(day.date)),
          dates: days.map((day) => day.date),
          series: [{ name: "Total", values: days.map((day) => day.total) }],
        }}
      />
    </>
  );
}

async function Chatbot() {
  const data = await readChatbot((db) => analytics(db, chatbotDays));
  if (!data) return empty;
  const period = `${longDate(data.from)} – ${longDate(data.to)}`;
  return (
    <>
      <p className="note">{period} · pencatatan sejak {longDate(data.since)} · pesan terakhir {longDate(data.latest)}</p>
      <Stats
        items={[
          { value: number(data.conversations), label: "percakapan" },
          { value: number(data.creators), label: "kreator unik" },
        ]}
      />
      <Chart
        caption={period}
        data={{
          title: "Pesan per hari",
          kind: "line",
          labels: data.days.map((day) => dayMonth(day.day)),
          dates: data.days.map((day) => day.day),
          series: [
            { name: "Masuk dari kreator", values: data.days.map((day) => day.creator) },
            { name: "Keluar (chatbot dan Minco)", values: data.days.map((day) => day.bot + day.minco) },
          ],
        }}
      />
    </>
  );
}

function Module({ href, icon, title, children }: { href: string; icon: IconName; title: string; children: ReactNode }) {
  return (
    <section>
      <h2>
        <Link href={href}>
          <Icon name={icon} /> {title} <span aria-hidden="true">→</span>
          <Pending />
        </Link>
      </h2>
      {children}
    </section>
  );
}

export function Overview() {
  return (
    <div className="modules">
      <Module href="/minco-plan" icon="plan" title="Minco Plan"><Activities /></Module>
      <Module href="/pas-members" icon="members" title="PAS Members"><Members /></Module>
      <Module href="/chatbot-analytics" icon="chat" title="Chatbot"><Chatbot /></Module>
    </div>
  );
}
