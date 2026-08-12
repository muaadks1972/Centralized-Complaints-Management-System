import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { ROLE_LABELS } from "@/lib/api";
import { LayoutDashboard, Building2, ListChecks, Users as UsersIcon, ShieldCheck, LogOut, Inbox } from "lucide-react";
import { toast } from "sonner";

const navItems = [
  { to: "/", label: "لوحة التحكم", icon: LayoutDashboard, testid: "nav-dashboard", end: true },
  { to: "/formations", label: "إدارة التشكيلات", icon: Building2, testid: "nav-formations" },
  { to: "/complaint-types", label: "أنواع الشكاوى", icon: ListChecks, testid: "nav-complaint-types" },
  { to: "/users", label: "المستخدمون والصلاحيات", icon: UsersIcon, testid: "nav-users" },
  { to: "/complaints", label: "الشكاوى الواردة", icon: Inbox, testid: "nav-complaints" },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    toast.success("تم تسجيل الخروج");
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-slate-100" dir="rtl">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-[#0D2238] text-white flex flex-col fixed inset-y-0 right-0 z-40">
        <div className="h-16 flex items-center gap-3 px-5 border-b border-white/10">
          <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div className="leading-tight">
            <p className="font-bold text-sm">نظام الشكاوي</p>
            <p className="text-[11px] text-slate-400">وزارة النقل العراقية</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              data-testid={item.testid}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-amber-500 text-white shadow-md"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <item.icon className="w-[18px] h-[18px]" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10">
          <div className="flex items-center gap-3 px-2 py-2 mb-2">
            <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-sm font-bold">
              {user?.name?.charAt(0) || "م"}
            </div>
            <div className="leading-tight overflow-hidden">
              <p className="text-sm font-semibold truncate">{user?.name}</p>
              <p className="text-[11px] text-amber-400">{ROLE_LABELS[user?.role] || user?.role}</p>
            </div>
          </div>
          <button
            data-testid="logout-button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-red-500/90 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 mr-64 min-h-screen">
        <div className="p-6 lg:p-8 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
