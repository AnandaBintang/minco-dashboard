import Link from "next/link";
import { Pending } from "./pending.tsx";

const icons = {
  overview: "M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z",
  plan: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8.5 15.5l2 2 4.5-4.5",
  members: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18.5 15a7 7 0 0 1 3.5 6",
  chat: "M4 4h16v12H10l-5 4v-4H4zM8 9h8M8 12h5",
  signout: "M10 4H4v16h6M15 8l4 4-4 4M19 12H9",
  close: "M6 6l12 12M18 6L6 18",
};
export type IconName = keyof typeof icons;

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
);

/** Colored number cards. `share` (0 to 1) adds a bar. */
export function Stats({ items }: { items: { value: string; label: string; share?: number }[] }) {
  return (
    <ul className="stats">
      {items.map(({ value, label, share }) => (
        <li key={label}>
          <strong>{value}</strong> <span>{label}</span>
          {share !== undefined && <progress value={share} max={1} aria-label={label} />}
        </li>
      ))}
    </ul>
  );
}

/** A choice of views or periods, each with its own address. */
export function Segmented({ label, options }: { label: string; options: { href: string; text: string; current: boolean }[] }) {
  return (
    <nav className="segmented" aria-label={label}>
      {options.map(({ href, text, current }) => (
        <Link key={href} href={href} scroll={false} aria-current={current ? "page" : undefined}>
          {text}
          <Pending />
        </Link>
      ))}
    </nav>
  );
}

/** The filters in use, each a link that removes it. */
export function ActiveFilters({ filters }: { filters: { text: string; href: string }[] }) {
  if (filters.length === 0) return null;
  return (
    <ul className="chips" aria-label="Filter aktif">
      {filters.map(({ text, href }) => (
        <li key={text}>
          <Link href={href} scroll={false} title="Hapus filter">
            {text} <Icon name="close" />
            <Pending />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Initials in a circle, for scanning lists of people. */
export function Avatar({ name }: { name: string }) {
  const words = name.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  return <span className="avatar" aria-hidden="true">{words.slice(0, 2).map((word) => [...word][0].toUpperCase()).join("") || "#"}</span>;
}
