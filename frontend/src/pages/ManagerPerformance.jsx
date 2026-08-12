import { useEffect, useState } from "react";
import api, { STATUS_LABELS, STATUS_BADGES } from "@/lib/api";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
} from "recharts";
import { Gauge, Loader2, CheckCircle2, Clock, Percent, Inbox, ListChecks } from "lucide-react";

const STATUS_COLORS = { new: "#3b82f6", in_progress: "#f59e0b", under_investigation: "#f97316", transferred: "#a855f7", closed: "#10b981", rejected: "#ef4444" };
const TYPE_COLORS = ["#0284c7", "#f59e0b", "#ef4444", "#10b981", "#a855f7", "#64748b"];

export default function ManagerPerformance() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/reports/my-performance").then((r) => setData(r.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-16 text-center text-slate-400"><Loader2 className="w-7 h-7 animate-spin mx-auto" /></div>;
  if (!data) return <div className="p-16 text-center text-slate-400">تعذّر تحميل الأداء.</div>;

  const avgLabel = data.avg_resolution_hours >= 24 ? `${(data.avg_resolution_hours / 24).toFixed(1)} يوم` : `${data.avg_resolution_hours} ساعة`;
  const cards = [
    { label: "إجمالي الشكاوى", value: data.total, icon: Inbox, color: "bg-slate-700" },
    { label: "شكاوى محلولة", value: data.resolved, icon: CheckCircle2, color: "bg-emerald-500" },
    { label: "نسبة الحل", value: `${data.resolution_rate}%`, icon: Percent, color: "bg-sky-500" },
    { label: "متوسط وقت المعالجة", value: avgLabel, icon: Clock, color: "bg-amber-500" },
  ];
  const statusData = data.by_status.map((s) => ({ name: STATUS_LABELS[s.key] || s.key, value: s.count, key: s.key }));

  return (
    <div className="animate-fade-up space-y-6" data-testid="manager-performance">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Gauge className="w-7 h-7 text-[#0D2238]" /> أداء التشكيل في حل الشكاوى
        </h1>
        <p className="text-slate-500 mt-1">مؤشرات الأداء (KPIs) لتشكيل: <span className="font-semibold text-slate-700">{data.formation_name}</span></p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} data-testid={`kpi-${c.label}`} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
            <div className={`w-11 h-11 rounded-lg ${c.color} flex items-center justify-center text-white`}><c.icon className="w-6 h-6" /></div>
            <div><p className="text-2xl font-extrabold text-slate-900">{c.value}</p><p className="text-xs text-slate-500">{c.label}</p></div>
          </div>
        ))}
      </div>

      {/* Resolution rate progress */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-slate-800">معدل الإنجاز الكلي</h3>
          <span className="text-sm font-bold text-emerald-600">{data.resolved} / {data.total} شكوى</span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-4 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-emerald-400 transition-all" style={{ width: `${data.resolution_rate}%` }} />
        </div>
        <p className="text-xs text-slate-400 mt-1">{data.resolution_rate}% من الشكاوى تمت معالجتها وإغلاقها.</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5" data-testid="mgr-chart-type">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><ListChecks className="w-4 h-4 text-sky-500" /> الشكاوى حسب النوع</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.by_type} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
              <XAxis dataKey="name" tick={{ fontSize: 12, fontFamily: "Cairo" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={{ fontFamily: "Cairo", direction: "rtl" }} />
              <Bar dataKey="count" name="عدد" radius={[6, 6, 0, 0]}>
                {data.by_type.map((e, i) => <Cell key={i} fill={TYPE_COLORS[i % TYPE_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5" data-testid="mgr-chart-status">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> توزيع الحالات</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label={{ fontFamily: "Cairo", fontSize: 12 }}>
                {statusData.map((e, i) => <Cell key={i} fill={STATUS_COLORS[e.key] || "#94a3b8"} />)}
              </Pie>
              <Tooltip contentStyle={{ fontFamily: "Cairo", direction: "rtl" }} />
              <Legend wrapperStyle={{ fontFamily: "Cairo", fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
