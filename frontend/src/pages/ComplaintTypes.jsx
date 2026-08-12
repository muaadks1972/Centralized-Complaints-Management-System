import { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ListChecks, Plus, Pencil, Trash2, Loader2, Clock } from "lucide-react";
import { toast } from "sonner";

const priorities = ["عاجلة جداً", "عالية", "متوسطة", "اعتيادية", "منخفضة"];
const priorityColor = {
  "عاجلة جداً": "bg-red-100 text-red-800 border-red-200",
  "عالية": "bg-amber-100 text-amber-800 border-amber-200",
  "متوسطة": "bg-blue-100 text-blue-800 border-blue-200",
  "اعتيادية": "bg-emerald-100 text-emerald-800 border-emerald-200",
  "منخفضة": "bg-slate-100 text-slate-700 border-slate-200",
};
const empty = { name: "", description: "", sla_days: 5, priority: "متوسطة" };

export default function ComplaintTypes() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/complaint-types");
      setItems(res.data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (it) => {
    setEditing(it);
    setForm({ name: it.name, description: it.description || "", sla_days: it.sla_days, priority: it.priority });
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = { ...form, sla_days: Number(form.sla_days) };
    try {
      if (editing) { await api.put(`/complaint-types/${editing.id}`, payload); toast.success("تم تحديث النوع"); }
      else { await api.post("/complaint-types", payload); toast.success("تمت إضافة النوع"); }
      setOpen(false); load();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally { setSaving(false); }
  };

  const confirmDelete = async () => {
    try { await api.delete(`/complaint-types/${deleteId}`); toast.success("تم حذف النوع"); load(); }
    catch (err) { toast.error(formatApiError(err.response?.data?.detail)); }
    finally { setDeleteId(null); }
  };

  return (
    <div className="space-y-6 animate-fade-up" data-testid="complaint-types-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <ListChecks className="w-7 h-7 text-[#0D2238]" /> أنواع الشكاوى المتاحة
          </h1>
          <p className="text-slate-500 mt-1">تحديد التصنيفات المتاحة للشكاوى وزمن الاستجابة المستهدف (SLA).</p>
        </div>
        <Button data-testid="add-type-btn" onClick={openCreate} className="bg-[#0D2238] hover:bg-[#17375B] gap-2">
          <Plus className="w-4 h-4" /> إضافة نوع جديد
        </Button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="complaint-types-grid">
          {items.map((it) => (
            <div key={it.id} data-testid={`type-card-${it.id}`} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col hover:shadow-md transition-all">
              <div className="flex items-start justify-between">
                <h3 className="text-lg font-bold text-slate-900">{it.name}</h3>
                <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${priorityColor[it.priority] || "bg-slate-100 text-slate-700"}`}>
                  {it.priority}
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed flex-1">{it.description}</p>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                  <Clock className="w-3.5 h-3.5 text-amber-500" /> زمن الاستجابة: {it.sla_days} أيام
                </span>
                <div className="flex gap-1">
                  <Button data-testid={`edit-type-${it.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-[#0D2238]" onClick={() => openEdit(it)}>
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button data-testid={`delete-type-${it.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-red-600" onClick={() => setDeleteId(it.id)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader><DialogTitle className="text-right">{editing ? "تعديل النوع" : "إضافة نوع جديد"}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>اسم النوع</Label>
              <Input data-testid="type-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="إدارية" />
            </div>
            <div className="space-y-1.5">
              <Label>الوصف</Label>
              <Textarea data-testid="type-description-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>زمن الاستجابة (أيام)</Label>
                <Input data-testid="type-sla-input" type="number" min="1" value={form.sla_days} onChange={(e) => setForm({ ...form, sla_days: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>الأولوية</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger data-testid="type-priority-select"><SelectValue /></SelectTrigger>
                  <SelectContent>{priorities.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
              <Button type="submit" data-testid="save-type-btn" disabled={saving} className="bg-[#0D2238] hover:bg-[#17375B]">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "حفظ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">تأكيد الحذف</AlertDialogTitle>
            <AlertDialogDescription className="text-right">هل أنت متأكد من حذف نوع الشكوى هذا؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction data-testid="confirm-delete-type" onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
