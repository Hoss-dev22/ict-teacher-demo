/* ==========================================================================
   Dashboard – live overview from /analytics/summary
   ========================================================================== */
import { getSummary, activeClasses } from "./data.js";
import {
  formatNumber, formatPercent, formatDate, escapeHtml,
  statusBadge, showAlert, clearAlerts, animateNumber, errorState,
} from "./utils.js";
import { icon, emptyState } from "./icons.js";
import { createBarChart, CHART_COLORS } from "./charts.js";
import { skeletonLines, skeletonCards, skeletonTable } from "./loading.js";

const ALERT_ID = "dashboard-alert";
let charts = {};

const el = (id) => document.getElementById(id);

function showLoadingState() {
  ["stat-students", "stat-classes", "stat-passrate", "stat-at-risk"].forEach((id) => {
    const node = el(id);
    if (node) node.innerHTML = '<span class="skeleton skeleton-stat" aria-hidden="true"></span>';
  });
  const placeholders = [
    ["class-performance", skeletonCards(3, "class-skeleton")],
    ["recent-assessments", skeletonLines(4)],
    ["at-risk-list", skeletonLines(3)],
    ["chart-skeleton", skeletonCards(1)],
  ];
  placeholders.forEach(([id, html]) => {
    const node = el(id);
    if (node) node.innerHTML = html;
  });
  const canvas = el("chart-overview");
  if (canvas) canvas.style.display = "none";
  const chart = el("chart-empty");
  if (chart) chart.textContent = "";
}

export async function renderDashboard() {
  clearAlerts(ALERT_ID);
  showLoadingState();
  try {
    const data = await getSummary();
    const p = data.profile || {};

    el("dash-school").textContent = p.school_name || "Your school";
    el("dash-teacher").textContent = p.teacher_name || "–";
    el("dash-subject").textContent = p.subject_name || "–";
    el("dash-year").textContent = p.academic_year || "–";

    animateNumber(el("stat-students"), data.totals?.students, formatNumber);
    animateNumber(el("stat-classes"), data.totals?.classes, formatNumber);
    animateNumber(el("stat-passrate"), data.overall_pass_rate, formatPercent);
    el("stat-passrate-note").textContent = data.overall_pass_rate == null
      ? "No published results yet"
      : "Assessment pass rate • published only";
    animateNumber(el("stat-at-risk"), data.students_at_risk, formatNumber);
    el("stat-at-risk-note").textContent = data.students_missing_results
      ? `${data.students_missing_results} with missing results`
      : "Failing or declining students";

    renderClassPerformance(activeClasses(data));
    renderRecent(data.recent_assessments || []);
    renderAttention(data.attention || []);
    renderChart(activeClasses(data));
  } catch (err) {
    const message = err.message || "Failed to load dashboard";
    ["stat-students", "stat-classes", "stat-passrate", "stat-at-risk"].forEach((id) => {
      const node = el(id);
      if (node) node.textContent = "N/A";
    });
    ["class-performance", "recent-assessments", "at-risk-list", "chart-skeleton"].forEach((id) => {
      const node = el(id);
      if (node) node.innerHTML = errorState(message);
    });
    showAlert(ALERT_ID, { type: "danger", message });
  }
}

function renderClassPerformance(classes) {
  const container = el("class-performance");
  if (!container) return;
  if (!classes.length) {
    container.innerHTML = emptyState("school", "No active classes", "Add a class to start tracking performance.");
    return;
  }
  container.innerHTML = classes.map((c) => {
    const latest = c.latest_assessment;
    return `
      <div class="detail-item class-row">
        <div class="row-heading">
          <div class="row-icon">${icon("school")}</div>
          <div class="row-copy">
            <strong>${escapeHtml(c.name)}</strong>
            <div class="attention-meta">
              ${formatNumber(c.student_count)} students • Pass mark ${formatNumber(c.passing_mark)}% •
              ${latest ? `Latest: ${escapeHtml(latest.name)} (${formatDate(latest.date)})` : "No published assessment yet"}
            </div>
          </div>
          <div class="row-actions">
            ${statusBadge(c.performance_status)}
            <button class="action-link" data-action="view-class" data-id="${escapeHtml(c.id)}">
              Details ${icon("arrow-right")}
            </button>
          </div>
        </div>
        <div class="class-metrics">
          <div class="metric"><span class="metric-label">Class average</span><span class="metric-value">${formatPercent(c.class_average)}</span></div>
          <div class="metric"><span class="metric-label">Overall class pass rate</span><span class="metric-value">${formatPercent(c.overall_pass_rate)}</span></div>
          <div class="metric"><span class="metric-label">Published assessments</span><span class="metric-value">${formatNumber(c.assessment_count)}</span></div>
        </div>
      </div>
    `;
  }).join("");
}

function renderRecent(items) {
  const container = el("recent-assessments");
  if (!container) return;
  if (!items.length) {
    container.innerHTML = emptyState("clipboard", "No assessment data yet", "Publish an assessment to see recent results.");
    return;
  }
  container.innerHTML = items.map((a) => `
    <div class="recent-item">
      <div class="recent-icon">${icon("clipboard")}</div>
      <div class="meta">
        <div class="name">${escapeHtml(a.name)}</div>
        <div class="sub">${escapeHtml(a.type || "Assessment")} • ${escapeHtml(a.class || "–")} • ${formatDate(a.date)}</div>
      </div>
      <div class="recent-actions">
        <span class="badge badge-neutral">${formatNumber(a.attended)} present</span>
        <span class="sub">Pass ${formatPercent(a.pass_rate)}</span>
        <span class="recent-average">Avg ${formatPercent(a.average)}</span>
        <button class="action-link" data-action="view-assessment-report" data-id="${escapeHtml(a.id)}">Report</button>
      </div>
    </div>
  `).join("");
}

function renderAttention(items) {
  const container = el("at-risk-list");
  if (!container) return;
  const counter = el("at-risk-count");
  if (counter) counter.textContent = String(items.length);
  if (!items.length) {
    container.innerHTML = emptyState("check", "No students need attention", "Every published result is on track.");
    return;
  }
  container.innerHTML = items.map((a) => `
    <div class="attention-item ${escapeHtml(a.kind)}">
      <div class="attention-top">
        <div>
          <div class="attention-name">${escapeHtml(a.name)}</div>
          <div class="attention-meta">${escapeHtml(a.class || "–")} • Avg ${formatPercent(a.average)} • Rank ${a.rank ? `#${a.rank}` : "N/A"}</div>
        </div>
        <span class="badge ${a.kind === "academic" ? "badge-danger" : "badge-warning"}">
          ${a.kind === "academic" ? "Academic" : "Missing result"}
        </span>
      </div>
      <div class="attention-reason">${escapeHtml(a.reason)}</div>
      <div class="attention-action">Suggested: ${escapeHtml(a.suggested_action)}</div>
      <button class="action-link" data-action="open-profile" data-id="${escapeHtml(a.student_id)}">Open Profile ${icon("arrow-right")}</button>
    </div>
  `).join("");
}

function renderChart(classes) {
  const ctx = el("chart-overview");
  if (!ctx) return;
  ctx.style.display = "";
  const skeleton = el("chart-skeleton");
  if (skeleton) skeleton.innerHTML = "";
  const empty = el("chart-empty");
  const scored = classes.filter((c) => c.class_average != null);
  if (charts.overview) {
    charts.overview.destroy();
    charts.overview = null;
  }
  if (empty) {
    empty.textContent = scored.length
      ? "Only classes with published results are shown."
      : "No assessment data yet — averages appear here after you publish results.";
  }
  if (!scored.length) return;
  charts.overview = createBarChart(ctx, {
    labels: scored.map((c) => c.name),
    datasets: [{
      label: "Class average (%)",
      data: scored.map((c) => c.class_average),
      background: CHART_COLORS.blue,
    }],
  });
}
