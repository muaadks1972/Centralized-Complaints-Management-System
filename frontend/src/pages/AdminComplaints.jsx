import { useEffect, useState } from "react";
import api, { STATUS_LABELS, STATUS_BADGES, TYPE_BADGES } from "@/lib/api";
import ComplaintDetail from "@/pages/ComplaintDetail";
import { Inbox, Loader2, Lock, Paperclip } from "lucide-react";

export default function AdminComplaints() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    api.get("/complaints").then((res) => setItems(res.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const filtered = filter === "all" ? items
    : filter === "confidential" ? items.filter((c) => c.is_confidential)
    : items.filter((c) => !c.is_confidential);

  return (
    <div className="animate-fade-up space-y-6" data-testid="admin-complaints-page">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Inbox className="w-7 h-7 text-[#0D2238]" /> الشكاوى الواردة
        </h1>
        <p className="text-slate-500 mt-1">جميع الشكاوى المسجلة في النظام. الشكاوى السرية موجهة إلى مكتب الوزير.</p>
      </div>

      <div className="flex gap-2">
        {[
          { k: "all", l: "الكل" },
          { k: "normal", l: "عادية" },
          { k: "confidential", l: "سرية" },
        ].map((t) => (
          <button key={t.k} data-testid={`filter-${t.k}`} onClick={() => setFilter(t.k)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${filter === t.k ? "bg-[#0D2238] text-white border-[#0D2238]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"}`}>
            {t.l}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400">لا توجد شكاوى.</div>
        ) : (
          <table className="w-full text-sm" data-testid="complaints-table">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="text-right font-medium px-5 py-3">رقم الشكوى</th>
                <th className="text-right font-medium px-5 py-3">النوع</th>
                <th className="text-right font-medium px-5 py-3">التشكيل</th>
                <th className="text-right font-medium px-5 py-3">مقدّم الشكوى</th>
                <th className="text-center font-medium px-5 py-3">سرية</th>
                <th className="text-center font-medium px-5 py-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} data-testid={`complaint-row-${c.id}`} onClick={() => setSelected(c.id)} className="hover:bg-slate-50/70 transition-colors cursor-pointer">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600" dir="ltr">{c.complaint_number}</td>
                  <td className="px-5 py-3.5"><span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${TYPE_BADGES[c.type_name] || "bg-slate-100"}`}>{c.type_name}</span></td>
                  <td className="px-5 py-3.5 text-slate-700">{c.formation_name}</td>
                  <td className="px-5 py-3.5 text-slate-600">{c.created_by_name}</td>
                  <td className="px-5 py-3.5 text-center">
                    {c.is_confidential ? <Lock className="w-4 h-4 text-amber-600 inline" /> : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-5 py-3.5 text-center"><span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_BADGES[c.status] || ""}`}>{STATUS_LABELS[c.status] || c.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && <ComplaintDetail id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
