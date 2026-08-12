import { useEffect, useState } from "react";
import api, { formatApiError, STATUS_LABELS, STATUS_BADGES, TYPE_BADGES } from "@/lib/api";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Loader2, Lock, FileText, Image as ImageIcon, Download, Building2, User, Calendar } from "lucide-react";

export default function ComplaintDetail({ id, onClose }) {
  const [c, setC] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/complaints/${id}`).then((res) => setC(res.data)).catch(() => {}).finally(() => setLoading(false));
  }, [id]);

  const openAttachment = async (path) => {
    try {
      const res = await api.get(`/files/${path}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank");
    } catch (e) {
      // ignore
    }
  };

  return (
    <Dialog open={true} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="complaint-detail-modal">
        <DialogHeader>
          <DialogTitle className="text-right">تفاصيل الشكوى</DialogTitle>
          <DialogDescription className="text-right">عرض بيانات الشكوى ومرفقاتها</DialogDescription>
        </DialogHeader>
        {loading || !c ? (
          <div className="p-8 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm bg-slate-100 rounded px-2.5 py-1 text-slate-700" dir="ltr">{c.complaint_number}</span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${TYPE_BADGES[c.type_name] || "bg-slate-100"}`}>{c.type_name}</span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_BADGES[c.status] || ""}`}>{STATUS_LABELS[c.status] || c.status}</span>
              {c.is_confidential && <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200"><Lock className="w-3 h-3" /> سرية → مكتب الوزير</span>}
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-sm">
              <div className="flex items-center gap-2 text-slate-600"><Building2 className="w-4 h-4 text-slate-400" /> {c.formation_name}</div>
              <div className="flex items-center gap-2 text-slate-600"><User className="w-4 h-4 text-slate-400" /> {c.created_by_name}</div>
              <div className="flex items-center gap-2 text-slate-600"><Calendar className="w-4 h-4 text-slate-400" /> {new Date(c.created_at).toLocaleDateString("ar-EG")}</div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">تفاصيل الشكوى</p>
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4 whitespace-pre-wrap">{c.details}</p>
            </div>

            {c.attachments?.length > 0 && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">المرفقات ({c.attachments.length})</p>
                <div className="space-y-2" data-testid="detail-attachments">
                  {c.attachments.map((a) => (
                    <button key={a.file_id} data-testid={`view-attachment-${a.file_id}`} onClick={() => openAttachment(a.path)}
                      className="w-full flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2.5 hover:border-amber-300 hover:bg-amber-50/40 transition-colors">
                      <div className="flex items-center gap-2 overflow-hidden">
                        {a.content_type === "application/pdf" ? <FileText className="w-4 h-4 text-red-500 shrink-0" /> : <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />}
                        <span className="text-sm text-slate-700 truncate">{a.filename}</span>
                      </div>
                      <Download className="w-4 h-4 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
