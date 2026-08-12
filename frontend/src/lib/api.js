import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const api = axios.create({ baseURL: API });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function formatApiError(detail) {
  if (detail == null) return "حدث خطأ ما، يرجى المحاولة مرة أخرى.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export const ROLE_LABELS = {
  admin: "مدير النظام",
  formation_manager: "مدير تشكيل",
  minister_office: "مكتب الوزير",
  employee: "موظف",
  citizen: "مواطن",
};

export const ROLE_BADGES = {
  admin: "bg-slate-900 text-slate-100 border-slate-700",
  formation_manager: "bg-indigo-100 text-indigo-800 border-indigo-300",
  minister_office: "bg-amber-100 text-amber-900 border-amber-400",
  employee: "bg-sky-100 text-sky-800 border-sky-300",
  citizen: "bg-slate-100 text-slate-700 border-slate-300",
};

export default api;
