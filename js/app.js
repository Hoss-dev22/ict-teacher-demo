/* ==========================================================================
   ICT Teacher – App shell: routing, auth guard, sidebar
   ========================================================================== */
import { initAuth, isAuthenticated, currentUser, logout, login } from "./auth.js";
import { initSetup } from "./setup.js";
import { renderDashboard } from "./dashboard.js";
import { renderSettings, initSettings } from "./settings.js";
import { initClasses, renderClasses } from "./classes.js";
import { initStudents, renderStudents } from "./students.js";
import { initAssessment, renderAssessment } from "./assessment.js";
import { renderReports } from "./reports.js";
import { renderPerformance } from "./performance.js";
import { renderStudentProfile } from "./profile.js";
import { getSummary, loadScoreSettings } from "./data.js";
import { showAlert, openModal, closeModal, initModalAccessibility } from "./utils.js";
import { showBootLoader, hideBootLoader, isBooting } from "./loading.js";

// Keep programmatic navigation available to modules outside this file.
window.navigate = navigate;

const PAGE_LOGIN = "page-login";
const PAGE_SETUP = "page-setup";
const PAGE_DASHBOARD = "page-dashboard";
const PAGE_CLASSES = "page-classes";
const PAGE_STUDENTS = "page-students";
const PAGE_STUDENT_PROFILE = "page-student-profile";
const PAGE_ASSESSMENT = "page-assessment";
const PAGE_PERFORMANCE = "page-performance";
const PAGE_REPORTS = "page-reports";
const PAGE_SETTINGS = "page-settings";

const PUBLIC_PAGES = [PAGE_LOGIN, PAGE_SETUP];

const PAGE_TITLES = {
  [PAGE_DASHBOARD]: "Dashboard",
  [PAGE_CLASSES]: "Classes",
  [PAGE_STUDENTS]: "Students",
  [PAGE_STUDENT_PROFILE]: "Student Profile",
  [PAGE_ASSESSMENT]: "Add Assessment",
  [PAGE_PERFORMANCE]: "Performance",
  [PAGE_REPORTS]: "Reports",
  [PAGE_SETTINGS]: "Settings",
};

const HASH_MAP = {
  "": PAGE_DASHBOARD,
  dashboard: PAGE_DASHBOARD,
  classes: PAGE_CLASSES,
  students: PAGE_STUDENTS,
  "student-profile": PAGE_STUDENT_PROFILE,
  profile: PAGE_STUDENT_PROFILE,
  assessment: PAGE_ASSESSMENT,
  "add-assessment": PAGE_ASSESSMENT,
  performance: PAGE_PERFORMANCE,
  reports: PAGE_REPORTS,
  settings: PAGE_SETTINGS,
  login: PAGE_LOGIN,
  setup: PAGE_SETUP,
};

let initialized = false;

export function navigate(path) {
  window.location.hash = path;
}

/** Parse hashes like "#students", "#/students?class=abc" or "#dashboard". */
function parseHash(hash) {
  const raw = String(hash || "").replace(/^#/, "").replace(/^\//, "");
  const [pathPart, queryPart] = raw.split("?");
  const key = (pathPart || "").toLowerCase();
  return {
    page: HASH_MAP[key] || PAGE_DASHBOARD,
    params: new URLSearchParams(queryPart || ""),
  };
}

function setActiveNav(pageId) {
  const activePage = pageId === PAGE_STUDENT_PROFILE ? PAGE_STUDENTS : pageId;
  document.querySelectorAll(".nav a").forEach((a) => {
    a.classList.remove("active");
    const href = a.getAttribute("href") || "";
    if (href && parseHash(href).page === activePage) {
      a.classList.add("active");
    }
  });
}

let currentRender = Promise.resolve();

function showPage(pageId, params = new URLSearchParams()) {
  // Never leave a signed-in user on the login/setup screens, and never show
  // the private shell to a signed-out visitor.
  if (isAuthenticated && PUBLIC_PAGES.includes(pageId)) {
    navigate("#dashboard");
    return Promise.resolve();
  }
  if (!isAuthenticated && !PUBLIC_PAGES.includes(pageId)) {
    navigate("#login");
    return Promise.resolve();
  }
  syncAuthShell();

  document.querySelectorAll(".page").forEach((p) => {
    p.classList.remove("active");
  });
  const pageEl = document.getElementById(pageId);
  if (pageEl) pageEl.classList.add("active");

  const title = PAGE_TITLES[pageId] || "ICT Teacher";
  const titleEl = document.getElementById("page-title");
  if (titleEl) titleEl.textContent = title;
  document.title = title + " – ICT Teacher";

  setActiveNav(pageId);

  if (pageId === PAGE_DASHBOARD) currentRender = renderDashboard();
  else if (pageId === PAGE_SETTINGS) currentRender = renderSettings();
  else if (pageId === PAGE_CLASSES) currentRender = renderClasses();
  else if (pageId === PAGE_STUDENTS) currentRender = renderStudents(params);
  else if (pageId === PAGE_STUDENT_PROFILE) {
    const studentId = params.get("id") || params.get("student");
    if (studentId) currentRender = renderStudentProfile(studentId);
    else navigate("#students");
  } else if (pageId === PAGE_ASSESSMENT) currentRender = renderAssessment(params);
  else if (pageId === PAGE_PERFORMANCE) currentRender = renderPerformance();
  else if (pageId === PAGE_REPORTS) currentRender = renderReports(params);
  else currentRender = Promise.resolve();
  return currentRender;
}

function setupSidebar() {
  const toggle = document.getElementById("menu-toggle");
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const closeDrawer = () => {
    sidebar?.classList.remove("open");
    backdrop?.classList.remove("open");
    toggle?.setAttribute("aria-expanded", "false");
  };
  if (toggle && sidebar) {
    toggle.addEventListener("click", () => {
      const isOpen = sidebar.classList.toggle("open");
      backdrop?.classList.toggle("open", isOpen);
      toggle.setAttribute("aria-expanded", String(isOpen));
    });
  }
  backdrop?.addEventListener("click", closeDrawer);
  document.querySelectorAll(".nav a").forEach((a) => a.addEventListener("click", closeDrawer));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) closeDrawer();
  });
}

/** Escape, backdrop clicks and focus trapping live in the shared modal helper. */
function wireModalKeyboard() {
  initModalAccessibility();
}

/** Hide the authenticated shell until a valid session exists. */
function syncAuthShell() {
  document.getElementById("app")?.classList.toggle("signed-out", !isAuthenticated);
}

function updateUserChip() {
  const chip = document.getElementById("user-initials");
  const nameEl = document.getElementById("user-name");
  if (currentUser) {
    const initials = (currentUser.teacher_name || currentUser.username || "U")
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
    if (chip) chip.textContent = initials;
    if (nameEl) nameEl.textContent = currentUser.teacher_name || currentUser.username;
  }
}

function wireLogin() {
  const btn = document.getElementById("btn-login");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    const username = document.getElementById("login-username")?.value.trim();
    const password = document.getElementById("login-password")?.value;
    if (!username || !password) {
      showAlert("login-alert", { type: "danger", message: "Enter your username and password" });
      return;
    }
    const originalLabel = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "Signing in…";
    try {
      await login(username, password);
      updateUserChip();
      showBootLoader();
      try {
        await Promise.all([getSummary(true), loadScoreSettings()]);
      } catch (err) {
        showAlert("dashboard-alert", {
          type: "danger",
          message: err.message || "Could not load your dashboard data",
        });
      }
      history.replaceState(null, "", "#dashboard");
      await showPage(PAGE_DASHBOARD);
      hideBootLoader();
    } catch (err) {
      showAlert("login-alert", {
        type: "danger",
        message: err.message || "Invalid credentials",
      });
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalLabel;
    }
  });

  // Allow Enter key in either login field
  ["login-username", "login-password"].forEach((id) => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") btn.click();
      });
    }
  });
}

/** Delegated UI actions. No user-supplied data is ever placed in inline JS. */
function wireGlobalActions() {
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.(
      "[data-nav],[data-modal-open],[data-modal-close],[data-action],#save-edit-btn"
    );
    if (!t) return;
    if (t.dataset.nav) return navigate(t.dataset.nav);
    if (t.dataset.modalOpen) {
      openModal(t.dataset.modalOpen, t);
      return;
    }
    if (t.dataset.modalClose) {
      closeModal(t.dataset.modalClose);
      return;
    }
    const id = t.dataset.id;
    const name = t.dataset.name;
    switch (t.dataset.action) {
      case "view-class": return window.appClasses?.viewClass(id);
      case "close-class-detail": return window.appClasses?.closeDetail();
      case "view-students": return window.appClasses?.viewStudents(id);
      case "edit-class": return window.appClasses?.openEdit(id);
      case "archive-class": return window.appClasses?.archiveClass(id, name);
      case "restore-class": return window.appClasses?.restoreClass(id, name);
      case "view-history": return navigate("#reports?scope=class&class=" + encodeURIComponent(id));
      case "view-assessment-report": return navigate("#reports?scope=assessment&assessment=" + encodeURIComponent(id));
      case "open-profile": return navigate("#student-profile?id=" + encodeURIComponent(id));
      case "edit-student": return window.appStudents?.openEdit(id);
      case "move-student": return window.appStudents?.moveStudent(id);
      case "archive-student": return window.appStudents?.archiveStudent(id, name);
      case "restore-student": return window.appStudents?.restoreStudent(id, name);
      case "load-assessment": return window.appAssessment?.loadForEdit(id);
      case "assessment-back": return window.appAssessment?.backToList();
      case "remove-setup-class": return window.appSetup?.removeClass(Number(t.dataset.index));
      case "retry-page": {
        const { page, params } = parseHash(window.location.hash);
        return showPage(page, params);
      }
      default: break;
    }
    if (t.id === "save-edit-btn") return window.appAssessment?.saveEdit();
  });

  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!t.dataset?.setupField) return;
    const index = Number(t.dataset.setupIndex);
    if (t.dataset.setupField === "class-name") {
      window.appSetup?.editClassName(index, t.value);
    } else if (t.dataset.setupField === "class-students") {
      window.appSetup?.editStudents(index, t.value);
    } else if (t.dataset.setupField === "class-passing") {
      window.appSetup?.editClassPassing(index, t.value);
    }
  });
}

// Minimal GET for the setup-status probe (no token required)
async function apiGet(path) {
  const token = localStorage.getItem("ict_teacher_token");
  const headers = {};
  if (token) headers["Authorization"] = "Bearer " + token;
  const res = await fetch("/api" + path, { headers });
  if (!res.ok) return null;
  return res.json();
}

export async function initApp() {
  if (initialized) return;
  initialized = true;

  setupSidebar();
  wireModalKeyboard();
  syncAuthShell();
  updateUserChip();
  wireLogin();
  wireGlobalActions();
  initSettings();
  initClasses();
  initStudents();
  initAssessment();

  // Route on every hash change (registered once, before any early return)
  window.addEventListener("hashchange", () => {
    const { page, params } = parseHash(window.location.hash);
    if (!isAuthenticated && !PUBLIC_PAGES.includes(page)) {
      navigate("#login");
      return;
    }
    showPage(page, params);
  });

  window.addEventListener("auth:state", () => {
    updateUserChip();
    syncAuthShell();
  });
  window.addEventListener("auth:logout", () => {
    syncAuthShell();
    navigate("#login");
    showPage(PAGE_LOGIN);
  });

  const doLogout = async () => { await logout(); };
  ["btn-logout", "sidebar-logout"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", doLogout);
  });

  const authenticated = await initAuth();

  if (authenticated) {
    updateUserChip();
    try {
      await loadScoreSettings();
    } catch (err) {
      showAlert("dashboard-alert", {
        type: "danger",
        message: err.message || "Could not load score settings",
      });
    }
    const { page, params } = parseHash(window.location.hash || "#dashboard");
    if (!isAuthenticated && !PUBLIC_PAGES.includes(page)) {
      navigate("#login");
    } else {
      showPage(page, params);
    }
    return;
  }

  // Not authenticated: decide login vs first-run setup
  try {
    const status = await apiGet("/setup/status");
    if (status && status.is_setup_complete) {
      navigate("#login");
      showPage(PAGE_LOGIN);
    } else {
      initSetup();
      navigate("#setup");
      showPage(PAGE_SETUP);
    }
  } catch (_) {
    initSetup();
    navigate("#setup");
    showPage(PAGE_SETUP);
  }
}
