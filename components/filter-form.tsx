"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, type ReactNode, useEffect, useRef, useTransition } from "react";

/** A GET form that applies itself on change. Without JavaScript it shows a submit button. */
export function FilterForm({ children, action }: { children: ReactNode; action?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(form: HTMLFormElement, typing = false) {
    clearTimeout(timer.current);
    const query = new URLSearchParams([...new FormData(form)].map(([name, value]): [string, string] => [name, String(value)]));
    // Typing replaces the address, so Back does not step through every letter.
    startTransition(() => router[typing ? "replace" : "push"](`?${query}`, { scroll: false }));
  }

  function change(event: ChangeEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    if ((event.target as HTMLElement).tagName === "SELECT") return apply(form);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply(form, true), 300);
  }

  return (
    <form
      className="card filters"
      method="get"
      action={action}
      onChange={change}
      onSubmit={(event) => {
        event.preventDefault();
        apply(event.currentTarget);
      }}
    >
      {pending && <span data-pending hidden />}
      {children}
      <noscript>
        <button type="submit" className="primary">Terapkan</button>
      </noscript>
    </form>
  );
}
