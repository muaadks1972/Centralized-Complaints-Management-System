import { useEffect, useState, useMemo } from "react";
import api, { STATUS_LABELS, STATUS_BADGES, TYPE_BADGES } from "@/lib/api";
import ComplaintProcess from "@/pages/ComplaintProcess";
import { Loader2, Lock, Paperclip, ShieldAlert, Inbox, Gavel, CheckCircle2 } from "lucide-react";

export default function MinisterDashboard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("confidential");

  const load = () => {
    setLoading(true);
    api.get("/complaints").then((res) => setItems(res.data)).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const stats = useMemo(() => ({
    confidential: items.filter((c) => c.is_confidential).length,
    investigation: items.filter((c) => c.status === "under_investigation").length,
    total: items.length,
    closed: items.filter((c) => c.status === "closed" || c.status === "rejected").length,
  }), [items]);

  const filtered = tab === "confidential" ? items.filter((c) => c.is_confidential)
    : tab === "investigation" ? items.filter((c) => c.status === "under_investigation")
    : items;

  const cards = [
    { label: "شكاوى سرية", value: stats.confidential, icon: Lock, color: "bg-amber-500" },
    { label: "قيد التحقيق", value: stats.investigation, icon: Gavel, color: "bg-orange-500" },
    { label: "إجمالي الشكاوى", value: stats.total, icon: Inbox, color: "bg-slate-700" },
    { label: "مغلقة", value: stats.closed, icon: CheckCircle2, color: "bg-emerald-500" },
  ];

  return (
    <div className="animate-fade-up space-y-6" data-testid="minister-dashboard">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-7 h-7 text-[#0D2238]" /> مكتب الوزير
        </h1>
        <p className="text-slate-500 mt-1">الشكاوى السرية تصل مباشرةً وبسرية تامة. يمكنك متابعتها بنفسك أو إحالتها للتحقيق.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex items-center gap-3">
            <div className={`w-11 h-11 rounded-lg ${c.color} flex items-center justify-center text-white`}><c.icon className="w-6 h-6" /></div>
            <div>
              <p className="text-2xl font-extrabold text-slate-900">{c.value}</p>
              <p className="text-xs text-slate-500">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 flex-wrap">
        {[{ k: "confidential", l: "سرية" }, { k: "investigation", l: "قيد التحقيق" }, { k: "all", l: "الكل" }].map((t) => (
          <button key={t.k} data-testid={`minister-tab-${t.k}`} onClick={() => setTab(t.k)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${tab === t.k ? "bg-[#0D2238] text-white border-[#0D2238]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"}`}>
            {t.l}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400">لا توجد شكاوى في هذه القائمة.</div>
        ) : (
          <table className="w-full text-sm" data-testid="minister-complaints-table">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="text-right font-medium px-5 py-3">رقم الشكوى</th>
                <th className="text-right font-medium px-5 py-3">النوع</th>
                <th className="text-right font-medium px-5 py-3">التشكيل</th>
                <th className="text-center font-medium px-5 py-3">سرية</th>
                <th className="text-center font-medium px-5 py-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} data-testid={`minister-complaint-row-${c.id}`} onClick={() => setSelected(c.id)} className="hover:bg-slate-50/70 cursor-pointer transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600" dir="ltr">{c.complaint_number}</td>
                  <td className="px-5 py-3.5"><span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${TYPE_BADGES[c.type_name] || "bg-slate-100"}`}>{c.type_name}</span></td>
                  <td className="px-5 py-3.5 text-slate-700">{c.formation_name} {c.attachments?.length > 0 && <Paperclip className="w-3 h-3 inline text-slate-400" />}</td>
                  <td className="px-5 py-3.5 text-center">{c.is_confidential ? <Lock className="w-4 h-4 text-amber-600 inline" /> : <span className="text-slate-300">—</span>}</td>
                  <td className="px-5 py-3.5 text-center"><span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_BADGES[c.status] || ""}`}>{STATUS_LABELS[c.status] || c.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && <ComplaintProcess id={selected} role="minister_office" onClose={() => setSelected(null)} onUpdated={load} />}
    </div>
  );
}
