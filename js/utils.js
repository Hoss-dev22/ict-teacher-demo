/* ==========================================================================
   Shared utilities
   ========================================================================== */

export const API_BASE = ""; // served from same origin

export function formatNumber(n) {
  return n == null ? "–" : Number(n).toLocaleString();
}

/* Derived result percentages are stored with two decimals by the API. */
export function formatPercent(n, decimals = 2) {
  if (n == null) return "N/A";
  return Number(n).toFixed(decimals) + "%";
}

export function prefersReducedMotion() {
  return Boolean(globalThis.window?.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** Count a real metric up to its source value; never invent or fake numbers. */
export function animateNumber(element, target, formatter = formatNumber) {
  if (!element) return;
  if (target == null || !Number.isFinite(Number(target)) || prefersReducedMotion()) {
    element.textContent = target == null ? "N/A" : formatter(target);
    return;
  }
  const goal = Number(target);
  const started = performance.now();
  const duration = 620;
  const step = (now) => {
    const progress = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = formatter(goal * eased);
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* One normalization rule for live grade-entry previews. */
export function percentageFor(score, maxMark) {
  const value = Number(score);
  const maximum = Number(maxMark);
  if (!Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return null;
  return Number(((value / maximum) * 100).toFixed(2));
}

export function formatDate(value) {
  if (!value) return "–";
  const d = new Date(String(value));
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value) {
  if (!value) return "–";
  const d = new Date(String(value));
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* Score colour bands (thresholds are loaded from Settings at startup) */
const DEFAULT_THRESHOLDS = {
  excellent_min: 85,
  very_good_min: 75,
  good_min: 65,
  average_min: 55,
  below_average_min: 45,
  poor_min: 35,
};
let activeThresholds = { ...DEFAULT_THRESHOLDS };

export function setScoreThresholds(values) {
  if (!values) return;
  activeThresholds = { ...activeThresholds };
  Object.keys(DEFAULT_THRESHOLDS).forEach((key) => {
    const n = Number(values[key]);
    if (Number.isFinite(n)) activeThresholds[key] = n;
  });
}

export function getScoreThresholds() {
  return { ...activeThresholds };
}

function band(pct) {
  if (pct == null) return null;
  const p = Number(pct);
  const steps = [
    ["excellent_min", "Excellent", "score-excellent"],
    ["very_good_min", "Very Good", "score-very-good"],
    ["good_min", "Good", "score-good"],
    ["average_min", "Average", "score-average"],
    ["below_average_min", "Below Average", "score-below-average"],
    ["poor_min", "Poor", "score-poor"],
  ];
  for (const [key, label, css] of steps) {
    if (p >= activeThresholds[key]) return { label, css };
  }
  return { label: "Very Poor", css: "score-very-poor" };
}

export function scoreLabel(pct) {
  return band(pct)?.label || "Not scored";
}

export function scoreClass(pct) {
  return band(pct)?.css || "score-very-poor";
}

export function statusBadge(status) {
  const map = {
    "On track": "badge-success",
    Present: "badge-success",
    Absent: "badge-neutral",
    "Needs attention": "badge-warning",
    "Declining": "badge-warning",
    "At risk": "badge-danger",
    "No data": "badge-neutral",
    Published: "badge-success",
    Completed: "badge-success",
    Pending: "badge-warning",
    "Missing result": "badge-warning",
    Draft: "badge-neutral",
    Active: "badge-success",
    Archived: "badge-danger",
  };
  return `<span class="badge ${map[status] || "badge-neutral"}">${escapeHtml(status || "Unknown")}</span>`;
}

export function escapeHtml(text) {
  if (text == null) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/`/g, "&#96;");
}

/** Polite live region for short status updates that are not visible alerts. */
export function announce(message) {
  let node = document.getElementById("app-announcer");
  if (!node) {
    node = document.createElement("div");
    node.id = "app-announcer";
    node.className = "sr-only";
    node.setAttribute("role", "status");
    node.setAttribute("aria-live", "polite");
    node.setAttribute("aria-atomic", "true");
    document.body.appendChild(node);
  }
  node.textContent = "";
  requestAnimationFrame(() => { node.textContent = String(message ?? ""); });
}

export function showAlert(containerId, { type = "info", message }) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const el = document.createElement("div");
  el.className = `alert alert-${type}`;
  el.setAttribute("role", type === "danger" ? "alert" : "status");
  el.setAttribute("aria-live", type === "danger" ? "assertive" : "polite");

  const text = document.createElement("span");
  text.className = "alert-text";
  text.textContent = message;
  el.appendChild(text);

  if (type === "danger" && /fail|load|request|sync|error/i.test(message)) {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn btn-outline btn-sm";
    retry.dataset.action = "retry-page";
    retry.textContent = "Retry";
    el.appendChild(retry);
  }

  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "alert-dismiss";
  dismiss.setAttribute("aria-label", "Dismiss message");
  dismiss.textContent = "×";
  dismiss.addEventListener("click", () => el.remove());
  el.appendChild(dismiss);

  container.innerHTML = "";
  container.appendChild(el);

  // Errors stay visible until the user dismisses or retries them; they often
  // explain why a whole page has no data. Success/info notices can auto-clear.
  if (type !== "danger") {
    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 300);
    }, 5000);
  }
}

/** Inline, retryable error used when a section's data failed to load. */
export function errorState(message) {
  return `
    <div class="empty-state empty-error" role="alert" aria-live="assertive">
      <span class="empty-icon" aria-hidden="true">!</span>
      <h3>Could not load this section</h3>
      <p>${escapeHtml(message || "Request failed")}</p>
      <button type="button" class="btn btn-outline btn-sm" data-action="retry-page">Retry</button>
    </div>`;
}

export function clearAlerts(containerId) {
  const container = document.getElementById(containerId);
  if (container) container.innerHTML = "";
}

/* Accessible regular modals (create/edit dialogs and publish confirmation). */
const modalReturnFocus = new WeakMap();
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function focusableIn(node) {
  return Array.from(node.querySelectorAll(FOCUSABLE)).filter((item) => item.offsetParent !== null || item === document.activeElement);
}

export function initModalAccessibility() {
  document.querySelectorAll(".modal-overlay").forEach((node) => {
    if (node.dataset.a11yReady === "true") return;
    node.dataset.a11yReady = "true";
    node.setAttribute("aria-hidden", String(node.classList.contains("open")));
    node.addEventListener("keydown", (event) => {
      if (!node.classList.contains("open")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal(node.id);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableIn(node);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    node.addEventListener("click", (event) => {
      if (event.target === node) closeModal(node.id);
    });
  });
}

export function openModal(id, trigger = document.activeElement) {
  const node = document.getElementById(id);
  if (!node || !node.classList.contains("modal-overlay")) return;
  initModalAccessibility();
  if (trigger && !modalReturnFocus.has(node)) modalReturnFocus.set(node, trigger);
  node.classList.add("open");
  node.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => focusableIn(node)[0]?.focus());
}

export function closeModal(id) {
  const node = document.getElementById(id);
  if (!node || !node.classList.contains("modal-overlay")) return;
  node.classList.remove("open");
  node.setAttribute("aria-hidden", "true");
  const trigger = modalReturnFocus.get(node);
  modalReturnFocus.delete(node);
  if (trigger && typeof trigger.focus === "function" && document.contains(trigger)) trigger.focus();
}

let confirmOverlay = null;
let confirmResolver = null;
let confirmReturnFocus = null;
let finishConfirm = null;

function buildConfirmOverlay() {
  if (confirmOverlay) return confirmOverlay;

  const node = document.createElement("div");
  node.className = "confirm-overlay";
  node.id = "app-confirm-modal";
  node.setAttribute("role", "dialog");
  node.setAttribute("aria-modal", "true");
  node.setAttribute("aria-labelledby", "app-confirm-title");
  node.setAttribute("aria-describedby", "app-confirm-text");
  node.innerHTML = `
    <div class="confirm-card">
      <div class="confirm-icon"><svg class="icon"><use href="#i-warning"></use></svg></div>
      <h2 class="confirm-title" id="app-confirm-title">Please confirm</h2>
      <p class="confirm-text" id="app-confirm-text"></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-ghost" data-confirm="cancel">Cancel</button>
        <button type="button" class="btn btn-primary" data-confirm="accept">Confirm</button>
      </div>
    </div>`;
  document.body.appendChild(node);

  finishConfirm = (value) => {
    if (!confirmResolver) return;
    node.classList.remove("open");
    node.dataset.destructive = "false";
    const resolve = confirmResolver;
    const focus = confirmReturnFocus;
    confirmResolver = null;
    confirmReturnFocus = null;
    resolve(value);
    if (focus && typeof focus.focus === "function") focus.focus();
  };

  node.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-confirm]");
    if (button) {
      event.preventDefault();
      finishConfirm(button.dataset.confirm === "accept");
      return;
    }
    if (event.target === node) finishConfirm(false);
  });

  node.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finishConfirm(false);
      return;
    }
    if (event.key !== "Tab") return;
    const buttons = Array.from(node.querySelectorAll("button"));
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  confirmOverlay = node;
  return node;
}

/**
 * Premium replacement for window.confirm. Resolves true only when the user
 * explicitly clicks Confirm; backdrop, Escape and Cancel all mean false.
 */
export function confirmAction(message) {
  const node = buildConfirmOverlay();
  if (confirmResolver) finishConfirm(false);

  const text = String(message ?? "");
  node.querySelector("#app-confirm-text").textContent = text;
  const destructive = /archive|delete|remove/i.test(text);
  node.dataset.destructive = destructive ? "true" : "false";
  const accept = node.querySelector('[data-confirm="accept"]');
  accept.className = `btn ${destructive ? "btn-danger" : "btn-primary"}`;

  confirmReturnFocus = document.activeElement;
  return new Promise((resolve) => {
    confirmResolver = resolve;
    node.classList.add("open");
    requestAnimationFrame(() => node.querySelector('[data-confirm="cancel"]')?.focus());
  });
}

/* Debounce */
export function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}
