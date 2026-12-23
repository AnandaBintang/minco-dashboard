import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

/** Colors the browser bar on phones; the same navy as --navy. */
export const viewport: Viewport = { themeColor: "#17255a", viewportFit: "cover" };

export const metadata: Metadata = {
  title: { template: "%s · Superstar Dashboard", default: "Superstar Dashboard" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
