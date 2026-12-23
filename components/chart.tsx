"use client";

import {
  ArcElement, BarController, BarElement, CategoryScale, Chart as ChartJS, DoughnutController, Legend,
  LinearScale, LineController, LineElement, PointElement, Tooltip,
} from "chart.js";
import { useEffect, useRef } from "react";
import type { ChartData } from "../lib/minco-charts.ts";

ChartJS.register(ArcElement, BarController, BarElement, CategoryScale, DoughnutController, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip);

/** A chart with the same numbers as a table, for those who cannot see it. */
export function Chart({ data, caption }: { data: ChartData; caption: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const theme = getComputedStyle(document.documentElement);
    const color = (index: number) => theme.getPropertyValue(`--series-${(index % 5) + 1}`).trim();
    // Slices are told apart by label, bars and lines by series.
    const colors = data.kind === "doughnut" ? data.labels.map((_, i) => color(i * 2)) : null;
    const chart = new ChartJS(canvas.current!, {
      type: data.kind,
      data: {
        labels: data.labels,
        datasets: data.series.map((series, i) => ({
          label: series.name,
          data: series.values,
          backgroundColor: colors ?? color(i * 2),
          borderColor: colors ? theme.getPropertyValue("--surface").trim() : color(i * 2),
        })),
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: data.kind === "doughnut" || data.series.length > 1, position: "bottom" } },
        scales: data.kind === "doughnut" ? {} : { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    });
    return () => chart.destroy();
  }, [data]);

  return (
    <figure className="card">
      <figcaption>{data.title}</figcaption>
      <p className="note">{caption}</p>
      <div className="plot">
        <canvas ref={canvas} role="img" aria-label={data.title} />
      </div>
      <details>
        <summary>Lihat angka</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Kategori</th>
              {data.series.map((series) => (
                <th scope="col" key={series.name}>{series.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.labels.map((label, i) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {data.series.map((series) => (
                  <td key={series.name}>{series.values[i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
