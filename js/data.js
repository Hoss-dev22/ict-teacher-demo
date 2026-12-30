/* ==========================================================================
   Shared live academic data and score-band settings.
   Every page reads the same analytics summary so numbers and rankings agree.
   ========================================================================== */
import { api } from "./api.js";
import { setScoreThresholds } from "./utils.js";

let summaryPromise = null;

export function invalidateSummary() {
  summaryPromise = null;
}

export async function getSummary(force = false) {
  if (force) summaryPromise = null;
  if (!summaryPromise) {
    summaryPromise = api.get("/analytics/summary").catch((err) => {
      summaryPromise = null;
      throw err;
    });
  }
  return summaryPromise;
}

export async function getActiveClasses(force = false) {
  const data = await api.get("/classes", { archived: "false" });
  return data || [];
}

export async function getAllClasses() {
  const [active, archived] = await Promise.all([
    api.get("/classes", { archived: "false" }),
    api.get("/classes", { archived: "true" }),
  ]);
  return [...(active || []), ...(archived || [])].sort((a, b) => a.name.localeCompare(b.name));
}

/** Load score bands once so labels, colours and charts stay consistent. */
export async function loadScoreSettings() {
  const values = await api.get("/score-settings");
  setScoreThresholds(values);
  return values;
}

export function activeStudents(summary) {
  return (summary.students || []).filter((s) => s.is_active && !s.is_archived);
}

export function activeClasses(summary) {
  return (summary.classes || []).filter((c) => !c.is_archived);
}
