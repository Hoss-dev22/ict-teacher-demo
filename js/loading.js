/* ==========================================================================
   Shared loading experience. Overlays appear only while real API calls run.
   ========================================================================== */
const SHOW_DELAY = 120;
let showTimer = null;
let booting = false;

const spinner = `
  <span class="loader-orbit" aria-hidden="true">
    <span class="loader-orbit-core"><svg class="icon"><use href="#i-shield"></use></svg></span>
    <span class="loader-orbit-ring"></span>
  </span>`;

function bootLoader() {
  let node = document.getElementById("app-boot-loader");
  if (!node) {
    node = document.createElement("div");
    node.id = "app-boot-loader";
    node.className = "app-loader";
    node.setAttribute("role", "status");
    node.setAttribute("aria-live", "polite");
    node.innerHTML = `
      <div class="app-loader-glow" aria-hidden="true"></div>
      <div class="app-loader-card">
        ${spinner}
        <div class="app-loader-brand">ICT <mark>Teacher</mark></div>
        <div class="app-loader-sub">Preparing your teaching workspace</div>
        <div class="app-loader-track"><span></span></div>
        <div class="app-loader-note">Loading your profile and dashboard data…</div>
      </div>`;
    document.body.appendChild(node);
  }
  return node;
}

function syncProgress() {
  let node = document.getElementById("sync-progress");
  if (!node) {
    node = document.createElement("div");
    node.id = "sync-progress";
    node.className = "sync-progress";
    node.setAttribute("role", "progressbar");
    node.setAttribute("aria-label", "Syncing live data");
    node.innerHTML = "<span></span>";
    document.body.appendChild(node);
  }
  return node;
}

function isPublicPage() {
  const active = document.querySelector(".page.active");
  return !active || active.id === "page-login" || active.id === "page-setup";
}

function showSyncProgress() {
  if (booting || isPublicPage()) return;
  syncProgress().classList.add("show");
}

function hideSyncProgress() {
  clearTimeout(showTimer);
  document.getElementById("sync-progress")?.classList.remove("show");
}

window.addEventListener("api:pending", (event) => {
  const count = Number(event.detail?.count) || 0;
  if (count > 0 && !booting && !isPublicPage()) {
    clearTimeout(showTimer);
    showTimer = setTimeout(showSyncProgress, SHOW_DELAY);
  } else if (count === 0) {
    hideSyncProgress();
  }
});

window.addEventListener("auth:logout", () => {
  booting = false;
  bootLoader().classList.remove("show");
  hideSyncProgress();
});

export function showBootLoader() {
  booting = true;
  hideSyncProgress();
  bootLoader().classList.add("show");
}

export function hideBootLoader() {
  booting = false;
  bootLoader().classList.remove("show");
  hideSyncProgress();
}

export function isBooting() {
  return booting;
}

/* Shared inline skeletons used by every data-bound tab. */
export function skeletonLines(count = 3, widths = ["w-90", "w-70", "w-50"]) {
  return Array.from({ length: count }, (_, i) =>
    `<div class="skeleton skeleton-line ${widths[i % widths.length]}"></div>`
  ).join("");
}

export function skeletonCards(count = 3, variant = "") {
  return `<div class="skeleton-grid ${variant}">${
    Array.from({ length: count }, () => '<div class="skeleton skeleton-card"></div>').join("")
  }</div>`;
}

export function skeletonTable(rows = 5, columns = 5) {
  return `<div class="skeleton-table" aria-hidden="true">${
    Array.from({ length: rows }, () =>
      `<div class="skeleton-table-row">${
        Array.from({ length: columns }, () => '<span class="skeleton skeleton-cell"></span>').join("")
      }</div>`
    ).join("")
  }</div>`;
}

export function skeletonProfile() {
  return `<div class="skeleton-profile" aria-hidden="true">
    <div class="skeleton skeleton-profile-head"></div>
    <div class="skeleton-profile-body">${skeletonCards(3)}${skeletonLines(5)}</div>
  </div>`;
}
