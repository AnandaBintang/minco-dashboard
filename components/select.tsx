export type Query = Record<string, string | string[] | undefined>;

export function Select({ name, label, value, all, options }: { name: string; label: string; value: string; all?: string; options: [string, string][] }) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value} key={value}>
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
