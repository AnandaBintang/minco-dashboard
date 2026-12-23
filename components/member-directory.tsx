import { Chart } from "./chart.tsx";
import { Select, type Query } from "./select.tsx";
import { getDB } from "../lib/db.ts";
import { formatDate, importedLabel } from "../lib/format.ts";
import { distributions, memberOptions, platforms, profileSummary, searchMembers, unknown } from "../lib/members.ts";
import { roman } from "../lib/pas-profiles.ts";

const longDate = (date: string) => formatDate(date, { day: "numeric", month: "long", year: "numeric" });

export function MemberDirectory({ query }: { query: Query }) {
  const db = getDB();
  const summary = profileSummary(db);
  if (summary.count === 0) return null;

  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");
  const filter = { q: one("q"), region: one("region"), niche: one("niche"), platform: one("platform"), volume: one("volume") };
  const { total, page, pages, members } = searchMembers(db, filter, Number(one("page")));
  const link = (to: number) => `?${new URLSearchParams({ ...filter, page: String(to) })}#anggota`;
  const { regions, niches, volumes } = memberOptions(db);

  const dates = !summary.last
    ? "tanggal tidak diketahui"
    : summary.first === summary.last
      ? longDate(summary.last)
      : `${longDate(summary.first!)} – ${longDate(summary.last)}`;
  const label = `${summary.count.toLocaleString("id-ID")} profil per ${dates}`;
  const same = (values: string[]) => values.map((value): [string, string] => [value, value]);

  return (
    <>
      <h2>Profil anggota</h2>
      <p className="note">
        {label} · dari sheet profil wilayah, bukan total resmi · {importedLabel(summary.importedAt!)}
      </p>
      <div className="charts">
        {distributions(db).map(({ title, entries }) => (
          <Chart
            key={title}
            caption={label}
            data={{ title, kind: "bar", labels: entries.map(([name]) => name), series: [{ name: "Anggota", values: entries.map(([, n]) => n) }] }}
          />
        ))}
      </div>

      <h2 id="anggota">Daftar anggota</h2>
      <form className="card filters" method="get" action="#anggota">
        <label>
          Nama atau username
          <input type="search" name="q" defaultValue={filter.q} key={filter.q} />
        </label>
        <Select name="region" label="Wilayah" value={filter.region} all="Semua" options={same(regions)} />
        <Select name="niche" label="Niche" value={filter.niche} all="Semua" options={same(niches)} />
        <Select name="platform" label="Platform" value={filter.platform} all="Semua" options={Object.entries(platforms)} />
        <Select name="volume" label="PAS Volume" value={filter.volume} all="Semua" options={volumes.map((v) => [v, `Vol ${roman[Number(v) - 1]}`])} />
        <button type="submit">Cari</button>
      </form>
      <p className="note">
        {total.toLocaleString("id-ID")} anggota cocok · halaman {page} dari {pages}
      </p>
      {members.length === 0 ? (
        <p className="card empty">Tidak ada anggota untuk pencarian ini.</p>
      ) : (
        <div className="card scroll">
          <table>
            <thead>
              <tr>
                {["Nama", "Username", "Wilayah", "Niche", "Platform", "PAS Volume", "GMV TikTok", "Followers"].map((heading) => (
                  <th scope="col" key={heading}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((member, i) => (
                <tr key={i}>
                  <th scope="row">{member.name || unknown}</th>
                  <td>{member.username ? `@${member.username}` : unknown}</td>
                  <td>{member.region}</td>
                  <td>{member.niche || unknown}</td>
                  <td>{member.shopee ? platforms.shopee : platforms.tiktok}</td>
                  <td>{member.volume ? `Vol ${roman[member.volume - 1]}` : unknown}</td>
                  <td>{member.gmv || unknown}</td>
                  <td>{member.followers === null ? unknown : member.followers.toLocaleString("id-ID")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Halaman">
          {page > 1 && <a href={link(page - 1)}>Sebelumnya</a>}
          {page < pages && <a href={link(page + 1)}>Berikutnya</a>}
        </nav>
      )}
    </>
  );
}
