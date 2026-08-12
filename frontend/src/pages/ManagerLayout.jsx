import { Outlet } from "react-router-dom";
import PortalTopbar from "@/components/PortalTopbar";

export default function ManagerLayout() {
  return (
    <div className="min-h-screen bg-slate-100" dir="rtl">
      <PortalTopbar subtitle="لوحة مدير التشكيل - وزارة النقل العراقية" />
      <main className="p-5 lg:p-8 max-w-6xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
