import { useEffect, useState } from "react";
import api, { formatApiError, STATUS_LABELS, STATUS_BADGES, TYPE_BADGES } from "@/lib/api";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, Lock, FileText, Image as ImageIcon, Download, Building2, User, Calendar,
  MessageSquareReply, History, CheckCircle2, Gavel, Send,
} from "lucide-react";
import { toast } from "sonner";

// role: "formation_manager" | "minister_office"
export default function ComplaintProcess({ id, role, onClose, onUpdated }) {
  const [c, setC] = useState(null);
  const [loading, setLoading] = useState(true);
  const [response, setResponse] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [heads, setHeads] = useState([]);
  const [assignee, setAssignee] = useState("");

  useEffect(() => {
    if (role === "formation_manager") api.get("/section-heads").then((r) => setHeads(r.data)).catch(() => {});
  }, [role]);

  const load = () => {
    setLoading(true);
    api.get(`/complaints/${id}`).then((res) => {
      setC(res.data);
      setResponse(res.data.response || "");
      setStatus(res.data.status || "");
    }).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const openAttachment = async (path) => {
    try {
      const res = await api.get(`/files/${path}`, { responseType: "blob" });
      window.open(URL.createObjectURL(res.data), "_blank");
    } catch (e) { /* ignore */ }
  };

  const statusOptions = role === "minister_office"
    ? ["in_progress", "under_investigation", "closed", "rejected"]
    : ["in_progress", "closed", "rejected"];

  const doProcess = async (payload, successMsg) => {
    setSaving(true);
    try {
      const res = await api.put(`/complaints/${id}/process`, payload);
      setC(res.data);
      toast.success(successMsg);
      onUpdated && onUpdated();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const saveResponse = () => {
    if (!response.trim() && !note.trim() && !status) {
      toast.error("اكتب الرد أو حدد الحالة");
      return;
    }
    doProcess({ response: response.trim(), note: note.trim(), status: status || undefined }, "تم حفظ المعالجة");
    setNote("");
  };

  const closeComplaint = () => doProcess({ response: response.trim() || undefined, status: "closed", note: note.trim() || "تم إغلاق الشكوى" }, "تم إغلاق الشكوى");
  const referInvestigation = () => doProcess({ status: "under_investigation", note: note.trim() || "إحالة للتحقيق" }, "تمت الإحالة للتحقيق");

  const doTransfer = async () => {
    if (!assignee) { toast.error("اختر مدير القسم"); return; }
    setSaving(true);
    try {
      const res = await api.put(`/complaints/${id}/transfer`, { assignee_id: assignee });
      setC(res.data);
      toast.success("تم تحويل الشكوى إلى القسم");
      onUpdated && onUpdated();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const isClosed = c && (c.status === "closed" || c.status === "rejected");

  return (
    <Dialog open={true} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-2xl max-h-[92vh] overflow-y-auto" data-testid="complaint-process-modal">
        <DialogHeader>
          <DialogTitle className="text-right">معالجة الشكوى</DialogTitle>
          <DialogDescription className="text-right">مراجعة التفاصيل والمرفقات وكتابة الرد واتخاذ الإجراء</DialogDescription>
        </DialogHeader>

        {loading || !c ? (
          <div className="p-8 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm bg-slate-100 rounded px-2.5 py-1 text-slate-700" dir="ltr">{c.complaint_number}</span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${TYPE_BADGES[c.type_name] || "bg-slate-100"}`}>{c.type_name}</span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${STATUS_BADGES[c.status] || ""}`} data-testid="process-status-badge">{STATUS_LABELS[c.status] || c.status}</span>
              {c.is_confidential && <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200"><Lock className="w-3 h-3" /> سرية</span>}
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
                <div className="space-y-2">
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

            {/* Timeline */}
            {c.actions?.length > 0 && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5"><History className="w-3.5 h-3.5" /> سجل الإجراءات</p>
                <div className="space-y-2" data-testid="actions-timeline">
                  {c.actions.map((a, i) => (
                    <div key={i} className="border-r-2 border-amber-300 pr-3 py-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{a.by_name}</span>
                        {a.status && <span className={`px-2 py-0.5 rounded-full border ${STATUS_BADGES[a.status] || ""}`}>{STATUS_LABELS[a.status] || a.status}</span>}
                        <span>{new Date(a.at).toLocaleString("ar-EG")}</span>
                      </div>
                      {a.response && <p className="text-sm text-slate-700 mt-1">الرد: {a.response}</p>}
                      {a.note && <p className="text-xs text-slate-500 mt-0.5">{a.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action form */}
            {isClosed ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> تمت معالجة هذه الشكوى وإغلاقها.
                {c.response && <span className="text-emerald-700">— {c.response}</span>}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                <p className="font-semibold text-slate-800 text-sm flex items-center gap-2">
                  <MessageSquareReply className="w-4 h-4 text-amber-500" /> {role === "minister_office" ? "متابعة الوزير" : "الحل أو الرد المناسب"}
                </p>
                <div className="space-y-1.5">
                  <Label>{role === "minister_office" ? "ملاحظة / توجيه" : "نص الرد أو الحل"}</Label>
                  <Textarea data-testid="process-response-input" value={response} onChange={(e) => setResponse(e.target.value)} rows={3} placeholder="اكتب الرد أو الحل المناسب للشكوى..." />
                </div>
                {role === "formation_manager" && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 space-y-2" data-testid="transfer-section">
                    <Label className="flex items-center gap-1.5"><Send className="w-3.5 h-3.5 text-sky-500" /> تحويل الشكوى إلى مدير قسم لحلها</Label>
                    <div className="flex gap-2">
                      <Select value={assignee} onValueChange={setAssignee}>
                        <SelectTrigger data-testid="transfer-select" className="flex-1"><SelectValue placeholder={heads.length ? "اختر القسم" : "لا يوجد مدراء أقسام"} /></SelectTrigger>
                        <SelectContent>{heads.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button type="button" data-testid="transfer-btn" onClick={doTransfer} disabled={saving || !heads.length} variant="outline" className="border-sky-300 text-sky-700 hover:bg-sky-100">تحويل</Button>
                    </div>
                    {c.assigned_to_name && <p className="text-xs text-slate-500">محوّلة حالياً إلى: <span className="font-semibold text-slate-700">{c.assigned_to_name}</span></p>}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3 items-end">
                  <div className="space-y-1.5">
                    <Label>تحديث الحالة</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger data-testid="process-status-select"><SelectValue placeholder="اختر الحالة" /></SelectTrigger>
                      <SelectContent>
                        {statusOptions.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button data-testid="save-process-btn" onClick={saveResponse} disabled={saving} className="bg-[#0D2238] hover:bg-[#17375B]">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "حفظ المعالجة"}
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                  {role === "minister_office" && (
                    <Button variant="outline" data-testid="refer-investigation-btn" onClick={referInvestigation} disabled={saving} className="gap-2 border-orange-300 text-orange-700 hover:bg-orange-50">
                      <Gavel className="w-4 h-4" /> إحالة للتحقيق
                    </Button>
                  )}
                  <Button data-testid="close-complaint-btn" onClick={closeComplaint} disabled={saving} className="gap-2 bg-emerald-600 hover:bg-emerald-700">
                    <CheckCircle2 className="w-4 h-4" /> إغلاق الشكوى
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
