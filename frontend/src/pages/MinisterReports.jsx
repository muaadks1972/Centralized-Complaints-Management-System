import { useEffect, useState } from "react";
import api, { STATUS_LABELS, TYPE_BADGES } from "@/lib/api";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
} from "recharts";
import { BarChart3, Loader2, FileCheck2, Clock, Percent, Inbox, Lock, TrendingUp } from "lucide-react";

const STATUS_COLORS = {
  new: "#3b82f6",
  in_progress: "#f59e0b",
  under_investigation: "#f97316",
  transferred: "#a855f7",
  closed: "#10b981",
  rejected: "#ef4444",
};
const TYPE_COLORS = ["#0284c7", "#f59e0b", "#ef4444", "#10b981", "#a855f7", "#64748b"];

export default function MinisterReports() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/reports/overview").then((res) => setData(res.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-16 text-center text-slate-400"><Loader2 className="w-7 h-7 animate-spin mx-auto" /></div>;
  if (!data) return <div className="p-16 text-center text-slate-400">تعذّر تحميل التقرير.</div>;

  const avgLabel = data.avg_resolution_hours >= 24
    ? `${(data.avg_resolution_hours / 24).toFixed(1)} يوم`
    : `${data.avg_resolution_hours} ساعة`;

  const cards = [
    { label: "إجمالي الشكاوى", value: data.total, icon: Inbox, color: "bg-slate-700" },
    { label: "نسبة الحل", value: `${data.resolution_rate}%`, icon: Percent, color: "bg-emerald-500" },
    { label: "متوسط وقت المعالجة", value: avgLabel, icon: Clock, color: "bg-amber-500" },
    { label: "شكاوى سرية", value: data.confidential, icon: Lock, color: "bg-orange-500" },
  ];

  const statusData = data.by_status.map((s) => ({ name: STATUS_LABELS[s.key] || s.key, value: s.count, key: s.key }));

  return (
    <div className="animate-fade-up space-y-6" data-testid="minister-reports">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-7 h-7 text-[#0D2238]" /> التقارير الدورية
          </h1>
          <p className="text-slate-500 mt-1">نظرة تحليلية شاملة على الشكاوى وأداء المعالجة عبر النظام.</p>
        </div>
        <p className="text-xs text-slate-400">تاريخ التقرير: {new Date(data.generated_at).toLocaleString("ar-EG")}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} data-testid={`report-card-${c.label}`} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
            <div className={`w-11 h-11 rounded-lg ${c.color} flex items-center justify-center text-white`}><c.icon className="w-6 h-6" /></div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900">{c.value}</p>
              <p className="text-xs text-slate-500">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* By type */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5" data-testid="chart-by-type">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-sky-500" /> عدد الشكاوى حسب النوع</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.by_type} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
              <XAxis dataKey="name" tick={{ fontSize: 12, fontFamily: "Cairo" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={{ fontFamily: "Cairo", direction: "rtl" }} />
              <Bar dataKey="count" name="عدد الشكاوى" radius={[6, 6, 0, 0]}>
                {data.by_type.map((e, i) => <Cell key={i} fill={TYPE_COLORS[i % TYPE_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Status breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5" data-testid="chart-by-status">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><FileCheck2 className="w-4 h-4 text-emerald-500" /> توزيع الشكاوى حسب الحالة</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={{ fontFamily: "Cairo", fontSize: 12 }}>
                {statusData.map((e, i) => <Cell key={i} fill={STATUS_COLORS[e.key] || "#94a3b8"} />)}
              </Pie>
              <Tooltip contentStyle={{ fontFamily: "Cairo", direction: "rtl" }} />
              <Legend wrapperStyle={{ fontFamily: "Cairo", fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top formations */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5" data-testid="chart-by-formation">
        <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Inbox className="w-4 h-4 text-amber-500" /> أكثر التشكيلات استقبالاً للشكاوى</h3>
        {data.by_formation.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">لا توجد بيانات.</p>
        ) : (
          <div className="space-y-3">
            {data.by_formation.map((f, i) => {
              const max = data.by_formation[0].count || 1;
              const pct = Math.round((f.count / max) * 100);
              return (
                <div key={i} data-testid={`formation-bar-${i}`} className="flex items-center gap-3">
                  <span className="text-sm text-slate-700 w-48 truncate shrink-0">{f.name}</span>
                  <div className="flex-1 bg-slate-100 rounded-full h-6 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-l from-[#0D2238] to-[#17375B] flex items-center justify-start px-2 transition-all" style={{ width: `${pct}%` }}>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-slate-800 w-8 text-left">{f.count}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
