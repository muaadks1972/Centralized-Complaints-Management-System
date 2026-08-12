import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { ROLE_LABELS } from "@/lib/api";
import { ShieldCheck, LogOut } from "lucide-react";
import { toast } from "sonner";
import NotificationsBell from "@/components/NotificationsBell";

export default function PortalTopbar({ subtitle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = () => {
    logout();
    toast.success("تم تسجيل الخروج");
    navigate("/login");
  };
  return (
    <header className="h-16 bg-[#0D2238] text-white flex items-center justify-between px-5 sticky top-0 z-40 shadow-md">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center">
          <ShieldCheck className="w-5 h-5 text-white" />
        </div>
        <div className="leading-tight">
          <p className="font-bold text-sm">نظام الشكاوي المركزي</p>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <NotificationsBell />
        <div className="text-right leading-tight hidden sm:block">
          <p className="text-sm font-semibold">{user?.name}</p>
          <p className="text-[11px] text-amber-400">{ROLE_LABELS[user?.role] || user?.role}</p>
        </div>
        <button
          data-testid="logout-button"
          onClick={handleLogout}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-white/10 hover:bg-red-500/90 transition-colors"
        >
          <LogOut className="w-4 h-4" /> خروج
        </button>
      </div>
    </header>
  );
}
