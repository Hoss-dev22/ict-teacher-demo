/* ==========================================================================
   Reports & history – class, student, assessment and year summaries.
   Previews and exports both come from the same live analytics summary.
   ========================================================================== */
import { getToken } from "./api.js";
import { getSummary } from "./data.js";
import {
  clearAlerts, escapeHtml, formatDate, formatNumber,
  formatPercent, showAlert, statusBadge, errorState,
} from "./utils.js";
import { icon } from "./icons.js";
import { skeletonCards, skeletonLines } from "./loading.js";

const ALERT_ID = "reports-alert";
let summary = null;
let ready = false;
let activeRequest = 0;

const el = (id) => document.getElementById(id);

export async function renderReports(params = new URLSearchParams()) {
  clearAlerts(ALERT_ID);
  const container = el("reports-content");
  if (container) container.innerHTML = skeletonCards(3) + skeletonLines(5);
  try {
    summary = await getSummary();
    if (!ready) {
      ready = true;
      el("report-scope")?.addEventListener("change", () => {
        populateItems();
        renderPreview();
      });
      el("report-item")?.addEventListener("change", renderPreview);
      el("report-period")?.addEventListener("change", renderPreview);
      document.querySelectorAll("[data-report-export]").forEach((button) => {
        button.addEventListener("click", () => exportReport(button.dataset.reportExport));
      });
    }
    populatePeriods();

    const scopeParam = params.get("scope");
    const itemParam = params.get("class") || params.get("student") || params.get("assessment");
    if (["summary", "class", "student", "assessment", "year"].includes(scopeParam)) {
      el("report-scope").value = scopeParam;
    }
    populateItems();
    if (itemParam && [...el("report-item").options].some((o) => o.value === itemParam)) {
      el("report-item").value = itemParam;
    }
    renderPreview();
  } catch (err) {
    if (container) container.innerHTML = errorState(err.message || "Failed to load reports");
    showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to load reports" });
  }
}

function populatePeriods() {
  const select = el("report-period");
  if (!select || select.dataset.ready === "true") return;
  const years = new Set();
  (summary.all_assessments || []).forEach((a) => {
    if (a.date) years.add(String(a.date).slice(0, 4));
  });
  (summary.classes || []).forEach((c) => {
    if (c.academic_year) years.add(String(c.academic_year));
  });
  if (summary.profile?.academic_year) years.add(String(summary.profile.academic_year));
  select.innerHTML = '<option value="">All available records</option>' +
    [...years].sort().reverse().map((y) => `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`).join("");
  select.dataset.ready = "true";
}

function populateItems() {
  const select = el("report-item");
  if (!select) return;
  const scope = el("report-scope")?.value || "summary";
  const options = [];
  if (scope === "class") {
    options.push(["", "All classes"]);
    (summary.classes || []).forEach((c) =>
      options.push([c.id, `${c.name}${c.is_archived ? " (archived)" : ""}`]));
  } else if (scope === "student") {
    options.push(["", "All students"]);
    (summary.students || []).forEach((s) =>
      options.push([s.id, `${s.name} — ${s.class_name || "–"}${s.is_archived ? " (archived)" : ""}`]));
  } else if (scope === "assessment") {
    options.push(["", "All assessments"]);
    (summary.all_assessments || []).forEach((a) => {
      const cname = (summary.classes.find((c) => c.id === a.class_id) || {}).name || "Class";
      options.push([a.id, `${a.name} — ${cname}${a.is_published ? "" : " (draft)"}`]);
    });
  } else if (scope === "year") {
    options.push(["", "All academic years"]);
    const years = new Set((summary.classes || []).map((c) => c.academic_year).filter(Boolean));
    [...years].sort().forEach((y) => options.push([y, y]));
  } else {
    options.push(["", "Overall summary"]);
  }
  select.innerHTML = options
    .map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`)
    .join("");
  select.disabled = scope === "summary";
}

function selectedScope() { return el("report-scope")?.value || "summary"; }
function selectedItem() { return el("report-item")?.value || ""; }
function selectedYear() { return el("report-period")?.value || ""; }

const YEAR_RE = /(?:19|20)\d{2}/g;

function yearNumbers(value) {
  return new Set(String(value || "").match(YEAR_RE) || []);
}

/** Match single years and ranges (2025-2026, 2025/2026) against dates/years. */
function inYear(dateOrYear, year) {
  if (!year) return true;
  const wanted = yearNumbers(year);
  const found = yearNumbers(dateOrYear);
  if (!wanted.size) return String(dateOrYear || "").trim() === String(year).trim();
  if (!found.size) return false;
  return [...found].some((value) => wanted.has(value));
}

function renderPreview() {
  const container = el("reports-content");
  if (!container || !summary) return;
  const scope = selectedScope();
  const item = selectedItem();
  const year = selectedYear();
  const note = el("report-note");
  if (note) {
    note.textContent = year
      ? `Preview filtered to ${year}. Excel/PDF exports use the same report type and item. Drafts are listed but never counted in results.`
      : "Exports include only published results. Absences and missing results are never treated as zero.";
  }

  const classes = (summary.classes || []).filter((c) => inYear(c.academic_year, year));
  const assessments = (summary.assessments || []).filter((a) => inYear(a.date, year));
  const students = (summary.students || []).filter((s) =>
    classes.some((c) => c.id === s.class_id));

  if (scope === "class") {
    const klass = item ? classes.find((c) => c.id === item) : null;
    if (item && !klass) { container.innerHTML = emptyState("No class found for this period."); return; }
    container.innerHTML = classSummary(klass || null, classes, assessments);
    return;
  }
  if (scope === "student") {
    const student = item ? students.find((s) => s.id === item) : null;
    if (item && !student) { container.innerHTML = emptyState("No student found for this period."); return; }
    container.innerHTML = studentSummary(student || null, students);
    return;
  }
  if (scope === "assessment") {
    const assessment = item ? assessments.find((a) => a.id === item) : null;
    if (item && !assessment) { container.innerHTML = emptyState("No published assessment found for this period."); return; }
    container.innerHTML = assessmentSummary(assessment || null, assessments);
    return;
  }
  if (scope === "year") {
    container.innerHTML = yearSummary(classes, assessments, item || year);
    return;
  }
  container.innerHTML = overallSummary(classes, students, assessments);
}

function metricCards(items) {
  return `<div class="detail-grid" style="margin-bottom:16px;">${items.map(([label, value]) => `
    <div class="detail-item"><span class="label">${escapeHtml(label)}</span><span class="value">${value}</span></div>
  `).join("")}</div>`;
}

function table(headers, rows, empty = "No data available") {
  if (!rows.length) return `<p class="form-hint">${escapeHtml(empty)}</p>`;
  return `<div class="table-wrap"><table class="data-table">
    <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

function overallSummary(classes, students, assessments) {
  const published = assessments.length;
  const present = assessments.reduce((n, a) => n + (a.present || 0), 0);
  const body = [
    ["Report scope", "Overall summary"],
    ["School", escapeHtml(summary.profile?.school_name || "–")],
    ["Teacher", escapeHtml(summary.profile?.teacher_name || "–")],
    ["Academic year", escapeHtml(summary.profile?.academic_year || "–")],
    ["Classes", formatNumber(classes.length)],
    ["Students", formatNumber(students.length)],
    ["Published assessments", formatNumber(published)],
    ["Present results", formatNumber(present)],
    ["Assessment pass rate", formatPercent(summary.overall_pass_rate)],
    ["Overall class pass rate", formatPercent(summary.overall_class_pass_rate)],
  ];
  return `<div class="card" style="margin-bottom:16px;">
      <div class="panel-head"><h3>Overall academic summary</h3><span class="panel-sub">Live published data</span></div>
      ${metricCards(body)}
    </div>
    <div class="card" style="margin-bottom:16px;">
      <div class="panel-head"><h3>Class performance history</h3></div>
      ${table(["Class", "Year", "Students", "Average", "Overall pass rate", "Assessments", "Status"], classes.map((c) => [
        escapeHtml(c.name), escapeHtml(c.academic_year || "–"), formatNumber(c.student_count),
        formatPercent(c.class_average), formatPercent(c.overall_pass_rate),
        formatNumber(c.assessment_count), statusBadge(c.performance_status),
      ]), "No classes in this period")}
    </div>
    <div class="card">
      <div class="panel-head"><h3>Assessment history</h3></div>
      ${table(["Assessment", "Class", "Date", "Present", "Average", "Pass rate", "Pass mark"], assessments.map((a) => [
        escapeHtml(a.name), escapeHtml(a.class_name || "–"), formatDate(a.date),
        formatNumber(a.present), formatPercent(a.average), formatPercent(a.pass_rate),
        `${formatNumber(a.passing_mark)}%`,
      ]), "No published assessments in this period")}
    </div>`;
}

function classSummary(klass, classes, assessments) {
  const list = klass ? [klass] : classes;
  const classIds = new Set(list.map((c) => c.id));
  const rows = assessments.filter((a) => classIds.has(a.class_id));
  return `<div class="card" style="margin-bottom:16px;">
      <div class="panel-head"><h3>${klass ? escapeHtml(klass.name) : "All classes"}</h3><span class="panel-sub">${klass ? statusBadge(klass.is_archived ? "Archived" : "Active") + " " + statusBadge(klass.performance_status) : "Class summary"}</span></div>
      ${metricCards(list.map((c) => [
        [c.name, formatPercent(c.class_average)],
        ["Overall class pass rate", formatPercent(c.overall_pass_rate)],
        ["Students", formatNumber(c.student_count)],
        ["Default pass mark", `${formatNumber(c.passing_mark)}%`],
        ["Latest assessment", c.latest_assessment ? escapeHtml(c.latest_assessment.name) : "N/A"],
        ["Published assessments", formatNumber(c.assessment_count)],
      ]).flat())}
    </div>
    <div class="card">
      <div class="panel-head"><h3>Assessment results</h3></div>
      ${table(["Assessment", "Date", "Present", "Absent", "Average", "Pass rate", "Pass mark"], rows.map((a) => [
        escapeHtml(a.name), formatDate(a.date), formatNumber(a.present), formatNumber(a.absent),
        formatPercent(a.average), formatPercent(a.pass_rate), `${formatNumber(a.passing_mark)}%`,
      ]), "No published assessments for this class")}
    </div>`;
}

function studentSummary(student, students) {
  const list = student ? [student] : students;
  return `<div class="card">
    <div class="panel-head"><h3>${student ? escapeHtml(student.name) : "Student reports"}</h3><span class="panel-sub">Weighted academic history</span></div>
    ${table(["Student", "Class", "Average", "Overall rank", "Latest score", "Trend", "Status"], list.map((s) => {
      const status = s.risk_kind === "missing" ? "Missing result" : s.risk_kind ? "At risk" : s.average != null ? "On track" : "No data";
      return [
        escapeHtml(s.name), escapeHtml(s.class_name || "–"), formatPercent(s.average),
        s.rank ? `#${formatNumber(s.rank)}` : "N/A",
        s.latest ? formatPercent(s.latest.percentage) : "N/A",
        escapeHtml(s.trend), statusBadge(status),
      ];
    }), "No students in this period")}
    ${student && student.reasons?.length ? `<div class="callout" style="margin-top:16px;"><strong>Attention:</strong> ${escapeHtml(student.reasons.join("; "))}<br><strong>Suggested action:</strong> ${escapeHtml(student.suggested_action)}</div>` : ""}
  </div>`;
}

function assessmentSummary(assessment, assessments) {
  const list = assessment ? [assessment] : assessments;
  return `<div class="card">
    <div class="panel-head"><h3>${assessment ? escapeHtml(assessment.name) : "Assessment results"}</h3><span class="panel-sub">Published results and ranks</span></div>
    ${list.map((a) => `
      <div class="panel-sub" style="margin:10px 0;"><strong>${escapeHtml(a.name || "Assessment")}</strong> • ${escapeHtml(a.class_name || "–")} • ${formatDate(a.date)} • Max ${formatNumber(a.max_mark)} • Pass mark ${formatNumber(a.passing_mark)}% • ${formatNumber(a.present)} present • ${formatNumber(a.absent)} absent</div>
      ${table(["Rank", "Student", "Score", "Percentage", "Band"], a.results.map((r) => [
        r.rank ? `#${formatNumber(r.rank)}` : "N/A", escapeHtml(r.student_name),
        formatNumber(r.score), formatPercent(r.percentage), escapeHtml(r.band.label),
      ]), "No published results for this assessment")}
    `).join("<hr style='border:0;border-top:1px solid var(--border);margin:18px 0;'>")}
  </div>`;
}

function yearSummary(classes, assessments, year) {
  const byYear = new Map();
  classes.forEach((c) => {
    const key = c.academic_year || (year && year !== "All academic years" ? year : "Unspecified");
    if (!byYear.has(key)) byYear.set(key, { classes: 0, students: 0, assessments: 0 });
    const row = byYear.get(key);
    row.classes += 1;
    row.students += c.student_count || 0;
    row.assessments += c.assessment_count || 0;
  });
  return `<div class="card">
    <div class="panel-head"><h3>Academic year summary</h3><span class="panel-sub">Classes, enrolment and published assessments</span></div>
    ${table(["Academic year", "Classes", "Students", "Published assessments"], [...byYear.entries()].map(([y, r]) => [
      escapeHtml(y), formatNumber(r.classes), formatNumber(r.students), formatNumber(r.assessments),
    ]), "No classes in this period")}
    <div class="panel-head" style="margin-top:18px;"><h3>Assessment performance history</h3></div>
    ${table(["Assessment", "Class", "Date", "Average", "Pass rate"], assessments.map((a) => [
      escapeHtml(a.name), escapeHtml(a.class_name || "–"), formatDate(a.date),
      formatPercent(a.average), formatPercent(a.pass_rate),
    ]), "No published assessments in this period")}
  </div>`;
}

async function exportReport(format) {
  const requestId = ++activeRequest;
  const buttons = document.querySelectorAll("[data-report-export]");
  buttons.forEach((b) => { b.disabled = true; });
  try {
    const qs = new URLSearchParams({
      format,
      scope: selectedScope(),
      item_id: selectedItem(),
      year: selectedYear(),
    });
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`/api/reports/export?${qs}`, { headers });
    if (!res.ok) {
      let message = `Export failed (${res.status})`;
      try {
        const data = await res.json();
        if (data?.detail) message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      } catch (_) { /* non-JSON error */ }
      throw new Error(message);
    }
    const blob = await res.blob();
    const disposition = res.headers.get("content-disposition") || "";
    const filename = disposition.match(/filename="?([^";]+)"?/)?.[1] ||
      `ict-report-${selectedScope()}.${format}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (requestId === activeRequest) {
      showAlert(ALERT_ID, { type: "success", message: `${format.toUpperCase()} report downloaded` });
    }
  } catch (err) {
    showAlert(ALERT_ID, { type: "danger", message: err.message || "Export failed" });
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

function emptyState(message) {
  return `<div class="empty-state"><span class="empty-icon">${icon("file", "empty-svg")}</span><h3>Nothing to show</h3><p>${escapeHtml(message)}</p></div>`;
}
