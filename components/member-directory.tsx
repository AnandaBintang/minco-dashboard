import { Chart } from "./chart.tsx";
import { FilterForm } from "./filter-form.tsx";
import { Pager } from "./pager.tsx";
import { Search, Select, type Query } from "./select.tsx";
import { ActiveFilters, Avatar } from "./ui.tsx";
import { getDB } from "../lib/db.ts";
import { importedLabel, longDate } from "../lib/format.ts";
import { distributions, memberOptions, platforms, profileSummary, searchMembers, unknown } from "../lib/members.ts";
import { roman } from "../lib/pas-profiles.ts";

const headings = ["Nama", "Username", "Wilayah", "Niche", "Platform", "PAS Volume", "GMV TikTok", "Followers"];

export async function MemberDirectory({ query }: { query: Query }) {
  const db = await getDB();
  const summary = await profileSummary(db);
  if (summary.count === 0) return null;

  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const filter = { q: one("q"), region: one("region"), niche: one("niche"), platform: one("platform"), volume: one("volume") };
  const { total, page, pages, members } = await searchMembers(db, filter, Number(one("page")));
  const link = (to: number) => `?${new URLSearchParams({ ...filter, page: String(to) })}#anggota`;
  const { regions, niches, volumes } = await memberOptions(db);

  const dates = !summary.last
    ? "tanggal tidak diketahui"
    : summary.first === summary.last
      ? longDate(summary.last)
      : `${longDate(summary.first!)} – ${longDate(summary.last)}`;
  const label = `${summary.count.toLocaleString("id-ID")} profil per ${dates}`;
  const same = (values: string[]) => values.map((value): [string, string] => [value, value]);
  const active = (
    [
      ["q", `Cari: ${filter.q}`],
      ["region", `Wilayah: ${filter.region}`],
      ["niche", `Niche: ${filter.niche}`],
      ["platform", `Platform: ${platforms[filter.platform as keyof typeof platforms] ?? filter.platform}`],
      ["volume", `Vol ${roman[Number(filter.volume) - 1] ?? filter.volume}`],
    ] as const
  ).filter(([key]) => filter[key]);

  return (
    <>
      <h2>Profil anggota</h2>
      <p className="note">
        {label} · dari sheet profil wilayah, bukan total resmi · {importedLabel(summary.importedAt!)}
      </p>
      <div className="charts">
        {(await distributions(db)).map(({ title, entries }) => (
          <Chart
            key={title}
            caption={label}
            data={{ title, kind: "bar", horizontal: true, labels: entries.map(([name]) => name), series: [{ name: "Anggota", values: entries.map(([, n]) => n) }] }}
          />
        ))}
      </div>

      <h2 id="anggota">Daftar anggota</h2>
      <FilterForm action="#anggota">
        <Search name="q" label="Nama atau username" value={filter.q} placeholder="Cari anggota…" />
        <Select name="region" label="Wilayah" value={filter.region} all="Semua" options={same(regions)} />
        <Select name="niche" label="Niche" value={filter.niche} all="Semua" options={same(niches)} />
        <Select name="platform" label="Platform" value={filter.platform} all="Semua" options={Object.entries(platforms)} />
        <Select name="volume" label="PAS Volume" value={filter.volume} all="Semua" options={volumes.map((v) => [v, `Vol ${roman[Number(v) - 1]}`])} />
      </FilterForm>
      <ActiveFilters filters={active.map(([key, text]) => ({ text, href: `?${new URLSearchParams({ ...filter, [key]: "" })}` }))} />
      <p className="note">
        {total.toLocaleString("id-ID")} anggota cocok · halaman {page} dari {pages}
      </p>
      {members.length === 0 ? (
        <p className="card empty">Tidak ada anggota untuk pencarian ini.</p>
      ) : (
        <div className="card scroll">
          <table className="stack">
            <thead>
              <tr>
                {headings.map((heading) => (
                  <th scope="col" key={heading}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((member, i) => (
                <tr key={i}>
                  <th scope="row"><span className="person"><Avatar name={member.name} /> {member.name || unknown}</span></th>
                  <td data-label={headings[1]}>{member.username ? `@${member.username}` : unknown}</td>
                  <td data-label={headings[2]}>{member.region}</td>
                  <td data-label={headings[3]}>{member.niche || unknown}</td>
                  <td data-label={headings[4]}>{member.shopee ? platforms.shopee : platforms.tiktok}</td>
                  <td data-label={headings[5]}>{member.volume ? `Vol ${roman[member.volume - 1]}` : unknown}</td>
                  <td data-label={headings[6]}>{member.gmv || unknown}</td>
                  <td data-label={headings[7]}>{member.followers === null ? unknown : member.followers.toLocaleString("id-ID")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} pages={pages} link={link} />
    </>
  );
}
