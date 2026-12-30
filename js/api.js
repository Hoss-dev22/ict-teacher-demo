/* ==========================================================================
   API client (Fetch wrapper with Bearer token auth)
   ========================================================================== */
import { API_BASE } from "./utils.js";

const TOKEN_KEY = "ict_teacher_token";
let pendingRequests = 0;

function emitPending(count) {
  window.dispatchEvent(new CustomEvent("api:pending", { detail: { count } }));
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}
export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

/** Turn FastAPI's structured 422 detail into a readable message. */
function errorMessage(data, status) {
  if (Array.isArray(data?.detail)) {
    return data.detail
      .map((e) => `${e.field || "request"}: ${e.message || "invalid value"}`)
      .join(" • ");
  }
  if (typeof data?.detail === "string") return data.detail;
  return `Request failed (${status})`;
}

async function request(path, options = {}) {
  const url = `${API_BASE}/api${path}`;
  const headers = {
    ...options.headers,
  };
  // Let the browser set the multipart boundary for file uploads.
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  pendingRequests += 1;
  emitPending(pendingRequests);
  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } finally {
    pendingRequests -= 1;
    emitPending(pendingRequests);
  }

  // 401 => unauthenticated
  if (res.status === 401) {
    removeToken();
    // Let auth.js clear its state first, then let the shell react to logout.
    window.dispatchEvent(new Event("auth:unauthorized"));
    throw new Error("Unauthenticated");
  }

  let data = null;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    const err = new Error(errorMessage(data, res.status));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get(path, params) {
    let url = path;
    if (params) {
      const qs = new URLSearchParams(params).toString();
      url += `?${qs}`;
    }
    return request(url, { method: "GET" });
  },
  post(path, body) {
    const isForm = body instanceof FormData;
    return request(path, {
      method: "POST",
      body: isForm ? body : JSON.stringify(body),
    });
  },
  upload(path, formData) {
    return request(path, { method: "POST", body: formData });
  },
  put(path, body) {
    return request(path, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },
  patch(path, body) {
    return request(path, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  delete(path) {
    return request(path, { method: "DELETE" });
  },
};
