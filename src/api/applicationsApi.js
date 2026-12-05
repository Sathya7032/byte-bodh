import axios from "axios";
import API_BASE_URL from "../config/api";
import { getAccessToken, handleUnauthorizedError } from "../services/auth";

/**
 * Applications store (user side): browse apps, buy with Razorpay, download purchased files.
 * Backend: /api/v1/applications
 */
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => handleUnauthorizedError(error, api)
);

/** Public calls send the token when present (so the API can mark owned apps) but never force a login. */
const publicApi = axios.create({ baseURL: API_BASE_URL });
publicApi.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
publicApi.interceptors.response.use(
  (r) => r,
  async (error) => {
    // An expired token must not break browsing: retry once anonymously.
    if (error.response?.status === 401 && !error.config._anon) {
      const cfg = { ...error.config, _anon: true, headers: { ...error.config.headers } };
      delete cfg.headers.Authorization;
      return axios(cfg);
    }
    return Promise.reject(error);
  }
);

export const applicationsApi = {
  list: () => publicApi.get("/api/v1/applications/public"),
  get: (slugOrId) => publicApi.get(`/api/v1/applications/public/${encodeURIComponent(slugOrId)}`),
  checkout: (appId) => api.post(`/api/v1/applications/${appId}/checkout`),
  verify: (payload) => api.post("/api/v1/applications/purchases/verify", payload),
  myPurchases: () => api.get("/api/v1/applications/purchases/me"),
  downloadLink: (appId, fileType) => api.get(`/api/v1/applications/${appId}/files/${fileType}/download`),
};

export const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
};

export const formatPrice = (price, currency = "INR") => {
  const n = Number(price || 0);
  if (n <= 0) return "Free";
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n);
  } catch {
    return `₹${n}`;
  }
};

export const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

export default applicationsApi;
