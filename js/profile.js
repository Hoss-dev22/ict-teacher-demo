/* ==========================================================================
   Full student academic profile: history, rankings, trends and support notes
   ========================================================================== */
import { api } from "./api.js";
import {
  escapeHtml, formatDate, formatPercent, formatNumber,
  statusBadge, showAlert, clearAlerts, getScoreThresholds, errorState,
} from "./utils.js";
import { createLineChart, CHART_COLORS } from "./charts.js";
import { icon, emptyState } from "./icons.js";
import { skeletonProfile } from "./loading.js";

const ALERT_ID = "student-profile-alert";
let profile = null;
let chart = null;
let listenersReady = false;

const el = (id) => document.getElementById(id);

export async function renderStudentProfile(studentId, force = false) {
  clearAlerts(ALERT_ID);
  const target = el("student-profile-content");
  if (!target) return;
  target.innerHTML = skeletonProfile();
  try {
    const data = await api.get(`/analytics/students/${studentId}`);
    profile = data.student;
    if (!force) wireActions();
    render(data);
  } catch (err) {
    target.innerHTML = errorState(err.message || "Failed to load profile");
  }
}

function render(data) {
  const s = data.student;
  const target = el("student-profile-content");
  const initials = (s.name || "?").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const status = s.reasons?.length
    ? (s.risk_kind === "missing" ? "Missing result" : "At risk")
    : s.average != null ? "On track" : "No data";
  const excellentMin = getScoreThresholds().excellent_min;
  target.innerHTML = `
    <div id="${ALERT_ID}"></div>
    <div class="card" style="margin-bottom:16px;">
      <div class="profile-head">
        <div class="avatar-lg">${escapeHtml(initials)}</div>
        <div style="flex:1;min-width:180px;">
          <h2>${escapeHtml(s.name)}</h2>
          <div class="panel-sub">${escapeHtml(s.class_name || "–")} • Student ID: ${escapeHtml(s.student_id || "N/A")} • ${statusBadge(status)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline" data-nav="#students">Back to students</button>
        </div>
      </div>
    </div>

    <div class="detail-grid" style="margin-bottom:16px;">
      <div class="detail-item"><span class="label">Overall weighted average</span><span class="value">${formatPercent(s.average)}</span></div>
      <div class="detail-item"><span class="label">Overall rank</span><span class="value">${s.rank ? `#${formatNumber(s.rank)}` : "N/A"}</span></div>
      <div class="detail-item"><span class="label">Class rank</span><span class="value">${s.class_rank ? `#${formatNumber(s.class_rank)}` : "N/A"}</span></div>
      <div class="detail-item"><span class="label">Latest score</span><span class="value">${s.latest ? `${formatPercent(s.latest.percentage)} <span class="score-chip ${escapeHtml(s.latest.band.class)}">${escapeHtml(s.latest.band.label)}</span>` : "N/A"}</span></div>
      <div class="detail-item"><span class="label">Published results</span><span class="value">${formatNumber(s.count)}</span></div>
      <div class="detail-item"><span class="label">Trend</span><span class="value" style="font-size:14px;">${escapeHtml(s.trend)}</span></div>
    </div>

    <div class="split">
      <div>
        <div class="card" style="margin-bottom:16px;">
          <div class="panel-head"><div><h3>Assessment history</h3><span class="panel-sub">Every published result, newest first</span></div></div>
          ${s.history.length ? `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Assessment</th><th>Date</th><th>Score</th><th>Percentage</th><th>Pass mark</th><th>Band</th><th>Result</th></tr></thead>
              <tbody>${s.history.slice().reverse().map((h) => `
                <tr>
                  <td>${escapeHtml(h.assessment)}</td><td>${formatDate(h.date)}</td>
                  <td>${formatNumber(h.score)}</td>
                  <td><span class="score-chip ${escapeHtml(h.band.class)}">${formatPercent(h.percentage)}</span></td>
                  <td>${formatNumber(h.passing_mark)}%</td>
                  <td>${escapeHtml(h.band.label)}</td>
                  <td>${h.passed ? statusBadge("Published") : statusBadge("At risk")}</td>
                </tr>
              `).join("")}</tbody>
            </table></div>` : emptyState("chart", "No score history yet", "Results appear here once assessments are published.")}
        </div>

        <div class="card" style="margin-bottom:16px;">
          <div class="panel-head"><div><h3>Assessment status</h3><span class="panel-sub">Present, Absent and Missing Result for every assessment on the historical roster</span></div></div>
          ${(s.assessment_history || []).length ? `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Assessment</th><th>Date</th><th>Status</th><th>Score</th><th>Percentage</th></tr></thead>
              <tbody>${(s.assessment_history || []).map((item) => {
                const label = item.status === "missing" ? "Missing result" : item.status === "absent" ? "Absent" : "Present";
                return `<tr>
                  <td>${escapeHtml(item.assessment)}</td>
                  <td>${formatDate(item.date)}</td>
                  <td>${statusBadge(label)}</td>
                  <td>${item.score != null ? formatNumber(item.score) : "–"}</td>
                  <td>${item.percentage != null ? formatPercent(item.percentage) : "–"}</td>
                </tr>`;
              }).join("")}</tbody>
            </table></div>` : emptyState("clipboard", "No assessment roster yet", "Published assessments for this student appear here.")}
        </div>

        <div class="card">
          <div class="panel-head"><div><h3>Score trend</h3><span class="panel-sub">Percentage over time</span></div></div>
          <div class="chart-box"><canvas id="student-trend-chart"></canvas></div>
        </div>
      </div>

      <div>
        <div class="card" style="margin-bottom:16px;">
          <div class="panel-head"><h3>Strengths &amp; weaknesses</h3></div>
          <p class="form-label label-success">Strengths (${formatNumber(excellentMin)}+%)</p>
          ${listItems(s.strengths, "No strength recorded yet.")}
          <p class="form-label label-danger spaced-label">Weaknesses (failed)</p>
          ${listItems(s.weaknesses, "No failed assessments recorded.")}
          ${s.missing.length ? `<p class="form-label label-warning spaced-label">Missing published results</p>${listItems(s.missing.map((m) => m.name), "")}` : ""}
          ${s.reasons.length ? `<div class="callout" style="margin-top:12px;"><strong>Why attention is needed:</strong><br>${escapeHtml(s.reasons.join("; "))}<br><strong>Suggested action:</strong> ${escapeHtml(s.suggested_action)}</div>` : ""}
        </div>

        <div class="card">
          <div class="panel-head"><h3>Teacher notes &amp; support actions</h3></div>
          <form id="support-action-form" style="margin-bottom:14px;">
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Action type</label>
                <select id="support-type" class="form-control">
                  <option>Individual Support</option><option>Extra Practice</option>
                  <option>Revision Session</option><option>Follow-up Assessment</option>
                  <option>Custom Action</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Date</label>
                <input type="date" id="support-date" class="form-control" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Notes / description</label>
              <textarea id="support-notes" class="form-control" rows="3" placeholder="What was discussed or planned?"></textarea>
            </div>
            <button class="btn btn-primary" type="submit">Record action</button>
          </form>
          <div id="support-list">${renderActions(s.support_actions || [])}</div>
        </div>
      </div>
    </div>
  `;
  const dateInput = el("support-date");
  if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
  renderTrend(s.history);
}

function renderTrend(history) {
  const ctx = el("student-trend-chart");
  if (!ctx) return;
  if (chart) { chart.destroy(); chart = null; }
  const ascending = history.slice().reverse();
  if (!ascending.length) return;
  chart = createLineChart(ctx, {
    labels: ascending.map((h) => h.assessment),
    datasets: [{
      label: "Percentage",
      data: ascending.map((h) => h.percentage),
      background: CHART_COLORS.blueLine,
      border: CHART_COLORS.blueLine,
      fill: false,
      tension: 0.25,
      pointRadius: 4,
    }],
  });
}

function renderActions(actions) {
  if (!actions.length) return '<p class="form-hint">No support actions recorded yet.</p>';
  return actions.slice().sort((a, b) => String(b.action_date).localeCompare(String(a.action_date))).map((a) => `
    <div class="recent-item recent-action">
      <div class="meta">
        <div class="name">${escapeHtml(a.action_type)} ${a.completed ? statusBadge("Completed") : statusBadge("Pending")}</div>
        <div class="sub">${formatDate(a.action_date)}</div>
        ${a.description ? `<div style="font-size:12.5px;margin-top:5px;">${escapeHtml(a.description)}</div>` : ""}
      </div>
      ${a.completed ? "" : `<button class="btn btn-outline btn-sm" data-complete-action="${escapeHtml(a.id)}">Mark done</button>`}
    </div>
  `).join("");
}

function listItems(items, emptyText) {
  if (!items?.length) return `<p class="form-hint">${escapeHtml(emptyText)}</p>`;
  return `<ul class="accent-list">${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
}

function wireActions() {
  if (listenersReady) return;
  listenersReady = true;
  document.addEventListener("submit", async (e) => {
    if (e.target?.id !== "support-action-form") return;
    e.preventDefault();
    if (!profile) return;
    const payload = {
      student_id: profile.id,
      action_type: el("support-type").value,
      action_date: el("support-date").value,
      description: el("support-notes").value.trim(),
    };
    try {
      await api.post("/support-actions", payload);
      el("support-notes").value = "";
      await renderStudentProfile(profile.id, true);
      showAlert(ALERT_ID, { type: "success", message: "Support action recorded" });
    } catch (err) {
      showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to record action" });
    }
  });
  document.addEventListener("click", async (e) => {
    const button = e.target.closest?.("[data-complete-action]");
    if (!button || !profile) return;
    try {
      await api.patch(`/support-actions/${button.dataset.completeAction}`, { completed: true });
      await renderStudentProfile(profile.id, true);
      showAlert(ALERT_ID, { type: "success", message: "Action marked complete" });
    } catch (err) {
      showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to update action" });
    }
  });
}
