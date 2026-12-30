/* ==========================================================================
   Setup wizard (first-time configuration)
   ========================================================================== */
import { api, setToken } from "./api.js";
import { showAlert, escapeHtml } from "./utils.js";
import { icon } from "./icons.js";
import { navigate } from "./app.js";
import { getMe } from "./auth.js";

const STEP_COUNT = 5;
const ALERT_ID = "setup-alert";

let form = {
  subject_name: "ICT",
  school_name: "",
  teacher_name: "",
  academic_year: String(new Date().getFullYear()),
  passing_mark: 50,
  username: "",
  password: "",
  classes: [], // [{ name, students: [] }]
  step: 1,
};

let editingClassIndex = null;

function el(id) {
  return document.getElementById(id);
}

function showStep(step) {
  for (let i = 1; i <= STEP_COUNT; i++) {
    const s = el(`step-${i}`);
    if (s) s.classList.toggle("active", i === step);
    const dot = el(`dot-${i}`);
    if (dot) {
      dot.classList.toggle("done", i < step);
      dot.classList.toggle("current", i === step);
      dot.innerHTML = i < step ? icon("check", "step-check") : String(i);
    }
  }
  el("progress-current").textContent = step;
  el("progress-total").textContent = STEP_COUNT;
  el("btn-prev").disabled = step === 1;
  el("btn-next").textContent = step === STEP_COUNT ? "Finish Setup" : "Next";
  renderClassesUI();
  renderSummary();
}

function renderSummary() {
  const target = el("setup-summary");
  if (!target) return;
  const classes = form.classes.length
    ? form.classes.map((c) => `
        <li>
          <strong>${escapeHtml(c.name || "Untitled class")}</strong>
          <span>${c.students.length} student${c.students.length === 1 ? "" : "s"} • Pass mark ${Number(c.passing_mark ?? 0)}%</span>
        </li>`).join("")
    : "<li>No classes added yet</li>";
  target.innerHTML = `
    <div class="review-grid">
      <div><span>School</span><strong>${escapeHtml(form.school_name || "Not set")}</strong></div>
      <div><span>Teacher</span><strong>${escapeHtml(form.teacher_name || "Not set")}</strong></div>
      <div><span>Subject</span><strong>${escapeHtml(form.subject_name || "Not set")}</strong></div>
      <div><span>Academic year</span><strong>${escapeHtml(form.academic_year || "Not set")}</strong></div>
      <div><span>Default pass mark</span><strong>${Number(form.passing_mark ?? 0)}%</strong></div>
    </div>
    <p class="form-label spaced-label">Classes</p>
    <ul class="review-classes">${classes}</ul>
  `;
}

function renderClassesUI() {
  const container = el("setup-classes-list");
  container.innerHTML = "";
  if (form.classes.length === 0) {
    container.innerHTML =
      '<p class="form-hint">No classes added yet. Click "Add Class" to begin.</p>';
    return;
  }
  form.classes.forEach((c, ci) => {
    const card = document.createElement("div");
    card.className = "card setup-class-card";
    card.innerHTML = `
      <div class="section-header compact-head">
        <h3 class="subheading">Class ${ci + 1}</h3>
        <button type="button" class="btn btn-danger btn-sm" data-action="remove-setup-class" data-index="${ci}">${icon("trash")} Remove</button>
      </div>
      <div class="form-group tight">
        <label class="form-label">Class name</label>
        <input type="text" class="form-control" value="${escapeHtml(
          c.name
        )}" data-setup-field="class-name" data-setup-index="${ci}">
      </div>
      <div class="form-group tight">
        <label class="form-label">Default passing mark for this class (%)</label>
        <input type="number" class="form-control" min="0" max="100" value="${Number(
          c.passing_mark
        )}" data-setup-field="class-passing" data-setup-index="${ci}">
        <p class="form-hint">Set each class separately (e.g. G1 = 50, أول متوسط = 30).</p>
      </div>
      <div class="form-group tight last">
        <label class="form-label">Student names (one per line)</label>
        <textarea class="form-control" rows="3" data-setup-field="class-students" data-setup-index="${ci}">${escapeHtml(
          c.students.join("\n")
        )}</textarea>
        <p class="form-hint">Enter one student name per line.</p>
      </div>
    `;
    container.appendChild(card);
  });
}

window.appSetup = {
  next() {
    if (form.step === STEP_COUNT) {
      this.finish();
    } else {
      form.step++;
      showStep(form.step);
    }
  },
  prev() {
    if (form.step > 1) {
      form.step--;
      showStep(form.step);
    }
  },
  addClass() {
    const name = el("new-class-name").value.trim();
    if (!name) {
      showAlert(ALERT_ID, { type: "danger", message: "Enter a class name" });
      return;
    }
    if (form.classes.some((c) => c.name === name)) {
      showAlert(ALERT_ID, { type: "danger", message: "Class already exists" });
      return;
    }
    const rawMark = Number(el("new-class-passing")?.value ?? form.passing_mark);
    if (!Number.isFinite(rawMark) || rawMark < 0 || rawMark > 100) {
      showAlert(ALERT_ID, { type: "danger", message: "Class passing mark must be between 0 and 100" });
      return;
    }
    form.classes.push({ name, students: [], passing_mark: rawMark });
    el("new-class-name").value = "";
    renderClassesUI();
  },
  removeClass(i) {
    form.classes.splice(i, 1);
    renderClassesUI();
  },
  editClassName(i, value) {
    form.classes[i].name = value.trim();
  },
  editStudents(i, value) {
    form.classes[i].students = value
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  },
  editClassPassing(i, value) {
    form.classes[i].passing_mark = Number(value);
  },
  async finish() {
    // Basic validation
    if (!form.school_name || !form.teacher_name) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: "School name and teacher name are required",
      });
      return;
    }
    if (form.classes.length === 0) {
      showAlert(ALERT_ID, { type: "danger", message: "Add at least one class" });
      return;
    }
    if (
      form.classes.some(
        (c) =>
          !c.name.trim() ||
          !Number.isFinite(c.passing_mark) ||
          c.passing_mark < 0 ||
          c.passing_mark > 100
      )
    ) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: "Each class needs a name and a passing mark between 0 and 100",
      });
      return;
    }
    if (!form.username || !form.password) {
      showAlert(ALERT_ID, { type: "danger", message: "Create an account" });
      return;
    }

    try {
      const data = await api.post("/setup", {
        subject_name: form.subject_name,
        school_name: form.school_name,
        teacher_name: form.teacher_name,
        username: form.username,
        password: form.password,
        classes: form.classes.map((c) => ({
          name: c.name,
          passing_mark: Number(c.passing_mark),
          students: c.students,
        })),
        passing_mark: Number(form.passing_mark),
        academic_year: form.academic_year,
      });
      if (data.access_token) setToken(data.access_token);
      await getMe();
      window.dispatchEvent(new Event("auth:state"));
      showAlert(ALERT_ID, { type: "success", message: "Setup complete — signing in…" });
      setTimeout(() => navigate("/dashboard"), 300);
    } catch (err) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: err.message || "Setup failed",
      });
    }
  },
};

export function initSetup() {
  // Wire inputs
  bind("setup-subject", "subject_name");
  bind("setup-school", "school_name");
  bind("setup-teacher", "teacher_name");
  bind("setup-year", "academic_year");
  bind("setup-passing", "passing_mark", "number");
  bind("setup-username", "username");
  bind("setup-password", "password");

  el("btn-add-class").addEventListener("click", () => window.appSetup.addClass());
  el("btn-prev").addEventListener("click", () => window.appSetup.prev());
  el("btn-next").addEventListener("click", () => window.appSetup.next());

  // Enter in new-class-name adds class
  el("new-class-name").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      window.appSetup.addClass();
    }
  });

  showStep(1);
}

function bind(id, key, type = "text") {
  const input = el(id);
  if (!input) return;
  input.value = form[key] ?? "";
  input.addEventListener("input", (e) => {
    form[key] = e.target.value;
    if (id === "setup-passing" && el("new-class-passing")) {
      el("new-class-passing").value = e.target.value;
    }
  });
}
