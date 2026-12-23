"use client";

import { useEffect, useRef } from "react";

export type Query = Record<string, string | string[] | undefined>;

// Both controls follow the address (Back, chart clicks, removed filters) without
// being remounted, which would drop keyboard focus.

export function Select({ name, label, value, all, options }: { name: string; label: string; value: string; all?: string; options: [string, string][] }) {
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    select.current!.value = value;
  }, [value]);
  return (
    <label>
      {label}
      <select ref={select} name={name} defaultValue={value}>
        {all && <option value="">{all}</option>}
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Search({ name, label, value, placeholder }: { name: string; label: string; value: string; placeholder: string }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Results of an earlier keystroke must not overwrite what is being typed.
    if (document.activeElement !== input.current) input.current!.value = value;
  }, [value]);
  return (
    <label className="search">
      {label}
      <input ref={input} type="search" name={name} defaultValue={value} placeholder={placeholder} />
    </label>
  );
}
