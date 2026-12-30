/* ==========================================================================
   Classes management UI – every class, metrics, details and passing marks
   ========================================================================== */
import { api } from "./api.js";
import { getSummary, invalidateSummary, getActiveClasses } from "./data.js";
import {
  showAlert, clearAlerts, confirmAction, openModal, closeModal, errorState, escapeHtml,
  formatNumber, formatPercent, formatDate, statusBadge,
} from "./utils.js";
import { icon, emptyState } from "./icons.js";
import { skeletonCards } from "./loading.js";

const ALERT_ID = "classes-alert";
let activeClassesCache = [];
let allClassesCache = [];
let summaryCache = null;

const el = (id) => document.getElementById(id);

/** Fill every class <select> from ACTIVE classes only, independently of the list filter. */
export async function populateClassSelects() {
  try {
    activeClassesCache = await getActiveClasses();
  } catch (_) {
    activeClassesCache = [];
  }
  const options = activeClassesCache
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join("");
  const targets = {
    "assessment-class-select": `<option value="">Select a class…</option>${options}`,
    "new-student-class": options,
    "multi-student-class": options,
    "move-target-class": options,
    "edit-student-class": options,
    "import-class": `<option value="">Select a class…</option>${options}`,
  };
  Object.entries(targets).forEach(([id, html]) => {
    const node = el(id);
    if (!node) return;
    const previous = node.value;
    node.innerHTML = html;
    // Preserve the teacher's selection when the intended class still exists.
    if (previous && [...node.options].some((o) => o.value === previous)) {
      node.value = previous;
    }
  });
  return activeClassesCache;
}

export async function renderClasses() {
  clearAlerts(ALERT_ID);
  const list = el("classes-list");
  if (list) list.innerHTML = skeletonCards(6, "class-skeleton");
  try {
    [summaryCache] = await Promise.all([getSummary(), populateClassSelects()]);
    const [active, archived] = await Promise.all([
      api.get("/classes", { archived: "false" }),
      api.get("/classes", { archived: "true" }),
    ]);
    allClassesCache = [...(active || []), ...(archived || [])]
      .sort((a, b) => a.name.localeCompare(b.name));
    renderClassesList();
  } catch (err) {
    if (list) list.innerHTML = errorState(err.message || "Failed to load classes");
    showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to load classes" });
  }
}

function metricsFor(classId) {
  return (summaryCache?.classes || []).find((c) => c.id === classId) || null;
}

function renderClassesList() {
  const container = el("classes-list");
  if (!container) return;
  const search = (el("classes-search")?.value || "").toLowerCase().trim();
  const showArchived = Boolean(el("show-archived")?.checked);
  const filtered = allClassesCache.filter(
    (c) => Boolean(c.is_archived) === showArchived && c.name.toLowerCase().includes(search)
  );
  const count = el("classes-count");
  if (count) count.textContent = `${filtered.length} class${filtered.length === 1 ? "" : "es"}`;
  if (!filtered.length) {
    container.innerHTML = emptyState(
      "school", showArchived ? "No archived classes" : "No classes found",
      showArchived ? "Archived classes and their records stay available here." : "Add a class to get started."
    );
    return;
  }
  container.innerHTML = "";
  filtered.forEach((c) => {
    const m = metricsFor(c.id);
    const card = document.createElement("div");
    card.className = "class-card";
    card.innerHTML = `
      <div class="panel-head compact-head">
        <div>
          <h3>${escapeHtml(c.name)}</h3>
          <div class="class-meta">${escapeHtml(c.academic_year || "–")} • ${statusBadge(c.is_archived ? "Archived" : "Active")}</div>
        </div>
        ${statusBadge(m?.performance_status || "No data")}
      </div>
      <div class="detail-grid two-col">
        <div class="detail-item"><span class="label">Students</span><span class="value">${formatNumber(c.student_count)}</span></div>
        <div class="detail-item"><span class="label">Default pass mark</span><span class="value">${formatNumber(c.passing_mark)}%</span></div>
        <div class="detail-item"><span class="label">Class average</span><span class="value">${formatPercent(m?.class_average)}</span></div>
        <div class="detail-item"><span class="label">Overall class pass rate</span><span class="value">${formatPercent(m?.overall_pass_rate)}</span></div>
      </div>
      <div class="class-latest">
        Latest assessment: ${m?.latest_assessment ? `${escapeHtml(m.latest_assessment.name)} (${formatDate(m.latest_assessment.date)})` : "None yet"}
      </div>
      <div class="table-actions">
        <button class="btn btn-outline btn-sm" data-action="view-class" data-id="${escapeHtml(c.id)}">${icon("eye")} Open details</button>
        <button class="btn btn-outline btn-sm" data-action="view-students" data-id="${escapeHtml(c.id)}">Students</button>
        ${c.is_archived
          ? `<button class="btn btn-success btn-sm" data-action="restore-class" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}">Restore</button>`
          : `<button class="btn btn-outline btn-sm" data-action="edit-class" data-id="${escapeHtml(c.id)}">Edit / pass mark</button>
             <button class="btn btn-danger btn-sm" data-action="archive-class" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}">Archive</button>`}
      </div>
    `;
    container.appendChild(card);
  });
}

export function viewClass(classId) {
  const target = el("class-detail");
  if (!target) return;
  const c = allClassesCache.find((x) => x.id === classId);
  const m = metricsFor(classId);
  if (!c || !m) {
    target.innerHTML = "";
    return;
  }
  const rankings = m.ranking || [];
  target.innerHTML = `
    <div class="card">
      <div class="panel-head">
        <div>
          <h3>${escapeHtml(c.name)} — class details</h3>
          <span class="panel-sub">${escapeHtml(c.academic_year || "–")} • ${statusBadge(c.is_archived ? "Archived" : "Active")} ${statusBadge(m.performance_status)}</span>
        </div>
        <div class="table-actions">
          <button class="btn btn-outline btn-sm" data-action="view-history" data-id="${escapeHtml(c.id)}">History</button>
          <button class="btn btn-ghost btn-sm" data-action="close-class-detail">Close</button>
        </div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><span class="label">Default passing mark</span><span class="value">${formatNumber(m.passing_mark)}%</span></div>
        <div class="detail-item"><span class="label">Student count</span><span class="value">${formatNumber(m.student_count)}</span></div>
        <div class="detail-item"><span class="label">Class average</span><span class="value">${formatPercent(m.class_average)}</span></div>
        <div class="detail-item"><span class="label">Overall class pass rate</span><span class="value">${formatPercent(m.overall_pass_rate)}</span></div>
        <div class="detail-item"><span class="label">Latest published assessment</span><span class="value value-sm">${m.latest_assessment ? `${escapeHtml(m.latest_assessment.name)}<br><span class="panel-sub">${formatDate(m.latest_assessment.date)}</span>` : "N/A"}</span></div>
        <div class="detail-item"><span class="label">Performance status</span><span class="value value-md">${escapeHtml(m.performance_status)}</span></div>
      </div>
      <div class="panel-head spaced-head"><h3>Student ranking</h3><span class="panel-sub">Weighted average by class</span></div>
      ${rankings.length ? `
        <div class="table-wrap"><table class="data-table ranking-table">
          <thead><tr><th>Rank</th><th>Student</th><th>Average</th><th>Open</th></tr></thead>
          <tbody>${rankings.map((r) => `
            <tr><td>#${formatNumber(r.rank)}</td><td>${escapeHtml(r.name)}</td>
            <td>${formatPercent(r.average)}</td>
            <td><button class="action-link" data-action="open-profile" data-id="${escapeHtml(r.student_id)}">Profile</button></td></tr>
          `).join("")}</tbody>
        </table></div>` : emptyState("chart", "No ranking yet", "Rankings appear after published assessment results.")}
    </div>
  `;
  target.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

export function initClasses() {
  el("classes-search")?.addEventListener("input", renderClassesList);
  el("show-archived")?.addEventListener("change", renderClassesList);

  el("add-class-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el("new-class-name-input").value.trim();
    const passingMark = Number(el("new-class-passing-input")?.value ?? 50);
    if (!name) return showAlert(ALERT_ID, { type: "danger", message: "Enter a class name" });
    if (!Number.isFinite(passingMark) || passingMark < 0 || passingMark > 100) {
      return showAlert(ALERT_ID, { type: "danger", message: "Passing mark must be between 0 and 100" });
    }
    try {
      await api.post("/classes", { name, passing_mark: passingMark });
      el("new-class-name-input").value = "";
      el("new-class-passing-input").value = "50";
      closeModal("add-class-modal");
      invalidateSummary();
      await renderClasses();
      showAlert(ALERT_ID, { type: "success", message: `Class "${name}" created` });
    } catch (err) {
      showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to create class" });
    }
  });

  el("edit-class-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = el("edit-class-id").value;
    const name = el("edit-class-name").value.trim();
    const passingMark = Number(el("edit-class-passing").value);
    if (!name || !Number.isFinite(passingMark) || passingMark < 0 || passingMark > 100) {
      return showAlert(ALERT_ID, { type: "danger", message: "Enter a name and a passing mark from 0 to 100" });
    }
    try {
      await api.put(`/classes/${id}`, { name, passing_mark: passingMark });
      closeModal("edit-class-modal");
      invalidateSummary();
      await renderClasses();
      showAlert(ALERT_ID, { type: "success", message: "Class updated. Historical assessments keep their own passing marks." });
    } catch (err) {
      showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to update class" });
    }
  });
}

window.appClasses = {
  openEdit(classId) {
    const c = allClassesCache.find((x) => x.id === classId);
    if (!c) return;
    el("edit-class-id").value = c.id;
    el("edit-class-name").value = c.name;
    el("edit-class-passing").value = String(c.passing_mark ?? 50);
    openModal("edit-class-modal");
  },
  viewClass,
  closeDetail() {
    const target = el("class-detail");
    if (target) target.innerHTML = "";
  },
  async archiveClass(classId, name) {
    if (!(await confirmAction(`Archive "${name}"? All students, assessments and results are preserved in Reports.`))) return;
    try {
      await api.delete(`/classes/${classId}`);
      invalidateSummary();
      await renderClasses();
      showAlert(ALERT_ID, { type: "success", message: "Class archived" });
    } catch (err) {
      showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to archive class" });
    }
  },
  async restoreClass(classId, name) {
    if (!(await confirmAction(`Restore "${name}" to the active list?`))) return;
    try {
      await api.post(`/classes/${classId}/restore`, {});
      invalidateSummary();
      await renderClasses();
      showAlert(ALERT_ID, { type: "success", message: "Class restored" });
    } catch (err) {
      showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to restore class" });
    }
  },
  viewStudents(classId) {
    window.location.hash = `#students?class=${encodeURIComponent(classId)}`;
  },
};
