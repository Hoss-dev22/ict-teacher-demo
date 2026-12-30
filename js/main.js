/* Entry point kept external so the app works under a strict CSP. */
import { initApp } from "./app.js";

initApp();

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // PWA caching is optional; the app remains usable without it.
    });
  });
}
