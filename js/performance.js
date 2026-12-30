/* ==========================================================================
   Performance page – rankings, risk detection and score trends
   ========================================================================== */
import { getSummary, activeClasses, activeStudents } from "./data.js";
import {
  escapeHtml, formatDate, formatNumber, formatPercent,
  statusBadge, showAlert, clearAlerts, getScoreThresholds, errorState,
} from "./utils.js";
import { createLineChart, CHART_COLORS } from "./charts.js";
import { icon, emptyState } from "./icons.js";
import { skeletonCards, skeletonLines, skeletonTable } from "./loading.js";

const ALERT_ID = "performance-alert";
let summary = null;
let chart = null;
let listenersReady = false;

const el = (id) => document.getElementById(id);

export async function renderPerformance() {
  clearAlerts(ALERT_ID);
  ["performance-summary"].forEach((id) => {
    const node = el(id);
    if (node) node.innerHTML = skeletonCards(4);
  });
  const ranking = el("performance-ranking");
  if (ranking) ranking.innerHTML = skeletonTable(6, 5);
  const risk = el("performance-risk-list");
  if (risk) risk.innerHTML = skeletonLines(4);
  try {
    summary = await getSummary();
    if (!listenersReady) {
      listenersReady = true;
      ["performance-class", "performance-risk", "performance-search"].forEach((id) => {
        el(id)?.addEventListener("input", renderContent);
        el(id)?.addEventListener("change", renderContent);
      });
    }
    const select = el("performance-class");
    if (select && select.options.length <= 1) {
      select.innerHTML = '<option value="">All classes</option>' +
        activeClasses(summary).map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join("");
    }
    renderContent();
  } catch (err) {
    const message = err.message || "Failed to load performance";
    ["performance-summary", "performance-ranking", "performance-risk-list"].forEach((id) => {
      const node = el(id);
      if (node) node.innerHTML = errorState(message);
    });
    showAlert(ALERT_ID, { type: "danger", message });
  }
}

function renderContent() {
  if (!summary) return;
  const classId = el("performance-class")?.value || "";
  const risk = el("performance-risk")?.value || "all";
  const search = (el("performance-search")?.value || "").toLowerCase().trim();

  const students = activeStudents(summary).filter((s) => {
    if (classId && s.class_id !== classId) return false;
    if (search && !s.name.toLowerCase().includes(search)) return false;
    if (risk === "academic" && s.risk_kind !== "academic") return false;
    if (risk === "missing" && s.risk_kind !== "missing") return false;
    if (risk === "none" && s.risk_kind) return false;
    return true;
  }).sort((a, b) => (a.rank || 9999) - (b.rank || 9999));

  const summaryBox = el("performance-summary");
  if (summaryBox) {
    summaryBox.innerHTML = `
      <div class="detail-item"><span class="label">Students shown</span><span class="value">${students.length}</span></div>
      <div class="detail-item"><span class="label">With results</span><span class="value">${students.filter((s) => s.average != null).length}</span></div>
      <div class="detail-item"><span class="label">Class pass rate</span><span class="value">${formatPercent(summary.overall_class_pass_rate)}</span></div>
      <div class="detail-item"><span class="label">Academic concerns</span><span class="value">${students.filter((s) => s.risk_kind === "academic").length}</span></div>
      <div class="detail-item"><span class="label">Missing results</span><span class="value">${students.filter((s) => s.risk_kind === "missing").length}</span></div>
    `;
  }

  const ranking = el("performance-ranking");
  if (ranking) {
    ranking.innerHTML = students.length ? `
      <table class="data-table ranking-table">
        <thead><tr><th>Rank</th><th>Student</th><th>Class</th><th>Average</th><th>Latest</th><th>Status</th><th>Profile</th></tr></thead>
        <tbody>${students.map((s) => {
          const status = s.risk_kind === "missing" ? "Missing result" : s.risk_kind ? "At risk" : s.average != null ? "On track" : "No data";
          return `<tr>
            <td>${s.rank ? `#${formatNumber(s.rank)}` : "N/A"}</td>
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td>${escapeHtml(s.class_name || "–")}</td>
            <td>${formatPercent(s.average)}</td>
            <td>${s.latest ? `<span class="score-chip ${escapeHtml(s.latest.band.class)}">${formatPercent(s.latest.percentage)}</span>` : "N/A"}</td>
            <td>${statusBadge(status)}</td>
            <td><button class="action-link" data-action="open-profile" data-id="${escapeHtml(s.id)}">Open</button></td>
          </tr>`;
        }).join("")}</tbody>
      </table>` : emptyState("search", "No students match these filters", `Showing 0 of ${activeStudents(summary).length} active students. Try a different class, search term or risk filter.`);
  }

  const attention = el("performance-risk-list");
  if (attention) {
    const visibleIds = new Set(students.map((s) => s.id));
    const items = (summary.attention || []).filter((a) => {
      if (!visibleIds.has(a.student_id)) return false;
      if (risk !== "all" && a.kind !== risk) return false;
      if (search && !`${a.name || ""} ${a.reason || ""}`.toLowerCase().includes(search)) return false;
      return true;
    });
    attention.innerHTML = items.length ? items.map((a) => `
      <div class="attention-item ${escapeHtml(a.kind)}">
        <div class="attention-name">${escapeHtml(a.name)} <span class="panel-sub">${escapeHtml(a.class || "–")}</span></div>
        <div class="attention-reason">${escapeHtml(a.reason)}</div>
        <div class="attention-action">${escapeHtml(a.suggested_action)}</div>
        <button class="action-link" data-action="open-profile" data-id="${escapeHtml(a.student_id)}">Open Profile ${icon("arrow-right")}</button>
      </div>
    `).join("") : emptyState("check", "No concerns in this view", `Checked ${students.length} visible student${students.length === 1 ? "" : "s"}; none match this concern filter.`);
  }

  renderBands();
  renderTrend(classId);
}

function renderBands() {
  const target = el("performance-bands");
  if (!target) return;
  const t = getScoreThresholds();
  const rows = [
    ["Excellent", "score-excellent", t.excellent_min, 100],
    ["Very Good", "score-very-good", t.very_good_min, t.excellent_min],
    ["Good", "score-good", t.good_min, t.very_good_min],
    ["Average", "score-average", t.average_min, t.good_min],
    ["Below Average", "score-below-average", t.below_average_min, t.average_min],
    ["Poor", "score-poor", t.poor_min, t.below_average_min],
    ["Very Poor", "score-very-poor", 0, t.poor_min],
  ];
  target.innerHTML = rows.map(([label, css, min, max]) => `
    <div class="score-row">
      <span class="score-swatch" style="background:var(--${css === "score-very-poor" ? "color-very-poor" : css.replace("score-", "color-").replace("-", "-")});"></span>
      <label>${escapeHtml(label)}</label>
      <span class="panel-sub">${formatNumber(min)}–${formatNumber(max)}%</span>
    </div>
  `).join("") + `<p class="form-hint" style="margin-top:10px;">Band colours and cut-offs are set in Settings.</p>`;
}

function renderTrend(classId) {
  const ctx = el("chart-performance");
  if (!ctx) return;
  if (chart) { chart.destroy(); chart = null; }
  const byDate = new Map();
  (summary.assessments || []).forEach((a) => {
    if (classId && a.class_id !== classId) return;
    if (a.average == null) return;
    if (!byDate.has(a.date)) byDate.set(a.date, []);
    byDate.get(a.date).push(a);
  });
  const dates = [...byDate.keys()].sort();
  if (!dates.length) return;
  const classIds = [...new Set(dates.flatMap((d) => byDate.get(d).map((a) => a.class_id)))];
  const palette = [CHART_COLORS.blueLine, CHART_COLORS.greenLine, CHART_COLORS.purple, CHART_COLORS.orange];
  const datasets = classIds.map((cid, index) => {
    const name = (summary.classes.find((c) => c.id === cid) || {}).name || "Class";
    return {
      label: name,
      data: dates.map((d) => {
        const rows = byDate.get(d).filter((a) => a.class_id === cid);
        return rows.length ? rows[0].average : null;
      }),
      background: palette[index % palette.length],
      border: palette[index % palette.length],
      tension: 0.25,
      spanGaps: true,
    };
  });
  chart = createLineChart(ctx, { labels: dates.map((d) => formatDate(d)), datasets });
}
