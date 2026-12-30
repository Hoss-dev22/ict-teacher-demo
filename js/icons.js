/* ==========================================================================
   Inline SVG icon names. Symbols live in index.html so no network request or
   third-party icon font is needed (and CSP stays strict).
   ========================================================================== */
import { escapeHtml } from "./utils.js";

const ICONS = new Set([
  "grid", "school", "users", "clipboard", "chart", "file", "settings",
  "logout", "menu", "plus", "download", "check", "warning", "search",
  "arrow-right", "arrow-left", "close", "sparkles", "book", "target",
  "trend-up", "trend-down", "calendar", "note", "shield", "layers",
  "refresh", "trash", "edit", "eye", "trophy", "clock", "filter",
]);

/** Return a safe <svg><use> reference to a symbol defined in the document. */
export function icon(name, className = "icon") {
  const key = ICONS.has(name) ? name : "sparkles";
  const cls = String(className).replace(/[^a-zA-Z0-9 _-]/g, "");
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${key}"></use></svg>`;
}

/** Convenience for the empty states shared by several page modules. */
export function emptyState(iconName, title, text) {
  return `<div class="empty-state">
    <span class="empty-icon">${icon(iconName, "empty-svg")}</span>
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(text)}</p>
  </div>`;
}
