/** A page number out of range, or not a number, is moved to the nearest page. */
export function paginate(total: number, size: number, asked: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Math.floor(asked) || 1));
  return { page, pages, offset: (page - 1) * size };
}
