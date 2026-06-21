// Axios instance with JWT interceptor + automatic refresh
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API_BASE = `${BACKEND_URL}/api`;

const STORAGE_KEY = "gt_auth";

export function getStoredAuth() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); }
  catch { return null; }
}
export function setStoredAuth(data) {
  if (data) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  else localStorage.removeItem(STORAGE_KEY);
}

export const api = axios.create({ baseURL: API_BASE });

api.interceptors.request.use((cfg) => {
  const a = getStoredAuth();
  if (a?.access_token) cfg.headers.Authorization = `Bearer ${a.access_token}`;
  return cfg;
});

let refreshing = null;
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    const auth = getStoredAuth();
    if (err.response?.status === 401 && auth?.refresh_token && !original._retried) {
      original._retried = true;
      try {
        refreshing = refreshing || axios.post(`${API_BASE}/auth/refresh`, {
          refresh_token: auth.refresh_token,
        });
        const { data } = await refreshing;
        refreshing = null;
        setStoredAuth({ ...auth, access_token: data.access_token, refresh_token: data.refresh_token });
        original.headers.Authorization = `Bearer ${data.access_token}`;
        return api(original);
      } catch (e) {
        refreshing = null;
        setStoredAuth(null);
        if (typeof window !== "undefined") window.location.href = "/login";
        throw e;
      }
    }
    throw err;
  }
);

export const fmtCurrency = (n, currency = "BDT") => {
  const num = Number(n || 0);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency", currency, maximumFractionDigits: 0,
    }).format(num);
  } catch {
    return `${currency} ${num.toLocaleString()}`;
  }
};

export const fmtNumber = (n) => Number(n || 0).toLocaleString();
export const fmtPercent = (n) => `${Number(n || 0).toFixed(1)}%`;
