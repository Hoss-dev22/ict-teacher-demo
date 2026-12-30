/* ==========================================================================
   Assessment creation, fast whole-class grade entry and safe corrections
   ========================================================================== */
import { api } from "./api.js";
import { invalidateSummary } from "./data.js";
import {
  showAlert, clearAlerts, confirmAction, openModal, closeModal, errorState,
  formatPercent, percentageFor, escapeHtml,
} from "./utils.js";
import { populateClassSelects } from "./classes.js";
import { skeletonCards, skeletonLines, skeletonTable } from "./loading.js";

const ALERT_ID = "assessment-alert";
let currentClassId = null;
let currentStudents = [];
let currentAssessmentId = null;
let listenersReady = false;
let allClasses = [];
let editingPublished = false;

const el = (id) => document.getElementById(id);

/* Passing marks are percentages; score validation always uses the live max mark. */
const entryMax = () => Number(el("assessment-max-mark")?.value || 100);
const editMax = () => Number(el("edit-assessment-max-mark")?.value || 100);

/** Wire static controls exactly once. */
export function initAssessment() {
  if (listenersReady) return;
  listenersReady = true;

  el("assessment-class-select")?.addEventListener("change", (e) => {
    currentClassId = e.target.value || null;
    currentAssessmentId = null;
    if (currentClassId) {
      const selected = allClasses.find((c) => c.id === currentClassId);
      if (selected && el("assessment-passing-mark")) {
        el("assessment-passing-mark").value = String(selected.passing_mark ?? 50);
      }
      loadClassStudents();
    } else {
      el("students-table-body").innerHTML = "";
      el("assessment-form-section").style.display = "none";
      el("existing-assessments-section").style.display = "block";
    }
  });

  /* Passing marks are percentages (0–100); they are independent of max_mark. */
  el("assessment-max-mark")?.addEventListener("change", refreshEntryPercentages);

  el("assessment-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    saveAssessment(false);
  });
  el("save-draft-btn")?.addEventListener("click", () => saveAssessment(false));
  el("submit-final-btn")?.addEventListener("click", (event) => showSubmitConfirmation(event.currentTarget));
  el("submit-confirm-yes")?.addEventListener("click", () => saveAssessment(true));
  el("submit-confirm-cancel")?.addEventListener("click", closeSubmitModal);

  el("edit-assessment-max-mark")?.addEventListener("change", refreshEditPercentages);
}

export async function renderAssessment(params = new URLSearchParams()) {
  clearAlerts(ALERT_ID);
  const existing = el("existing-assessments-list");
  if (existing) existing.innerHTML = skeletonCards(3);
  el("assessment-form-section").style.display = "none";
  el("existing-assessments-section").style.display = "block";
  el("edit-assessment-section").style.display = "none";

  allClasses = (await populateClassSelects()) || [];

  const requestedClass = params.get("class");
  const classSelect = el("assessment-class-select");
  if (requestedClass && [...classSelect.options].some((o) => o.value === requestedClass)) {
    currentClassId = requestedClass;
    classSelect.value = requestedClass;
    const selected = allClasses.find((c) => c.id === requestedClass);
    if (selected) el("assessment-passing-mark").value = String(selected.passing_mark ?? 50);
    await loadClassStudents();
  } else {
    currentClassId = null;
    currentStudents = [];
  }
  await loadExistingAssessments();
}

async function loadClassStudents() {
  const tbody = el("students-table-body");
  if (tbody) {
    tbody.innerHTML =
      '<tr><td colspan="4" class="table-loading">' + skeletonTable(4, 4) + '</td></tr>';
  }
  el("assessment-form-section").style.display = "none";
  try {
    currentStudents = (await api.get(`/classes/${currentClassId}/students`)) || [];
    renderAssessmentForm();
  } catch (err) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="4">${errorState(err.message || "Failed to load students")}</td></tr>`;
    showAlert(ALERT_ID, {
      type: "danger",
      message: err.message || "Failed to load students",
    });
  }
}

function renderAssessmentForm() {
  el("assessment-form-section").style.display = "block";
  el("assessment-name").value = "";
  el("assessment-type").value = "Test";
  el("assessment-date").value = new Date().toISOString().split("T")[0];
  el("assessment-max-mark").value = "100";
  const selected = allClasses.find((c) => c.id === currentClassId);
  el("assessment-passing-mark").value = String(selected?.passing_mark ?? 50);
  el("assessment-passing-mark").max = "100";
  el("assessment-weight").value = "1";
  currentAssessmentId = null;
  renderStudentsTable();
}

function renderStudentsTable() {
  const tbody = el("students-table-body");
  if (!tbody) return;
  tbody.innerHTML = "";

  const maxMark = Number(el("assessment-max-mark").value || 100);

  currentStudents.forEach((s) => {
    const tr = document.createElement("tr");
    tr.dataset.studentId = s.id;
    tr.innerHTML = `
      <td class="grade-student">${escapeHtml(s.name)}</td>
      <td>
        <input type="number" class="form-control grade-input score-input" data-student="${escapeHtml(s.id)}"
          aria-label="Score for ${escapeHtml(s.name)}"
          min="0" max="${maxMark}" step="0.01" inputmode="decimal" placeholder="0–${maxMark}" />
      </td>
      <td>
        <select class="form-control grade-input status-select" data-student="${escapeHtml(s.id)}"
          aria-label="Attendance for ${escapeHtml(s.name)}">
          <option value="present">Present</option>
          <option value="absent">Absent</option>
        </select>
      </td>
      <td><span class="percentage-display" data-student="${escapeHtml(s.id)}">–</span></td>
    `;

    const scoreInput = tr.querySelector(".score-input");
    const statusSelect = tr.querySelector(".status-select");
    scoreInput.addEventListener("input", () => updateEntryRow(tr, entryMax()));
    statusSelect.addEventListener("change", () => {
      if (statusSelect.value === "absent") {
        scoreInput.value = "";
        scoreInput.disabled = true;
      } else {
        scoreInput.disabled = false;
      }
      updateEntryRow(tr, entryMax());
    });
    // Fast keyboard entry: Enter moves to the next available score.
    scoreInput.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const inputs = [...document.querySelectorAll("#students-table-body .score-input:not(:disabled)")];
      const index = inputs.indexOf(scoreInput);
      if (index >= 0 && index < inputs.length - 1) inputs[index + 1].focus();
      else el("submit-final-btn")?.focus();
    });
    tbody.appendChild(tr);
  });
}

function markInput(input, valid, message = "") {
  input.classList.toggle("input-invalid", !valid);
  input.setAttribute("aria-invalid", String(!valid));
  input.title = message;
}

function updateEntryRow(row, maxMark, showErrors = false) {
  const scoreInput = row.querySelector(".score-input");
  const statusSelect = row.querySelector(".status-select");
  const display = row.querySelector(".percentage-display");
  if (!scoreInput || !statusSelect || !display) return null;

  if (statusSelect.value === "absent") {
    scoreInput.value = "";
    scoreInput.disabled = true;
    display.textContent = "Absent";
    display.className = "percentage-display percentage-absent";
    markInput(scoreInput, true, "Absent students are excluded from averages");
    return { student_id: row.dataset.studentId, score: null, status: "absent" };
  }

  scoreInput.disabled = false;
  const raw = scoreInput.value.trim();
  if (raw === "") {
    display.textContent = showErrors ? "Required" : "–";
    display.className = "percentage-display";
    markInput(scoreInput, !showErrors, "Enter a score or mark the student absent");
    return showErrors ? null : { student_id: row.dataset.studentId, score: null, status: "present", pending: true };
  }
  const score = Number(raw);
  if (!Number.isFinite(score) || score < 0 || score > maxMark) {
    display.textContent = `0–${maxMark}`;
    display.className = "percentage-display percentage-invalid";
    markInput(scoreInput, false, `Score must be between 0 and ${maxMark}`);
    return null;
  }
  display.textContent = formatPercent(percentageFor(score, maxMark));
  display.className = "percentage-display";
  markInput(scoreInput, true, "");
  return { student_id: row.dataset.studentId, score, status: "present" };
}

function refreshEntryPercentages() {
  const maxMark = entryMax();
  document.querySelectorAll("#students-table-body tr").forEach((row) => {
    const input = row.querySelector(".score-input");
    if (input) input.max = String(maxMark);
    updateEntryRow(row, maxMark);
  });
}

function collectEntryResults() {
  const maxMark = Number(el("assessment-max-mark").value || 100);
  let firstInvalid = null;
  const results = [];
  document.querySelectorAll("#students-table-body tr").forEach((row) => {
    const result = updateEntryRow(row, maxMark, true);
    if (!result || result.pending) {
      if (!firstInvalid) firstInvalid = row.querySelector(".score-input");
    } else {
      results.push(result);
    }
  });
  if (firstInvalid) {
    showAlert(ALERT_ID, {
      type: "danger",
      message: "Enter a valid score for every present student, or mark them absent.",
    });
    firstInvalid.focus();
    return null;
  }
  return results;
}

function closeSubmitModal() {
  closeModal("submit-confirm-modal");
}

function showSubmitConfirmation(trigger) {
  if (!currentClassId) {
    showAlert(ALERT_ID, { type: "danger", message: "Select a class first" });
    return;
  }
  const name = el("assessment-name").value.trim();
  if (!name) {
    showAlert(ALERT_ID, { type: "danger", message: "Enter an assessment name first" });
    return;
  }
  const results = collectEntryResults();
  if (!results) return;
  const present = results.filter((r) => r.status === "present").length;
  const absent = results.length - present;
  el("submit-confirm-message").textContent =
    `Publish "${name}"? Results will immediately affect dashboard statistics, rankings and reports. Scores can still be corrected safely afterwards.`;
  el("submit-confirm-summary").textContent =
    `Maximum mark: ${el("assessment-max-mark").value} • Passing mark: ${el("assessment-passing-mark").value}% • ${present} present, ${absent} absent`;
  openModal("submit-confirm-modal", trigger || el("submit-final-btn"));
}

async function saveAssessment(publish) {
  if (!currentClassId) {
    showAlert(ALERT_ID, { type: "danger", message: "Select a class first" });
    return;
  }
  const name = el("assessment-name").value.trim();
  if (!name) {
    showAlert(ALERT_ID, { type: "danger", message: "Enter an assessment name" });
    return;
  }
  const maxMark = Number(el("assessment-max-mark").value);
  const passingMark = Number(el("assessment-passing-mark").value);
  const weight = Number(el("assessment-weight").value);
  if (!Number.isFinite(maxMark) || maxMark <= 0) {
    showAlert(ALERT_ID, { type: "danger", message: "Maximum mark must be greater than 0" });
    return;
  }
  if (!Number.isFinite(passingMark) || passingMark < 0 || passingMark > 100) {
    showAlert(ALERT_ID, { type: "danger", message: "Passing mark must be between 0 and 100%" });
    return;
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    showAlert(ALERT_ID, { type: "danger", message: "Weight must be greater than 0" });
    return;
  }
  const results = collectEntryResults();
  if (!results) return;

  try {
    await api.post("/assessments", {
      class_id: currentClassId,
      name,
      assessment_type: el("assessment-type").value,
      date: el("assessment-date").value,
      max_mark: maxMark,
      passing_mark: passingMark,
      weight,
      is_published: publish,
      results,
    });
    closeSubmitModal();
    el("assessment-form").reset();
    el("assessment-date").value = new Date().toISOString().split("T")[0];
    el("students-table-body").innerHTML = "";
    el("assessment-form-section").style.display = "none";
    el("existing-assessments-section").style.display = "block";
    invalidateSummary();
    await loadExistingAssessments();
    showAlert(ALERT_ID, {
      type: "success",
      message: `Assessment ${publish ? "published" : "saved as draft"}`,
    });
  } catch (err) {
    closeSubmitModal();
    showAlert(ALERT_ID, {
      type: "danger",
      message: err.message || "Failed to save assessment",
    });
  }
}

async function loadExistingAssessments() {
  const container = el("existing-assessments-list");
  if (!container) return;
  container.innerHTML = skeletonLines(4);
  try {
    const assessments = (await api.get("/assessments", { include_drafts: "true" })) || [];
    const byClass = {};
    assessments.forEach((a) => {
      (byClass[a.class_id] ||= []).push(a);
    });

    let html = "";
    Object.entries(byClass).forEach(([classId, items]) => {
      const relation = items[0].classes;
      const className = items[0].class_name ||
        (relation && typeof relation === "object" ? relation.name : null) ||
        (allClasses.find((c) => c.id === classId) || {}).name || "Class";
      html += `<div class="assessment-group"><div class="card-title">${escapeHtml(className)}</div>`;
      items.forEach((a) => {
        const status = a.is_published
          ? '<span class="badge badge-success">Published</span>'
          : '<span class="badge badge-warning">Draft</span>';
        html += `
          <div class="recent-item">
            <div class="meta">
              <div class="name">${escapeHtml(a.name)}</div>
              <div class="sub">${escapeHtml(a.assessment_type)} • ${escapeHtml(a.date)} • Max ${escapeHtml(a.max_mark)} • Pass ${escapeHtml(a.passing_mark)}% • Weight ${escapeHtml(a.weight)}</div>
            </div>
            <div class="table-actions">
              ${status}
              <button class="btn btn-outline btn-sm" data-action="load-assessment" data-id="${escapeHtml(a.id)}">Edit / correct</button>
            </div>
          </div>`;
      });
      html += "</div>";
    });
    container.innerHTML = html || '<p class="form-hint">No assessments yet. Select a class above to create one.</p>';
  } catch (err) {
    container.innerHTML = errorState(err.message || "Failed to load assessments");
  }
}

window.appAssessment = {
  async loadForEdit(assessmentId) {
    currentAssessmentId = assessmentId;
    el("assessment-form-section").style.display = "none";
    el("existing-assessments-section").style.display = "none";
    el("edit-assessment-section").style.display = "block";
    el("edit-assessment-section").scrollIntoView({ behavior: "smooth", block: "start" });

    try {
      const data = await api.get(`/assessments/${assessmentId}`);
      const { assessment, students: studentsWithResults } = data;
      editingPublished = Boolean(assessment.is_published);

      el("edit-assessment-id").value = assessment.id;
      el("edit-assessment-name").value = assessment.name;
      el("edit-assessment-type").value = assessment.assessment_type;
      el("edit-assessment-date").value = assessment.date;
      el("edit-assessment-max-mark").value = assessment.max_mark;
      el("edit-assessment-passing-mark").value = assessment.passing_mark;
      el("edit-assessment-weight").value = assessment.weight;
      el("edit-is-published").checked = editingPublished;

      const [active, archived] = await Promise.all([
        api.get("/classes", { archived: "false" }),
        api.get("/classes", { archived: "true" }),
      ]);
      const classes = [...(active || []), ...(archived || [])]
        .sort((a, b) => a.name.localeCompare(b.name));
      const select = el("edit-class-select");
      select.innerHTML = classes
        .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === assessment.class_id ? "selected" : ""}>${escapeHtml(c.name)}${c.is_archived ? " (archived)" : ""}</option>`)
        .join("");
      // Results are tied to the original class; moving students is handled on the Students page.
      select.disabled = true;
      select.dataset.originalClassId = assessment.class_id;

      renderEditStudentsTable(studentsWithResults, assessment);
    } catch (err) {
      const tbody = el("edit-students-table-body");
      if (tbody) tbody.innerHTML = `<tr><td colspan="4">${errorState(err.message || "Failed to load assessment")}</td></tr>`;
      showAlert(ALERT_ID, {
        type: "danger",
        message: err.message || "Failed to load assessment",
      });
    }
  },

  backToList() {
    el("edit-assessment-section").style.display = "none";
    el("existing-assessments-section").style.display = "block";
    currentAssessmentId = null;
    editingPublished = false;
  },

  async saveEdit() {
    const assessmentId = el("edit-assessment-id").value;
    const maxMark = Number(el("edit-assessment-max-mark").value);
    const passingMark = Number(el("edit-assessment-passing-mark").value);
    const name = el("edit-assessment-name").value.trim();
    if (!name) {
      showAlert(ALERT_ID, { type: "danger", message: "Enter an assessment name" });
      return;
    }
    if (!Number.isFinite(maxMark) || maxMark <= 0) {
      showAlert(ALERT_ID, { type: "danger", message: "Maximum mark must be greater than 0" });
      return;
    }
    if (!Number.isFinite(passingMark) || passingMark < 0 || passingMark > 100) {
      showAlert(ALERT_ID, { type: "danger", message: "Passing mark must be between 0 and 100 percent" });
      return;
    }
    if (editingPublished && !(await confirmAction(
      "This assessment is published. Saving will immediately update ranks, averages and reports. Continue?"
    ))) return;

    const results = [];
    const clearResults = [];
    let firstInvalid = null;
    document.querySelectorAll("#edit-students-table-body tr").forEach((row) => {
      const result = updateEditRow(row, maxMark, true);
      if (!result || result.pending) {
        if (!firstInvalid) firstInvalid = row.querySelector(".edit-score-input");
      } else if (result.clear && result.result_id) {
        clearResults.push({ result_id: result.result_id, name: result.name });
      } else if (!result.skip) {
        results.push(result);
      }
    });
    if (firstInvalid) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: "Enter a valid score for every present student, or mark them absent.",
      });
      firstInvalid.focus();
      return;
    }
    if (clearResults.length) {
      const names = clearResults.slice(0, 3).map((item) => item.name).join(", ")
        + (clearResults.length > 3 ? ` and ${clearResults.length - 3} more` : "");
      if (!(await confirmAction(
        `Clear ${clearResults.length} recorded result${clearResults.length === 1 ? "" : "s"} (${names})? The result row and its score will be removed, the student will show “Missing Result”, and the change will be audited.`
      ))) return;
    }

    try {
      const res = await api.put(`/assessments/${assessmentId}`, {
        class_id: el("edit-class-select").dataset.originalClassId || el("edit-class-select").value,
        name,
        assessment_type: el("edit-assessment-type").value,
        date: el("edit-assessment-date").value,
        max_mark: maxMark,
        passing_mark: passingMark,
        weight: Number(el("edit-assessment-weight").value),
        is_published: el("edit-is-published").checked,
        results: results.map(({ student_id, score, status, result_id }) => ({
          student_id, score, status, result_id,
        })),
      });
      // Omitted results are not deleted by the bulk upsert. Explicitly clear
      // rows the teacher changed to "Missing Result" and let the API audit it.
      for (const item of clearResults) {
        await api.delete(
          `/assessments/${encodeURIComponent(assessmentId)}/results/${encodeURIComponent(item.result_id)}`
        );
      }
      invalidateSummary();
      showAlert(ALERT_ID, {
        type: "success",
        message: `Assessment updated (${res.results_updated ?? results.length} results saved${
          clearResults.length ? `, ${clearResults.length} cleared` : ""
        })`,
      });
      await this.loadForEdit(assessmentId);
    } catch (err) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: err.message || "Failed to update assessment",
      });
    }
  },
};

function renderEditStudentsTable(students, assessment) {
  const tbody = el("edit-students-table-body");
  if (!tbody) return;
  tbody.innerHTML = "";
  const maxMark = Number(assessment.max_mark);

  students.forEach((s) => {
    const tr = document.createElement("tr");
    tr.dataset.studentId = s.id;
    tr.dataset.resultId = s.result_id || "";
    tr.dataset.studentName = s.name || "";
    const isAbsent = s.status === "absent";
    const isMissing = s.status === "missing";
    tr.innerHTML = `
      <td class="grade-student">${escapeHtml(s.name)}</td>
      <td>
        <input type="number" class="form-control grade-input edit-score-input" data-student="${escapeHtml(s.id)}"
          aria-label="Score for ${escapeHtml(s.name)}"
          min="0" max="${maxMark}" step="0.01" inputmode="decimal"
          value="${s.score != null ? escapeHtml(String(s.score)) : ""}" ${isAbsent || isMissing ? "disabled" : ""} />
      </td>
      <td>
        <select class="form-control grade-input edit-status-select" data-student="${escapeHtml(s.id)}"
          aria-label="Result status for ${escapeHtml(s.name)}">
          <option value="present" ${!isAbsent && !isMissing ? "selected" : ""}>Present</option>
          <option value="absent" ${isAbsent ? "selected" : ""}>Absent</option>
          <option value="missing" ${isMissing ? "selected" : ""}>Missing Result</option>
        </select>
      </td>
      <td class="edit-percentage ${isMissing ? "percentage-missing" : isAbsent ? "percentage-absent" : ""}">${
        isMissing ? "Missing Result" : isAbsent ? "Absent"
          : s.percentage != null ? formatPercent(s.percentage) : "–"
      }</td>
    `;
    tr.querySelector(".edit-score-input").addEventListener("input", () => updateEditRow(tr, editMax()));
    tr.querySelector(".edit-status-select").addEventListener("change", () => updateEditRow(tr, editMax()));
    tbody.appendChild(tr);
  });
}

function updateEditRow(row, maxMark, showErrors = false) {
  const scoreInput = row.querySelector(".edit-score-input");
  const statusSelect = row.querySelector(".edit-status-select");
  const display = row.querySelector(".edit-percentage");
  if (!scoreInput || !statusSelect || !display) return null;
  if (statusSelect.value === "absent") {
    scoreInput.value = "";
    scoreInput.disabled = true;
    display.textContent = "Absent";
    display.className = "edit-percentage percentage-absent";
    markInput(scoreInput, true, "Absent students are excluded from averages");
    return {
      student_id: row.dataset.studentId, name: row.dataset.studentName,
      result_id: row.dataset.resultId || null,
      score: null, status: "absent",
    };
  }
  if (statusSelect.value === "missing") {
    scoreInput.value = "";
    scoreInput.disabled = true;
    display.textContent = "Missing Result";
    display.className = "edit-percentage percentage-missing";
    markInput(scoreInput, true, "Missing results stay excluded until recorded");
    // Missing is the absence of a result row. An existing row must be deleted
    // explicitly; the bulk upsert alone cannot remove it.
    return {
      student_id: row.dataset.studentId, name: row.dataset.studentName,
      status: "missing", skip: true,
      clear: Boolean(row.dataset.resultId), result_id: row.dataset.resultId || null,
    };
  }
  scoreInput.disabled = false;
  const raw = scoreInput.value.trim();
  if (raw === "") {
    display.textContent = showErrors ? "Required" : "–";
    display.className = "edit-percentage";
    markInput(scoreInput, !showErrors, "Enter a score or mark the student absent");
    return showErrors ? null : {
      student_id: row.dataset.studentId, name: row.dataset.studentName,
      result_id: row.dataset.resultId || null,
      score: null, status: "present", pending: true,
    };
  }
  const score = Number(raw);
  if (!Number.isFinite(score) || score < 0 || score > maxMark) {
    display.textContent = `0–${maxMark}`;
    display.className = "edit-percentage percentage-invalid";
    markInput(scoreInput, false, `Score must be between 0 and ${maxMark}`);
    return null;
  }
  display.textContent = formatPercent(percentageFor(score, maxMark));
  display.className = "edit-percentage";
  markInput(scoreInput, true, "");
  return {
    student_id: row.dataset.studentId, name: row.dataset.studentName,
    result_id: row.dataset.resultId || null,
    score, status: "present",
  };
}

function refreshEditPercentages() {
  const maxMark = editMax();
  document.querySelectorAll("#edit-students-table-body tr").forEach((row) => {
    const input = row.querySelector(".edit-score-input");
    if (input) input.max = String(maxMark);
    updateEditRow(row, maxMark);
  });
}

window.navigate = window.navigate || ((path) => (window.location.hash = path));
