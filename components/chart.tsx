"use client";

import {
  ArcElement, BarController, BarElement, CategoryScale, Chart as ChartJS, type ChartConfiguration, DoughnutController, Filler, Legend,
  LinearScale, LineController, LineElement, type Plugin, PointElement, Tooltip,
} from "chart.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { number, signed } from "../lib/format.ts";
import type { ChartData } from "../lib/minco-charts.ts";

ChartJS.register(ArcElement, BarController, BarElement, CategoryScale, DoughnutController, Filler, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip);

const day = 86_400_000;
const ranges = [7, 30, 90, 180];

/** The last `range` days of a dated chart; 0 keeps everything. */
function lastDays(data: ChartData, range: number): ChartData {
  if (!data.dates || range === 0) return data;
  const from = Date.parse(data.dates.at(-1)!) - (range - 1) * day;
  const first = data.dates.findIndex((date) => Date.parse(date) >= from);
  return {
    ...data,
    labels: data.labels.slice(first),
    series: data.series.map((series) => ({ ...series, values: series.values.slice(first) })),
  };
}

/** Axis labels drop "(sejak …)" and long tails so they do not squash the plot; tooltip and table keep them. */
function axisLabel(label: string): string {
  const short = label.replace(/ \(.*\)$/, "");
  return short.length > 24 ? `${short.slice(0, 23)}…` : short;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Writes the total in the hole of a doughnut. */
const totalInside: Plugin = {
  id: "totalInside",
  afterDatasetsDraw(chart) {
    const arc = chart.getDatasetMeta(0).data[0];
    if (!arc) return;
    const { ctx } = chart;
    const { x, y } = arc.getProps(["x", "y"], true);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = getComputedStyle(chart.canvas).color;
    ctx.font = `800 28px ${ChartJS.defaults.font.family}`;
    ctx.fillText(number(sum(chart.data.datasets[0].data as number[])), x, y);
    ctx.restore();
  },
};

function configure(data: ChartData, open: (href: string) => void): ChartConfiguration {
  const theme = getComputedStyle(document.documentElement);
  const read = (name: string) => theme.getPropertyValue(name).trim();
  const color = (index: number) => read(`--series-${(index % 5) + 1}`);
  const doughnut = data.kind === "doughnut";
  const area = data.kind === "line" && data.series.length === 1;
  const category = { grid: { display: false }, ticks: { callback: (_: unknown, i: number) => axisLabel(data.labels[i]) } };
  const value = { beginAtZero: true, border: { display: false }, grid: { color: read("--border") }, ticks: { precision: 0 } };

  return {
    type: data.kind,
    data: {
      labels: data.labels,
      datasets: data.series.map((series, i) => ({
        label: series.name,
        data: series.values,
        // Slices are told apart by label, bars and lines by series.
        backgroundColor: doughnut ? data.labels.map((_, slice) => color(slice * 2)) : area ? `${color(0)}1f` : color(i * 2),
        borderColor: doughnut ? read("--surface") : color(i * 2),
        ...(data.kind === "line" && { fill: area, cubicInterpolationMode: "monotone" as const, borderWidth: 2.5, pointRadius: series.values.length > 40 ? 0 : 3, pointHoverRadius: 6, pointBackgroundColor: color(i * 2) }),
        ...(data.kind === "bar" && { borderRadius: 6, maxBarThickness: 36 }),
        ...(doughnut && { hoverOffset: 8, borderWidth: 3 }),
      })),
    },
    options: {
      locale: "id-ID",
      maintainAspectRatio: false,
      layout: { padding: doughnut ? 8 : 0 },
      ...(doughnut && { cutout: "68%" }),
      ...(matchMedia("(prefers-reduced-motion: reduce)").matches && { animation: false }),
      indexAxis: data.horizontal ? "y" : "x",
      interaction: doughnut ? { mode: "nearest", intersect: true } : { mode: "index", intersect: false, axis: data.horizontal ? "y" : "x" },
      onClick: (_, [element]) => {
        const href = element && data.links?.[element.index];
        if (href) open(href);
      },
      onHover: (_, [element], chart) => {
        chart.canvas.style.cursor = element && data.links?.[element.index] ? "pointer" : "";
      },
      plugins: {
        legend: { display: doughnut || data.series.length > 1, position: "bottom", labels: { usePointStyle: true, pointStyle: "circle", boxHeight: 7, padding: 16 } },
        tooltip: {
          backgroundColor: read("--navy"),
          padding: 12,
          cornerRadius: 10,
          usePointStyle: true,
          callbacks: {
            label: ({ dataset, label, raw }) =>
              doughnut
                ? ` ${label}: ${number(raw as number)} (${Math.round(((raw as number) / (sum(dataset.data as number[]) || 1)) * 100)}%)`
                : ` ${dataset.label}: ${number(raw as number)}`,
            footer: ([item]) => {
              const lines = [];
              if (area && item.dataIndex > 0) {
                const { values } = data.series[0];
                lines.push(`${signed(values[item.dataIndex] - values[item.dataIndex - 1])} dari titik sebelumnya`);
              }
              if (data.links?.[item?.dataIndex]) lines.push("Klik untuk memfilter");
              return lines;
            },
          },
        },
      },
      scales: doughnut ? {} : data.horizontal ? { x: value, y: category } : { x: category, y: value },
    },
    plugins: doughnut ? [totalInside] : [],
  };
}

/** A chart with the same numbers as a table, for those who cannot see it. */
export function Chart({ data, caption }: { data: ChartData; caption: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chart = useRef<ChartJS | null>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [range, setRange] = useState(0);
  const shown = useMemo(() => lastDays(data, range), [data, range]);

  useEffect(() => {
    ChartJS.defaults.font.family = getComputedStyle(document.body).fontFamily;
    ChartJS.defaults.color = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim();
    const config = configure(shown, (href) => startTransition(() => router.push(href)));
    if (chart.current) {
      // Updated in place, so the bars move to their new values.
      chart.current.data = config.data;
      chart.current.options = config.options!;
      chart.current.update();
    } else {
      chart.current = new ChartJS(canvas.current!, config);
    }
  }, [shown, router]);
  useEffect(
    () => () => {
      chart.current?.destroy();
      chart.current = null;
    },
    [],
  );

  const span = data.dates ? (Date.parse(data.dates.at(-1)!) - Date.parse(data.dates[0])) / day : 0;
  const choices = ranges.filter((days) => days < span);

  return (
    <figure className={data.kind === "line" ? "card wide" : "card"}>
      {pending && <span data-pending hidden />}
      <div className="figure-head">
        <div>
          <figcaption>{data.title}</figcaption>
          <p className="note" aria-live="polite">{range === 0 ? caption : `${shown.labels[0]} – ${shown.labels.at(-1)}`}</p>
        </div>
        {choices.length > 0 && (
          <div className="segmented" role="group" aria-label={`Rentang waktu ${data.title}`}>
            {[...choices, 0].map((days) => (
              <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)}>
                {days === 0 ? "Semua" : `${days} hari`}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="plot" style={data.horizontal ? { height: `${Math.max(15, data.labels.length * 2 + 3)}rem` } : undefined}>
        <canvas ref={canvas} role="img" aria-label={data.title} />
      </div>
      <details>
        <summary>Lihat angka</summary>
        <div className="numbers">
          <table>
            <thead>
              <tr>
                <th scope="col">Kategori</th>
                {shown.series.map((series) => (
                  <th scope="col" key={series.name}>{series.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.labels.map((label, i) => {
                const href = shown.links?.[i];
                return (
                  <tr key={label}>
                    <th scope="row">{href ? <Link href={href}>{label}</Link> : label}</th>
                    {shown.series.map((series) => (
                      <td key={series.name}>{series.values[i]}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
