import { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { UsersRound, Plus, Trash2, Loader2, UserCog, KeyRound } from "lucide-react";
import { toast } from "sonner";

const empty = { name: "", username: "", password: "", phone: "" };

export default function SectionHeads() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const load = () => {
    setLoading(true);
    api.get("/section-heads").then((r) => setItems(r.data)).catch((e) => toast.error(formatApiError(e.response?.data?.detail))).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post("/section-heads", form);
      toast.success("تم إنشاء حساب مدير القسم");
      setForm(empty);
      load();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    try {
      await api.delete(`/section-heads/${deleteId}`);
      toast.success("تم حذف الحساب");
      load();
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="animate-fade-up space-y-6" data-testid="section-heads-page">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <UsersRound className="w-7 h-7 text-[#0D2238]" /> أقسام التشكيل
        </h1>
        <p className="text-slate-500 mt-1">أنشئ حسابات مدراء الأقسام في تشكيلك لتحوّل إليهم الشكاوى لحلّها.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Create form */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 h-fit">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Plus className="w-4 h-4 text-amber-500" /> إنشاء حساب مدير قسم</h3>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <Label>الاسم الكامل</Label>
              <Input data-testid="sh-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="اسم مدير القسم" />
            </div>
            <div className="space-y-1.5">
              <Label>اسم المستخدم</Label>
              <Input data-testid="sh-username-input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required dir="ltr" className="text-left" placeholder="section_admin" />
            </div>
            <div className="space-y-1.5">
              <Label>كلمة المرور</Label>
              <Input data-testid="sh-password-input" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required dir="ltr" className="text-left" placeholder="••••••" />
            </div>
            <div className="space-y-1.5">
              <Label>رقم الهاتف (اختياري)</Label>
              <Input data-testid="sh-phone-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" className="text-left" />
            </div>
            <Button type="submit" data-testid="sh-save-btn" disabled={saving} className="w-full bg-[#0D2238] hover:bg-[#17375B]">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "إنشاء الحساب"}
            </Button>
          </form>
        </div>

        {/* List */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100"><h3 className="font-semibold text-slate-800">مدراء الأقسام في تشكيلك</h3></div>
          {loading ? (
            <div className="p-12 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-slate-400">لا يوجد مدراء أقسام بعد. أنشئ الحساب الأول.</div>
          ) : (
            <div className="divide-y divide-slate-100" data-testid="section-heads-list">
              {items.map((h) => (
                <div key={h.id} data-testid={`sh-row-${h.id}`} className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center"><UserCog className="w-5 h-5" /></div>
                    <div>
                      <p className="font-semibold text-slate-800">{h.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1" dir="ltr"><KeyRound className="w-3 h-3" /> {h.username}</p>
                    </div>
                  </div>
                  <Button data-testid={`sh-delete-${h.id}`} variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-red-600" onClick={() => setDeleteId(h.id)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">تأكيد الحذف</AlertDialogTitle>
            <AlertDialogDescription className="text-right">هل أنت متأكد من حذف حساب مدير القسم؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction data-testid="confirm-delete-sh" onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
