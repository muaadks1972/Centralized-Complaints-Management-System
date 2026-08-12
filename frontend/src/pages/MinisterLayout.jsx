import { Outlet, NavLink } from "react-router-dom";
import PortalTopbar from "@/components/PortalTopbar";
import { Inbox, BarChart3, Building2 } from "lucide-react";

export default function MinisterLayout() {
  const navItems = [
    { to: "/", label: "الشكاوى", icon: Inbox, testid: "nav-minister-complaints", end: true },
    { to: "/performance", label: "أداء التشكيلات", icon: Building2, testid: "nav-minister-performance" },
    { to: "/reports", label: "التقارير الدورية", icon: BarChart3, testid: "nav-minister-reports" },
  ];
  return (
    <div className="min-h-screen bg-slate-100" dir="rtl">
      <PortalTopbar subtitle="مكتب الوزير - وزارة النقل العراقية" />
      <div className="bg-white border-b border-slate-200 px-5">
        <nav className="flex gap-1 max-w-6xl mx-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              data-testid={item.testid}
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  isActive ? "border-amber-500 text-[#0D2238]" : "border-transparent text-slate-500 hover:text-slate-800"
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <main className="p-5 lg:p-8 max-w-6xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
