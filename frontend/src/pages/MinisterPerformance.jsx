import { useEffect, useState } from "react";
import api from "@/lib/api";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Building2, Loader2, CheckCircle2, Clock, Percent, Inbox } from "lucide-react";

export default function MinisterPerformance() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/reports/formation-performance").then((r) => setData(r.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-16 text-center text-slate-400"><Loader2 className="w-7 h-7 animate-spin mx-auto" /></div>;
  if (!data) return <div className="p-16 text-center text-slate-400">تعذّر تحميل الأداء.</div>;

  const o = data.overall;
  const avgLabel = o.avg_resolution_hours >= 24 ? `${(o.avg_resolution_hours / 24).toFixed(1)} يوم` : `${o.avg_resolution_hours} ساعة`;
  const cards = [
    { label: "إجمالي الشكاوى", value: o.total, icon: Inbox, color: "bg-slate-700" },
    { label: "محلولة", value: o.resolved, icon: CheckCircle2, color: "bg-emerald-500" },
    { label: "نسبة الحل العامة", value: `${o.resolution_rate}%`, icon: Percent, color: "bg-sky-500" },
    { label: "متوسط وقت المعالجة", value: avgLabel, icon: Clock, color: "bg-amber-500" },
  ];
  const chartData = data.formations.map((f) => ({ name: f.name.length > 14 ? f.name.slice(0, 14) + "…" : f.name, rate: f.resolution_rate }));

  return (
    <div className="animate-fade-up space-y-6" data-testid="minister-performance">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Building2 className="w-7 h-7 text-[#0D2238]" /> أداء التشكيلات في حل الشكاوى
        </h1>
        <p className="text-slate-500 mt-1">مقارنة أداء جميع التشكيلات وإحصائية كاملة لأعداد الشكاوى ونسب الحل.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} data-testid={`overall-kpi-${c.label}`} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
            <div className={`w-11 h-11 rounded-lg ${c.color} flex items-center justify-center text-white`}><c.icon className="w-6 h-6" /></div>
            <div><p className="text-2xl font-extrabold text-slate-900">{c.value}</p><p className="text-xs text-slate-500">{c.label}</p></div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5" data-testid="perf-chart">
        <h3 className="font-semibold text-slate-800 mb-4">نسبة الحل لكل تشكيل (%)</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
            <XAxis dataKey="name" tick={{ fontSize: 11, fontFamily: "Cairo" }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
            <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={{ fontFamily: "Cairo", direction: "rtl" }} formatter={(v) => [`${v}%`, "نسبة الحل"]} />
            <Bar dataKey="rate" name="نسبة الحل" radius={[6, 6, 0, 0]}>
              {chartData.map((e, i) => <Cell key={i} fill={e.rate >= 70 ? "#10b981" : e.rate >= 40 ? "#f59e0b" : "#ef4444"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100"><h3 className="font-semibold text-slate-800">جدول أداء التشكيلات</h3></div>
        <table className="w-full text-sm" data-testid="performance-table">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
            <tr>
              <th className="text-right font-medium px-5 py-3">التشكيل</th>
              <th className="text-center font-medium px-5 py-3">الإجمالي</th>
              <th className="text-center font-medium px-5 py-3">محلولة</th>
              <th className="text-center font-medium px-5 py-3">مفتوحة</th>
              <th className="text-center font-medium px-5 py-3">نسبة الحل</th>
              <th className="text-center font-medium px-5 py-3">متوسط الوقت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.formations.map((f) => (
              <tr key={f.id} data-testid={`perf-row-${f.id}`} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-5 py-3.5 font-semibold text-slate-800">{f.name}</td>
                <td className="px-5 py-3.5 text-center text-slate-700">{f.total}</td>
                <td className="px-5 py-3.5 text-center text-emerald-600 font-semibold">{f.resolved}</td>
                <td className="px-5 py-3.5 text-center text-amber-600 font-semibold">{f.open}</td>
                <td className="px-5 py-3.5 text-center">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${f.resolution_rate >= 70 ? "bg-emerald-100 text-emerald-700" : f.resolution_rate >= 40 ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>
                    {f.resolution_rate}%
                  </span>
                </td>
                <td className="px-5 py-3.5 text-center text-slate-500">{f.avg_resolution_hours >= 24 ? `${(f.avg_resolution_hours / 24).toFixed(1)} يوم` : `${f.avg_resolution_hours} س`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
