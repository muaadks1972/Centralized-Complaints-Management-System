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
  section_head: "مدير قسم",
};

export const ROLE_BADGES = {
  admin: "bg-slate-900 text-slate-100 border-slate-700",
  formation_manager: "bg-indigo-100 text-indigo-800 border-indigo-300",
  minister_office: "bg-amber-100 text-amber-900 border-amber-400",
  employee: "bg-sky-100 text-sky-800 border-sky-300",
  citizen: "bg-slate-100 text-slate-700 border-slate-300",
  section_head: "bg-teal-100 text-teal-800 border-teal-300",
};

export const STATUS_LABELS = {
  new: "جديدة",
  in_progress: "قيد المعالجة",
  under_investigation: "قيد التحقيق",
  transferred: "محوّلة",
  closed: "مغلقة",
  rejected: "مرفوضة",
};

export const STATUS_BADGES = {
  new: "bg-blue-100 text-blue-800 border-blue-200",
  in_progress: "bg-amber-100 text-amber-800 border-amber-200",
  under_investigation: "bg-orange-100 text-orange-800 border-orange-200",
  transferred: "bg-purple-100 text-purple-800 border-purple-200",
  closed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  rejected: "bg-red-100 text-red-800 border-red-200",
};

export const TYPE_BADGES = {
  "إدارية": "bg-blue-100 text-blue-800 border-blue-200",
  "ظلم": "bg-amber-100 text-amber-800 border-amber-200",
  "فساد": "bg-red-100 text-red-800 border-red-200",
  "خدمات": "bg-emerald-100 text-emerald-800 border-emerald-200",
  "أخرى": "bg-purple-100 text-purple-800 border-purple-200",
};

export default api;
