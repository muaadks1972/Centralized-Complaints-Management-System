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
import { Building2, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

const empty = { name: "", code: "", description: "", email: "", manager_id: "none" };

export default function Formations() {
  const [items, setItems] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [f, u] = await Promise.all([api.get("/formations"), api.get("/users")]);
      setItems(f.data);
      setManagers(u.data.filter((x) => x.role === "formation_manager"));
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (item) => {
    setEditing(item);
    setForm({
      name: item.name, code: item.code, description: item.description || "",
      email: item.email || "", manager_id: item.manager_id || "none",
    });
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = { ...form, manager_id: form.manager_id === "none" ? null : form.manager_id };
    try {
      if (editing) {
        await api.put(`/formations/${editing.id}`, payload);
        toast.success("تم تحديث التشكيل");
      } else {
        await api.post("/formations", payload);
        toast.success("تمت إضافة التشكيل");
      }
      setOpen(false);
      load();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    try {
      await api.delete(`/formations/${deleteId}`);
      toast.success("تم حذف التشكيل");
      load();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up" data-testid="formations-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Building2 className="w-7 h-7 text-[#0D2238]" /> إدارة التشكيلات
          </h1>
          <p className="text-slate-500 mt-1">إنشاء وتعديل التشكيلات وتعيين المدير المسؤول عن كل تشكيل.</p>
        </div>
        <Button data-testid="add-formation-btn" onClick={openCreate} className="bg-[#0D2238] hover:bg-[#17375B] gap-2">
          <Plus className="w-4 h-4" /> إضافة تشكيل جديد
        </Button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-slate-400">لا توجد تشكيلات بعد. ابدأ بإضافة تشكيل جديد.</div>
        ) : (
          <table className="w-full text-sm" data-testid="formations-table">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="text-right font-medium px-5 py-3">اسم التشكيل</th>
                <th className="text-right font-medium px-5 py-3">الرمز</th>
                <th className="text-right font-medium px-5 py-3">المدير المسؤول</th>
                <th className="text-right font-medium px-5 py-3">البريد الرسمي</th>
                <th className="text-center font-medium px-5 py-3">الحالة</th>
                <th className="text-center font-medium px-5 py-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50/70 transition-colors" data-testid={`formation-row-${it.id}`}>
                  <td className="px-5 py-3.5 font-semibold text-slate-800">{it.name}</td>
                  <td className="px-5 py-3.5"><span className="font-mono text-xs bg-slate-100 rounded px-2 py-1" dir="ltr">{it.code}</span></td>
                  <td className="px-5 py-3.5 text-slate-600">{it.manager_name || <span className="text-slate-400">غير معيّن</span>}</td>
                  <td className="px-5 py-3.5 text-slate-500" dir="ltr">{it.email || "—"}</td>
                  <td className="px-5 py-3.5 text-center">
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${it.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500"}`}>
                      {it.active ? "مفعّل" : "موقوف"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-center gap-1">
                      <Button data-testid={`edit-formation-${it.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-[#0D2238]" onClick={() => openEdit(it)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button data-testid={`delete-formation-${it.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-red-600" onClick={() => setDeleteId(it.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-right">{editing ? "تعديل التشكيل" : "إضافة تشكيل جديد"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>اسم التشكيل</Label>
              <Input data-testid="formation-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="الشركة العامة لسكك الحديد" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>الرمز</Label>
                <Input data-testid="formation-code-input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required dir="ltr" className="text-left" placeholder="TRR-01" />
              </div>
              <div className="space-y-1.5">
                <Label>البريد الرسمي</Label>
                <Input data-testid="formation-email-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} dir="ltr" className="text-left" placeholder="unit@motrans.gov.iq" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>المدير المسؤول</Label>
              <Select value={form.manager_id} onValueChange={(v) => setForm({ ...form, manager_id: v })}>
                <SelectTrigger data-testid="formation-manager-select"><SelectValue placeholder="اختر المدير" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">غير معيّن</SelectItem>
                  {managers.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {managers.length === 0 && <p className="text-xs text-amber-600">لا يوجد مدراء تشكيلات بعد. أضفهم من صفحة المستخدمين.</p>}
            </div>
            <div className="space-y-1.5">
              <Label>الوصف</Label>
              <Textarea data-testid="formation-description-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
              <Button type="submit" data-testid="save-formation-btn" disabled={saving} className="bg-[#0D2238] hover:bg-[#17375B]">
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
            <AlertDialogDescription className="text-right">هل أنت متأكد من حذف هذا التشكيل؟ لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction data-testid="confirm-delete-formation" onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
