import { useEffect, useState } from "react";
import api, { formatApiError, ROLE_LABELS, ROLE_BADGES } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { Users as UsersIcon, Plus, Pencil, Trash2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const assignableRoles = ["employee", "formation_manager", "minister_office"];
const empty = { name: "", email: "", password: "", role: "employee", formation_id: "none", phone: "" };

const permissionsMatrix = [
  { role: "موظف", perms: ["استلام الشكاوى", "إضافة ملاحظات وإجراءات", "رفع المستندات والوثائق"] },
  { role: "مدير تشكيل", perms: ["إدارة شكاوى التشكيل", "تحويل الشكوى للموظفين", "الموافقة على الإغلاق أو الرفض", "إخراج التقارير"] },
  { role: "مكتب الوزير", perms: ["الاطلاع الشامل على الشكاوى", "التدخل السريع والتحويل المباشر", "إصدار التوجيهات الوزارية", "تقييم أداء التشكيلات"] },
];

export default function Users() {
  const [items, setItems] = useState([]);
  const [formations, setFormations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [u, f] = await Promise.all([api.get("/users"), api.get("/formations")]);
      setItems(u.data);
      setFormations(f.data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (it) => {
    setEditing(it);
    setForm({ name: it.name, email: it.email, password: "", role: it.role, formation_id: it.formation_id || "none", phone: it.phone || "" });
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = { ...form, formation_id: form.formation_id === "none" ? null : form.formation_id };
    if (editing && !payload.password) delete payload.password;
    try {
      if (editing) { await api.put(`/users/${editing.id}`, payload); toast.success("تم تحديث المستخدم"); }
      else { await api.post("/users", payload); toast.success("تمت إضافة المستخدم"); }
      setOpen(false); load();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally { setSaving(false); }
  };

  const toggleActive = async (it) => {
    try { await api.put(`/users/${it.id}`, { active: !it.active }); load(); }
    catch (err) { toast.error(formatApiError(err.response?.data?.detail)); }
  };

  const confirmDelete = async () => {
    try { await api.delete(`/users/${deleteId}`); toast.success("تم حذف المستخدم"); load(); }
    catch (err) { toast.error(formatApiError(err.response?.data?.detail)); }
    finally { setDeleteId(null); }
  };

  return (
    <div className="space-y-6 animate-fade-up" data-testid="users-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <UsersIcon className="w-7 h-7 text-[#0D2238]" /> المستخدمون والصلاحيات
          </h1>
          <p className="text-slate-500 mt-1">إضافة المستخدمين وتحديد أدوارهم: موظف، مدير تشكيل، مكتب الوزير.</p>
        </div>
        <Button data-testid="add-user-btn" onClick={openCreate} className="bg-[#0D2238] hover:bg-[#17375B] gap-2">
          <Plus className="w-4 h-4" /> إضافة مستخدم جديد
        </Button>
      </div>

      {/* Permissions reference */}
      <div className="grid gap-4 md:grid-cols-3">
        {permissionsMatrix.map((p) => (
          <div key={p.role} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-amber-500" />
              <h4 className="font-bold text-slate-800">{p.role}</h4>
            </div>
            <ul className="space-y-1.5">
              {p.perms.map((x) => (
                <li key={x} className="text-xs text-slate-600 flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" /> {x}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : (
          <table className="w-full text-sm" data-testid="users-table">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="text-right font-medium px-5 py-3">الاسم</th>
                <th className="text-right font-medium px-5 py-3">البريد الإلكتروني</th>
                <th className="text-right font-medium px-5 py-3">الدور</th>
                <th className="text-right font-medium px-5 py-3">التشكيل</th>
                <th className="text-center font-medium px-5 py-3">مفعّل</th>
                <th className="text-center font-medium px-5 py-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50/70 transition-colors" data-testid={`user-row-${it.id}`}>
                  <td className="px-5 py-3.5 font-semibold text-slate-800">{it.name}</td>
                  <td className="px-5 py-3.5 text-slate-500" dir="ltr">{it.email}</td>
                  <td className="px-5 py-3.5">
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${ROLE_BADGES[it.role]}`}>{ROLE_LABELS[it.role]}</span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{it.formation_name || <span className="text-slate-400">—</span>}</td>
                  <td className="px-5 py-3.5 text-center">
                    <Switch data-testid={`toggle-user-${it.id}`} checked={it.active} disabled={it.role === "admin"} onCheckedChange={() => toggleActive(it)} />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-center gap-1">
                      <Button data-testid={`edit-user-${it.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-[#0D2238]" onClick={() => openEdit(it)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      {it.role !== "admin" && (
                        <Button data-testid={`delete-user-${it.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-red-600" onClick={() => setDeleteId(it.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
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
          <DialogHeader><DialogTitle className="text-right">{editing ? "تعديل المستخدم" : "إضافة مستخدم جديد"}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>الاسم الكامل</Label>
                <Input data-testid="user-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>رقم الهاتف</Label>
                <Input data-testid="user-phone-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" className="text-left" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>البريد الإلكتروني</Label>
              <Input data-testid="user-email-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required dir="ltr" className="text-left" />
            </div>
            <div className="space-y-1.5">
              <Label>كلمة المرور {editing && <span className="text-xs text-slate-400">(اتركها فارغة لعدم التغيير)</span>}</Label>
              <Input data-testid="user-password-input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editing} dir="ltr" className="text-left" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>الدور</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })} disabled={editing?.role === "admin"}>
                  <SelectTrigger data-testid="user-role-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {assignableRoles.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
                    {editing?.role === "admin" && <SelectItem value="admin">{ROLE_LABELS.admin}</SelectItem>}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>التشكيل</Label>
                <Select value={form.formation_id} onValueChange={(v) => setForm({ ...form, formation_id: v })}>
                  <SelectTrigger data-testid="user-formation-select"><SelectValue placeholder="اختر" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون تشكيل</SelectItem>
                    {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
              <Button type="submit" data-testid="save-user-btn" disabled={saving} className="bg-[#0D2238] hover:bg-[#17375B]">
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
            <AlertDialogDescription className="text-right">هل أنت متأكد من حذف هذا المستخدم؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction data-testid="confirm-delete-user" onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
