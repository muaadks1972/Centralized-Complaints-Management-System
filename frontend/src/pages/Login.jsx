import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Lock, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username, password);
      toast.success("تم تسجيل الدخول بنجاح");
      navigate("/");
    } catch (err) {
      setError(formatApiError(err.response?.data?.detail) || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" dir="rtl">
      {/* Right brand panel */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-14 text-white overflow-hidden"
        style={{ background: "linear-gradient(160deg, #0D2238 0%, #17375B 100%)" }}>
        <div className="absolute inset-0 opacity-[0.06]"
          style={{ backgroundImage: "radial-gradient(circle at 20% 20%, #fff 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500 flex items-center justify-center shadow-lg">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <div>
            <p className="font-bold text-lg leading-tight">وزارة النقل العراقية</p>
            <p className="text-sm text-slate-300">جمهورية العراق</p>
          </div>
        </div>
        <div className="relative z-10 space-y-4">
          <h1 className="text-4xl font-extrabold leading-snug">نظام الشكاوي المركزي</h1>
          <p className="text-slate-300 text-lg leading-relaxed max-w-md">
            منصة موحدة لإدارة الشكاوى، إعداد التشكيلات، وتحديد الصلاحيات بكفاءة وشفافية.
          </p>
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 text-sm">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            المرحلة الأولى: إعداد النظام
          </div>
        </div>
        <p className="relative z-10 text-xs text-slate-400">© 2026 وزارة النقل - جميع الحقوق محفوظة</p>
      </div>

      {/* Left form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-100">
        <div className="w-full max-w-md animate-fade-up">
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <div className="w-11 h-11 rounded-xl bg-[#0D2238] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-amber-500" />
            </div>
            <p className="font-bold text-lg text-[#0D2238]">نظام الشكاوي المركزي</p>
          </div>
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">تسجيل الدخول</h2>
              <p className="text-sm text-slate-500 mt-1">أدخل اسم المستخدم وكلمة المرور للمتابعة</p>
            </div>

            {error && (
              <div data-testid="login-error" className="mb-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="username">اسم المستخدم</Label>
                <Input
                  id="username"
                  data-testid="login-username-input"
                  type="text"
                  dir="ltr"
                  className="text-left"
                  placeholder="admin"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">كلمة المرور</Label>
                <Input
                  id="password"
                  data-testid="login-password-input"
                  type="password"
                  dir="ltr"
                  className="text-left"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                data-testid="login-submit-button"
                disabled={loading}
                className="w-full h-11 bg-[#0D2238] hover:bg-[#17375B] text-white font-semibold text-base transition-colors"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Lock className="w-4 h-4 ml-2" /> دخول</>}
              </Button>
            </form>
          </div>
          <p className="text-center text-xs text-slate-400 mt-6">نظام حكومي آمن - الدخول للمصرح لهم فقط</p>
        </div>
      </div>
    </div>
  );
}
