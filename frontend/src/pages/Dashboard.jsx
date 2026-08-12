import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { Building2, ListChecks, Users, UserCog, ArrowLeft } from "lucide-react";

const cards = [
  { key: "formations", label: "إجمالي التشكيلات", icon: Building2, color: "bg-sky-500", to: "/formations", desc: "الشركات العامة والمديريات" },
  { key: "complaint_types", label: "أنواع الشكاوى المعتمدة", icon: ListChecks, color: "bg-amber-500", to: "/complaint-types", desc: "التصنيفات المتاحة للشكاوى" },
  { key: "users", label: "المستخدمون والمسؤولون", icon: Users, color: "bg-indigo-500", to: "/users", desc: "مدراء، موظفون، ومكتب الوزير" },
  { key: "managers", label: "مدراء التشكيلات", icon: UserCog, color: "bg-emerald-500", to: "/users", desc: "المسؤولون عن التشكيلات" },
];

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/admin/stats").then((res) => setStats(res.data)).catch(() => {});
  }, []);

  return (
    <div className="space-y-8 animate-fade-up" data-testid="dashboard-page">
      <div>
        <div className="inline-flex items-center gap-2 bg-amber-100 text-amber-800 border border-amber-200 rounded-full px-3 py-1 text-xs font-medium mb-3">
          المرحلة الأولى: إعداد النظام
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">لوحة التحكم وإعدادات النظام</h1>
        <p className="text-slate-500 mt-1">نظرة عامة على إعدادات نظام الشكاوي المركزي لوزارة النقل العراقية.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((c, i) => (
          <button
            key={c.key}
            data-testid={`stat-card-${c.key}`}
            onClick={() => navigate(c.to)}
            style={{ animationDelay: `${i * 70}ms` }}
            className="animate-fade-up text-right bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all group"
          >
            <div className="flex items-start justify-between">
              <div className={`w-11 h-11 rounded-lg ${c.color} flex items-center justify-center text-white shadow`}>
                <c.icon className="w-6 h-6" />
              </div>
              <ArrowLeft className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-4">
              {stats ? stats[c.key] ?? 0 : "—"}
            </p>
            <p className="text-sm font-semibold text-slate-700 mt-1">{c.label}</p>
            <p className="text-xs text-slate-400 mt-0.5">{c.desc}</p>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">خطوات إعداد النظام</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { t: "١. إنشاء التشكيلات", d: "أضف التشكيلات التابعة للوزارة وعيّن المدير المسؤول عن كل تشكيل.", to: "/formations" },
            { t: "٢. تحديد أنواع الشكاوى", d: "اضبط التصنيفات المتاحة وزمن الاستجابة المستهدف لكل نوع.", to: "/complaint-types" },
            { t: "٣. ضبط الصلاحيات", d: "أنشئ المستخدمين وحدد أدوارهم: موظف، مدير تشكيل، مكتب الوزير.", to: "/users" },
          ].map((s) => (
            <button
              key={s.t}
              onClick={() => navigate(s.to)}
              className="text-right rounded-lg border border-slate-200 p-4 hover:border-amber-400 hover:bg-amber-50/40 transition-colors"
            >
              <p className="font-semibold text-slate-800">{s.t}</p>
              <p className="text-sm text-slate-500 mt-1 leading-relaxed">{s.d}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
