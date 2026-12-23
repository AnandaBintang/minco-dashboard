"use client";

import { useLinkStatus } from "next/link";

/** Inside a Link: marks the page as loading while it is followed. globals.css draws the progress bar. */
export function Pending() {
  return useLinkStatus().pending ? <span data-pending hidden /> : null;
}
