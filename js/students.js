/* ==========================================================================
   Students management UI – searchable table with live academic metrics
   ========================================================================== */
import { api } from "./api.js";
import { getSummary, invalidateSummary, getActiveClasses } from "./data.js";
import {
  showAlert, clearAlerts, confirmAction, openModal, closeModal, errorState, escapeHtml,
  formatNumber, formatPercent, scoreClass, statusBadge,
} from "./utils.js";
import { icon, emptyState } from "./icons.js";
import { populateClassSelects } from "./classes.js";
import { skeletonCards, skeletonTable } from "./loading.js";

const ALERT_ID = "students-alert";
let students = [];
let summaryCache = null;
let moveStudentId = null;

const el = (id) => document.getElementById(id);

export async function renderStudents(params = new URLSearchParams()) {
  clearAlerts(ALERT_ID);
  const list = el("students-list");
  if (list) list.innerHTML = skeletonTable(6, 6);
  const summaryBox = el("students-summary");
  if (summaryBox) summaryBox.innerHTML = skeletonCards(4);

  try {
    await populateClassSelects();
    [summaryCache] = await Promise.all([getSummary(), getActiveClasses()]);
    const filter = el("class-filter");
    if (filter) {
      const active = await getActiveClasses();
      filter.innerHTML = `<option value="">All classes</option>` +
        active.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join("");
      const requested = params.get("class");
      if (requested) filter.value = requested;
    }
    await loadStudents();
    renderStudentsList();
  } catch (err) {
    if (list) list.innerHTML = errorState(err.message || "Failed to load students");
    showAlert(ALERT_ID, { type: "danger", message: err.message || "Failed to load students" });
  }
}

async function loadStudents() {
  const query = {};
  const classId = el("class-filter")?.value;
  const search = el("students-search")?.value.trim();
  if (classId) query.class_id = classId;
  if (search) query.search = search;
  if (el("show-archived-students")?.checked) query.archived = "true";
  students = (await api.get("/students", query)) || [];
}

function metricsFor(student) {
  return (summaryCache?.students || []).find((s) => s.id === student.id) || null;
}

function renderStudentsList() {
  const container = el("students-list");
  if (!container) return;
  const archived = Boolean(el("show-archived-students")?.checked);
  const filtered = students.filter((s) => Boolean(s.is_archived) === archived);

  const activeMetrics = (summaryCache?.students || []).filter((s) => s.is_active && !s.is_archived);
  const summary = el("students-summary");
  if (summary) {
    summary.innerHTML = `
      <div class="detail-item"><span class="label">Visible students</span><span class="value">${filtered.length}</span></div>
      <div class="detail-item"><span class="label">With published results</span><span class="value">${activeMetrics.filter((s) => s.average != null).length}</span></div>
      <div class="detail-item"><span class="label">Needing attention</span><span class="value">${(summaryCache?.attention || []).length}</span></div>
      <div class="detail-item"><span class="label">Overall pass rate</span><span class="value">${formatPercent(summaryCache?.overall_pass_rate)}</span></div>
    `;
  }

  if (!filtered.length) {
    container.innerHTML = emptyState(
      "users", archived ? "No archived students" : "No students found",
      archived ? "Archived students and their results remain available." : "Add students or change your filters."
    );
    return;
  }

  container.innerHTML = `
    <table class="data-table wide">
      <thead><tr>
        <th>Student</th><th>Class</th><th>Latest Score</th><th>Overall Average</th>
        <th>Overall Rank</th><th>Performance Status</th><th>Actions</th>
      </tr></thead>
      <tbody>${filtered.map((s) => {
        const m = metricsFor(s) || {};
        const latest = m.latest;
        const status = s.is_archived ? "Archived" : (m.reasons?.length ? m.risk_kind === "missing" ? "Missing result" : "At risk" : m.average != null ? "On track" : "No data");
        return `
          <tr>
            <td>
              <strong>${escapeHtml(s.name)}</strong>
              ${s.student_id ? `<div class="panel-sub">ID: ${escapeHtml(s.student_id)}</div>` : ""}
            </td>
            <td>${escapeHtml(s.class_name || "–")}</td>
            <td>
              ${latest ? `<span class="score-chip ${escapeHtml(latest.band?.class || scoreClass(latest.percentage))}" title="${escapeHtml(latest.band?.label || "")}">${formatPercent(latest.percentage)} · ${escapeHtml(latest.band?.label || "")}</span>
                <div class="panel-sub">${escapeHtml(latest.assessment)}</div>` : `<span class="panel-sub">N/A</span>`}
            </td>
            <td>${formatPercent(m.average)}</td>
            <td>${m.rank ? `#${formatNumber(m.rank)}` : "N/A"}</td>
            <td>${statusBadge(status)}</td>
            <td>
              <div class="table-actions">
                <button class="btn btn-outline btn-sm" data-action="open-profile" data-id="${escapeHtml(s.id)}">Profile</button>
                <button class="btn btn-outline btn-sm" data-action="edit-student" data-id="${escapeHtml(s.id)}">Edit</button>
                <button class="btn btn-outline btn-sm" data-action="move-student" data-id="${escapeHtml(s.id)}">Move</button>
                ${s.is_archived
                  ? `<button class="btn btn-success btn-sm" data-action="restore-student" data-id="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}">Restore</button>`
                  : `<button class="btn btn-danger btn-sm" data-action="archive-student" data-id="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}">Archive</button>`}
              </div>
            </td>
          </tr>
        `;
      }).join("")}</tbody>
    </table>
  `;
}

export function initStudents() {
  el("students-search")?.addEventListener("input", () =>
    loadStudents().then(renderStudentsList).catch(reportError)
  );
  el("class-filter")?.addEventListener("change", () =>
    loadStudents().then(renderStudentsList).catch(reportError)
  );
  el("show-archived-students")?.addEventListener("change", () =>
    loadStudents().then(renderStudentsList).catch(reportError)
  );

  el("add-student-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el("new-student-name").value.trim();
    const studentId = el("new-student-id").value.trim();
    const classId = el("new-student-class").value;
    if (!name || !classId) return showAlert(ALERT_ID, { type: "danger", message: "Enter a name and select a class" });
    try {
      await api.post("/students", { name, student_id: studentId || null, class_id: classId });
      el("new-student-name").value = "";
      el("new-student-id").value = "";
      closeModal("add-student-modal");
      invalidateSummary();
      await renderStudents();
      showAlert(ALERT_ID, { type: "success", message: "Student added" });
    } catch (err) { reportError(err); }
  });

  el("add-multi-student-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const classId = el("multi-student-class").value;
    const names = el("multi-student-names").value.split("\n").map((n) => n.trim()).filter(Boolean);
    if (!classId || !names.length) return showAlert(ALERT_ID, { type: "danger", message: "Select a class and enter at least one name" });
    let added = 0;
    let skipped = 0;
    for (const name of names) {
      try {
        await api.post("/students", { name, student_id: null, class_id: classId });
        added++;
      } catch (_) { skipped++; }
    }
    el("multi-student-names").value = "";
    closeModal("add-student-modal");
    invalidateSummary();
    await renderStudents();
    showAlert(ALERT_ID, {
      type: skipped ? "warning" : "success",
      message: `Added ${added} student${added === 1 ? "" : "s"}${skipped ? `; ${skipped} skipped (duplicate or invalid)` : ""}`,
    });
  });

  el("import-students-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const classId = el("import-class")?.value;
    const fileInput = el("import-file");
    if (!classId || !fileInput?.files?.length) {
      return showAlert(ALERT_ID, { type: "danger", message: "Select a class and choose an Excel file" });
    }
    const file = fileInput.files[0];
    if (!/\.xlsx$/i.test(file.name)) {
      fileInput.value = "";
      return showAlert(ALERT_ID, {
        type: "danger",
        message: "Only .xlsx workbooks are supported. Save the file as Excel (.xlsx) and try again.",
      });
    }
    const form = new FormData();
    form.append("file", file);
    try {
      const result = await api.upload(`/students/import?class_id=${encodeURIComponent(classId)}`, form);
      fileInput.value = "";
      invalidateSummary();
      await renderStudents();
      showAlert(ALERT_ID, {
        type: result.imported ? "success" : "info",
        message: `Imported ${result.imported}, skipped ${result.skipped}`,
      });
      const details = el("import-errors");
      details.textContent = (result.errors || []).join("\n");
      details.style.display = result.errors?.length ? "block" : "none";
    } catch (err) { reportError(err); }
  });

  el("edit-student-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = el("edit-student-id").value;
    const name = el("edit-student-name").value.trim();
    const studentId = el("edit-student-code").value.trim();
    const classId = el("edit-student-class").value;
    if (!name || !classId) return showAlert(ALERT_ID, { type: "danger", message: "Enter a name and select a class" });
    try {
      // PUT handles the class change and its enrollment boundary in one
      // request; a second POST /students/move would create duplicate history.
      await api.put(`/students/${id}`, { name, student_id: studentId || null, class_id: classId });
      closeModal("edit-student-modal");
      invalidateSummary();
      await renderStudents();
      showAlert(ALERT_ID, { type: "success", message: "Student updated; historical results preserved" });
    } catch (err) { reportError(err); }
  });

  el("confirm-move-btn")?.addEventListener("click", async () => {
    if (!moveStudentId) return;
    const target = el("move-target-class")?.value;
    if (!target) return showAlert(ALERT_ID, { type: "danger", message: "Select a target class" });
    if (!(await confirmAction("Move this student? Past results stay with the class where they were earned."))) return;
    try {
      await api.post("/students/move", { student_id: moveStudentId, target_class_id: target });
      closeModal("move-student-modal");
      moveStudentId = null;
      invalidateSummary();
      await renderStudents();
      showAlert(ALERT_ID, { type: "success", message: "Student moved; academic history preserved" });
    } catch (err) { reportError(err); }
  });
}

function reportError(err) {
  showAlert(ALERT_ID, { type: "danger", message: err.message || "Request failed" });
}

window.appStudents = {
  openEdit(studentId) {
    const s = students.find((x) => x.id === studentId);
    if (!s) return;
    el("edit-student-id").value = s.id;
    el("edit-student-name").value = s.name;
    el("edit-student-code").value = s.student_id || "";
    const select = el("edit-student-class");
    if (select) select.value = s.class_id;
    openModal("edit-student-modal");
  },
  moveStudent(studentId) {
    moveStudentId = studentId;
    const select = el("move-target-class");
    if (select) select.value = "";
    openModal("move-student-modal");
  },
  async archiveStudent(studentId, name) {
    if (!(await confirmAction(`Archive "${name}"? All results are preserved.`))) return;
    try {
      await api.delete(`/students/${studentId}`);
      invalidateSummary();
      await renderStudents();
      showAlert(ALERT_ID, { type: "success", message: "Student archived" });
    } catch (err) { reportError(err); }
  },
  async restoreStudent(studentId, name) {
    if (!(await confirmAction(`Restore "${name}"?`))) return;
    try {
      await api.post(`/students/${studentId}/restore`, {});
      invalidateSummary();
      await renderStudents();
      showAlert(ALERT_ID, { type: "success", message: "Student restored" });
    } catch (err) { reportError(err); }
  },
};
