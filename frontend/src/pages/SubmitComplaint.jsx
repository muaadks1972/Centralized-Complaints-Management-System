import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiError, TYPE_BADGES } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { FilePlus2, Upload, X, Loader2, Lock, FileText, Image as ImageIcon, Send, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function SubmitComplaint() {
  const navigate = useNavigate();
  const fileRef = useRef();
  const [formations, setFormations] = useState([]);
  const [types, setTypes] = useState([]);
  const [formationId, setFormationId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [details, setDetails] = useState("");
  const [confidential, setConfidential] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    Promise.all([api.get("/formations"), api.get("/complaint-types")])
      .then(([f, t]) => { setFormations(f.data); setTypes(t.data); })
      .catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
  }, []);

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      try {
        const res = await api.post("/complaints/upload", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setAttachments((prev) => [...prev, res.data]);
      } catch (err) {
        toast.error(formatApiError(err.response?.data?.detail));
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const removeAttachment = (id) => setAttachments((prev) => prev.filter((a) => a.file_id !== id));

  const submit = async (e) => {
    e.preventDefault();
    if (!formationId || !typeId || !details.trim()) {
      toast.error("يرجى تعبئة التشكيل ونوع الشكوى والتفاصيل");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post("/complaints", {
        formation_id: formationId,
        type_id: typeId,
        details: details.trim(),
        is_confidential: confidential,
        attachments,
      });
      setSuccess(res.data);
      toast.success("تم تسجيل الشكوى بنجاح");
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="animate-fade-up max-w-xl mx-auto text-center bg-white rounded-2xl border border-slate-200 shadow-sm p-10" data-testid="submit-success">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-9 h-9 text-emerald-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">تم تسجيل شكواك بنجاح</h2>
        <p className="text-slate-500 mt-2">رقم الشكوى للمتابعة:</p>
        <p className="text-2xl font-extrabold text-[#0D2238] mt-1 font-mono" dir="ltr" data-testid="success-complaint-number">{success.complaint_number}</p>
        {success.is_confidential && (
          <p className="inline-flex items-center gap-1.5 mt-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-4 py-1.5">
            <Lock className="w-4 h-4" /> شكوى سرية - أُرسلت مباشرة إلى مكتب الوزير
          </p>
        )}
        <div className="flex gap-3 justify-center mt-8">
          <Button data-testid="new-complaint-btn" onClick={() => {
            setSuccess(null); setFormationId(""); setTypeId(""); setDetails(""); setConfidential(false); setAttachments([]);
          }} className="bg-[#0D2238] hover:bg-[#17375B]">تقديم شكوى أخرى</Button>
          <Button variant="outline" data-testid="go-my-complaints-btn" onClick={() => navigate("/my-complaints")}>عرض شكاواي</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up" data-testid="submit-complaint-page">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <FilePlus2 className="w-7 h-7 text-[#0D2238]" /> تقديم شكوى جديدة
        </h1>
        <p className="text-slate-500 mt-1">اختر التشكيل ونوع الشكوى، اكتب التفاصيل وأرفق المستندات، ثم أرسل.</p>
      </div>

      <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 lg:p-8 space-y-6">
        <div className="grid md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <Label>التشكيل الذي تنتمي إليه</Label>
            <Select value={formationId} onValueChange={setFormationId}>
              <SelectTrigger data-testid="complaint-formation-select"><SelectValue placeholder="اختر التشكيل" /></SelectTrigger>
              <SelectContent>
                {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>نوع الشكوى</Label>
            <Select value={typeId} onValueChange={setTypeId}>
              <SelectTrigger data-testid="complaint-type-select"><SelectValue placeholder="اختر النوع" /></SelectTrigger>
              <SelectContent>
                {types.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>تفاصيل الشكوى</Label>
          <Textarea data-testid="complaint-details-input" value={details} onChange={(e) => setDetails(e.target.value)} rows={6} placeholder="اكتب تفاصيل شكواك هنا بشكل واضح ودقيق..." />
        </div>

        {/* Attachments */}
        <div className="space-y-2">
          <Label>المرفقات (صور أو مستندات PDF)</Label>
          <input ref={fileRef} data-testid="complaint-file-input" type="file" accept="image/*,.pdf" multiple onChange={handleFiles} className="hidden" />
          <button type="button" data-testid="attach-file-btn" onClick={() => fileRef.current?.click()} disabled={uploading}
            className="w-full border-2 border-dashed border-slate-300 rounded-xl py-6 flex flex-col items-center justify-center gap-2 text-slate-500 hover:border-amber-400 hover:bg-amber-50/40 transition-colors">
            {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
            <span className="text-sm font-medium">{uploading ? "جاري الرفع..." : "اضغط لإرفاق الملفات"}</span>
            <span className="text-xs text-slate-400">PNG, JPG, PDF - حتى 10 ميغابايت للملف</span>
          </button>
          {attachments.length > 0 && (
            <div className="space-y-2 pt-2" data-testid="attachments-list">
              {attachments.map((a) => (
                <div key={a.file_id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2 overflow-hidden">
                    {a.content_type === "application/pdf" ? <FileText className="w-4 h-4 text-red-500 shrink-0" /> : <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />}
                    <span className="text-sm text-slate-700 truncate">{a.filename}</span>
                  </div>
                  <button type="button" data-testid={`remove-attachment-${a.file_id}`} onClick={() => removeAttachment(a.file_id)} className="text-slate-400 hover:text-red-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Confidential */}
        <div className={`flex items-center justify-between rounded-xl border p-4 transition-colors ${confidential ? "bg-amber-50 border-amber-300" : "bg-slate-50 border-slate-200"}`}>
          <div className="flex items-start gap-3">
            <Lock className={`w-5 h-5 mt-0.5 ${confidential ? "text-amber-600" : "text-slate-400"}`} />
            <div>
              <p className="font-semibold text-slate-800 text-sm">شكوى سرية</p>
              <p className="text-xs text-slate-500 mt-0.5">عند التفعيل تُرسل الشكوى مباشرةً إلى مكتب الوزير دون المرور بالتشكيل.</p>
            </div>
          </div>
          <Switch data-testid="complaint-confidential-switch" checked={confidential} onCheckedChange={setConfidential} />
        </div>

        <Button type="submit" data-testid="submit-complaint-btn" disabled={submitting || uploading} className="w-full h-12 bg-[#0D2238] hover:bg-[#17375B] text-base font-semibold gap-2">
          {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Send className="w-4 h-4" /> إرسال الشكوى</>}
        </Button>
      </form>
    </div>
  );
}
