import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiError, STATUS_LABELS, STATUS_BADGES, TYPE_BADGES } from "@/lib/api";
import { Button } from "@/components/ui/button";
import ComplaintDetail from "@/pages/ComplaintDetail";
import { ClipboardList, Loader2, Lock, Paperclip, FilePlus2 } from "lucide-react";

export default function MyComplaints() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = () => {
    setLoading(true);
    api.get("/complaints").then((res) => setItems(res.data)).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="animate-fade-up" data-testid="my-complaints-page">
      <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-7 h-7 text-[#0D2238]" /> شكاواي
          </h1>
          <p className="text-slate-500 mt-1">قائمة الشكاوى التي قمت بتقديمها وحالتها.</p>
        </div>
        <Button data-testid="new-complaint-nav-btn" onClick={() => navigate("/")} className="bg-[#0D2238] hover:bg-[#17375B] gap-2">
          <FilePlus2 className="w-4 h-4" /> تقديم شكوى جديدة
        </Button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
          لم تقم بتقديم أي شكوى بعد.
        </div>
      ) : (
        <div className="space-y-3" data-testid="my-complaints-list">
          {items.map((c) => (
            <button key={c.id} data-testid={`complaint-card-${c.id}`} onClick={() => setSelected(c.id)}
              className="w-full text-right bg-white rounded-xl border border-slate-200 shadow-sm p-4 hover:shadow-md hover:border-amber-300 transition-all flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs bg-slate-100 rounded px-2 py-0.5 text-slate-600" dir="ltr">{c.complaint_number}</span>
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${TYPE_BADGES[c.type_name] || "bg-slate-100 text-slate-700"}`}>{c.type_name}</span>
                  {c.is_confidential && <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200"><Lock className="w-3 h-3" /> سرية</span>}
                </div>
                <p className="text-sm text-slate-700 mt-2 truncate">{c.details}</p>
                <p className="text-xs text-slate-400 mt-1">{c.formation_name}</p>
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_BADGES[c.status] || ""}`}>{STATUS_LABELS[c.status] || c.status}</span>
                {c.attachments?.length > 0 && <span className="inline-flex items-center gap-1 text-xs text-slate-400"><Paperclip className="w-3 h-3" /> {c.attachments.length}</span>}
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && <ComplaintDetail id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
