// Indonesian labels for stored dates.

/** For YYYY-MM-DD or YYYY-MM-01 values, which carry no time zone. */
export const formatDate = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleDateString("id-ID", { ...options, timeZone: "UTC" });

export const longDate = (date: string) => formatDate(date, { day: "numeric", month: "long", year: "numeric" });
export const shortDate = (date: string) => formatDate(date, { day: "numeric", month: "short", year: "numeric" });
export const dayMonth = (date: string) => formatDate(date, { day: "numeric", month: "short" });

export const number = (value: number) => value.toLocaleString("id-ID");
export const signed = (value: number | null) => (value === null ? "-" : value > 0 ? `+${number(value)}` : number(value));

export const monthLabel = (month: string) => formatDate(`${month}-01`, { month: "long", year: "numeric" });

export const importedLabel = (importedAt: string) =>
  `data diimpor ${new Date(importedAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })}`;
