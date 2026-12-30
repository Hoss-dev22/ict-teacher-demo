/* ==========================================================================
   Settings – school details, default pass mark and configurable score bands
   ========================================================================== */
import { api } from "./api.js";
import { loadScoreSettings, invalidateSummary } from "./data.js";
import { clearAlerts, showAlert, errorState } from "./utils.js";
import { skeletonLines } from "./loading.js";

const ALERT_ID = "settings-alert";
const BAND_FIELDS = [
  ["score-excellent", "excellent_min"],
  ["score-very-good", "very_good_min"],
  ["score-good", "good_min"],
  ["score-average", "average_min"],
  ["score-below-average", "below_average_min"],
  ["score-poor", "poor_min"],
];

let listenersReady = false;

const el = (id) => document.getElementById(id);

export async function renderSettings() {
  clearAlerts(ALERT_ID);
  const loading = el("settings-loading");
  if (loading) loading.innerHTML = skeletonLines(2);
  try {
    const [profile, settings] = await Promise.all([
      api.get("/setup/profile"),
      api.get("/score-settings"),
    ]);
    el("s-subject").value = profile.subject_name || "";
    el("s-school").value = profile.school_name || "";
    el("s-teacher").value = profile.teacher_name || "";
    el("s-year").value = profile.academic_year || "";
    el("s-passing").value = profile.passing_mark ?? 50;
    el("s-setup-complete").textContent = profile.is_setup_complete ? "Yes" : "No";
    BAND_FIELDS.forEach(([id, key]) => {
      const input = el(id);
      if (input && settings[key] != null) input.value = String(settings[key]);
    });
    if (loading) loading.innerHTML = "";
  } catch (err) {
    const message = err.message || "Failed to load settings";
    if (loading) loading.innerHTML = errorState(message);
    showAlert(ALERT_ID, { type: "danger", message });
  }
}

export function initSettings() {
  if (listenersReady) return;
  listenersReady = true;

  el("s-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const updates = {
      subject_name: el("s-subject").value.trim(),
      school_name: el("s-school").value.trim(),
      teacher_name: el("s-teacher").value.trim(),
      academic_year: el("s-year").value.trim(),
      passing_mark: Number(el("s-passing").value),
    };
    if (!updates.subject_name || !updates.school_name || !updates.teacher_name || !updates.academic_year) {
      return showAlert(ALERT_ID, { type: "danger", message: "Complete all school and teacher fields" });
    }
    if (!Number.isInteger(updates.passing_mark) || updates.passing_mark < 0 || updates.passing_mark > 100) {
      return showAlert(ALERT_ID, { type: "danger", message: "Default passing mark must be from 0 to 100" });
    }
    try {
      await api.put("/setup/profile", updates);
      invalidateSummary();
      showAlert(ALERT_ID, {
        type: "success",
        message: "School details saved. Existing classes and assessments are unchanged.",
      });
    } catch (err) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: err.message || "Failed to save",
      });
    }
  });

  el("score-settings-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const settings = {};
    for (const [id, key] of BAND_FIELDS) {
      const value = Number(el(id)?.value);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        return showAlert(ALERT_ID, {
          type: "danger",
          message: "Every score band must be between 0 and 100",
        });
      }
      settings[key] = value;
    }
    for (let i = 1; i < BAND_FIELDS.length; i++) {
      const higher = settings[BAND_FIELDS[i - 1][1]];
      const lower = settings[BAND_FIELDS[i][1]];
      if (higher <= lower) {
        return showAlert(ALERT_ID, {
          type: "danger",
          message: `${BAND_FIELDS[i - 1][0].replace("score-", "")} must be higher than ${BAND_FIELDS[i][0].replace("score-", "")}`,
        });
      }
    }
    try {
      await api.put("/score-settings", settings);
      await loadScoreSettings();
      invalidateSummary();
      showAlert(ALERT_ID, {
        type: "success",
        message: "Score bands saved. Labels and colours now update across the app.",
      });
    } catch (err) {
      showAlert(ALERT_ID, {
        type: "danger",
        message: err.message || "Failed to save score bands",
      });
    }
  });
}
