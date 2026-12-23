export function Pager({ page, pages, link, previous = "Sebelumnya", next = "Berikutnya" }: {
  page: number;
  pages: number;
  link: (page: number) => string;
  previous?: string;
  next?: string;
}) {
  if (pages === 1) return null;
  return (
    <nav className="pager" aria-label="Halaman">
      {page > 1 && <a href={link(page - 1)}>{previous}</a>}
      <span className="note">halaman {page} dari {pages}</span>
      {page < pages && <a href={link(page + 1)}>{next}</a>}
    </nav>
  );
}
