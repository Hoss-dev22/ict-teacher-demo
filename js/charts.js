/* ==========================================================================
   Chart.js helpers – restrained motion and a consistent dark data palette
   ========================================================================== */
import { formatPercent, prefersReducedMotion } from "./utils.js";

const AXIS_COLOR = "#a7c7d8";
const GRID_COLOR = "rgba(94, 234, 212, 0.12)";
const TOOLTIP = {
  backgroundColor: "rgba(8, 24, 32, 0.96)",
  titleColor: "#fff",
  bodyColor: "#e8fff9",
  borderColor: "rgba(94, 234, 212, 0.4)",
  borderWidth: 1,
  padding: 11,
  cornerRadius: 10,
  displayColors: true,
  callbacks: {
    label: (ctx) => (ctx.parsed.y == null ? "N/A" : formatPercent(ctx.parsed.y)),
  },
};

const motion = () => (prefersReducedMotion()
  ? false
  : { duration: 720, easing: "easeOutQuart" });

/* Accept short helper aliases (background/border) as well as Chart.js names. */
function normalize(datasets) {
  return (datasets || []).map((d) => ({
    ...d,
    backgroundColor: d.backgroundColor || d.background || "rgba(45, 212, 191, 0.78)",
    borderColor: d.borderColor || d.border || "rgba(94, 234, 212, 1)",
  }));
}

export function createLineChart(ctx, { labels, datasets, options = {} }) {
  return new Chart(ctx, {
    type: "line",
    data: { labels, datasets: normalize(datasets) },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: motion(),
      layout: { padding: { top: 8, right: 8, bottom: 2, left: 2 } },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: {
            color: AXIS_COLOR,
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8,
            padding: 16,
            font: { size: 11.5 },
          },
        },
        tooltip: TOOLTIP,
      },
      scales: {
        x: {
          ticks: { color: AXIS_COLOR, font: { size: 11 } },
          grid: { color: GRID_COLOR, display: false },
          border: { color: GRID_COLOR },
        },
        y: {
          min: 0,
          max: 100,
          ticks: { color: AXIS_COLOR, font: { size: 11 }, callback: (v) => v + "%", stepSize: 20 },
          grid: { color: GRID_COLOR },
          border: { color: GRID_COLOR, display: false },
          title: { display: true, text: "Percentage (%)", color: AXIS_COLOR, font: { size: 11.5 } },
        },
      },
      elements: {
        line: { borderWidth: 2.5, tension: 0.28 },
        point: {
          radius: 3,
          hoverRadius: 6,
          backgroundColor: "#081722",
          borderWidth: 2.5,
        },
      },
      ...options,
    },
  });
}

export function createBarChart(ctx, { labels, datasets, options = {} }) {
  return new Chart(ctx, {
    type: "bar",
    data: { labels, datasets: normalize(datasets) },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: motion(),
      layout: { padding: { top: 8, right: 8, bottom: 2, left: 2 } },
      plugins: {
        legend: { display: false },
        tooltip: TOOLTIP,
      },
      scales: {
        x: {
          ticks: { color: AXIS_COLOR, font: { size: 11 } },
          grid: { display: false },
          border: { color: GRID_COLOR },
        },
        y: {
          min: 0,
          max: 100,
          ticks: { color: AXIS_COLOR, font: { size: 11 }, callback: (v) => v + "%", stepSize: 20 },
          grid: { color: GRID_COLOR },
          border: { color: GRID_COLOR, display: false },
        },
      },
      datasets: {
        bar: { borderRadius: 8, borderSkipped: false, maxBarThickness: 52, categoryPercentage: 0.7 },
      },
      ...options,
    },
  });
}

export const CHART_COLORS = {
  blue: "rgba(45, 212, 191, 0.82)",
  blueLine: "rgba(94, 234, 212, 1)",
  green: "rgba(52, 211, 153, 0.82)",
  greenLine: "rgba(52, 211, 153, 1)",
  orange: "rgba(244, 201, 107, 0.85)",
  purple: "rgba(167, 139, 250, 0.85)",
};
