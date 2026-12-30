/* ==========================================================================
   Authentication state
   ========================================================================== */
import { api, getToken, setToken, removeToken } from "./api.js";

export let currentUser = null;
export let isAuthenticated = false;

// A rejected token must clear the shared auth state before the shell reacts.
window.addEventListener("auth:unauthorized", () => {
  removeToken();
  currentUser = null;
  isAuthenticated = false;
  window.dispatchEvent(new Event("auth:state"));
  window.dispatchEvent(new Event("auth:logout"));
});

export async function login(username, password) {
  const data = await api.post("/login", { username, password });
  setToken(data.access_token);
  isAuthenticated = true;
  // Populate the full user record used by the header chip.
  try {
    currentUser = await api.get("/me");
  } catch (_) {
    currentUser = { username };
  }
  window.dispatchEvent(new Event("auth:state"));
  return data;
}

export async function logout() {
  // Revoke server-side while the presenting token is still available.
  try {
    await api.post("/logout");
  } catch (_) {
    // Clearing the local token below still signs the browser out.
  }
  removeToken();
  currentUser = null;
  isAuthenticated = false;
  window.dispatchEvent(new Event("auth:state"));
  window.dispatchEvent(new Event("auth:logout"));
}

export async function getMe() {
  const data = await api.get("/me");
  currentUser = data;
  isAuthenticated = true;
  window.dispatchEvent(new Event("auth:state"));
  return data;
}

export async function initAuth() {
  const token = getToken();
  if (!token) {
    isAuthenticated = false;
    currentUser = null;
    return false;
  }
  try {
    await getMe();
    return true;
  } catch (_) {
    removeToken();
    isAuthenticated = false;
    currentUser = null;
    return false;
  }
}
