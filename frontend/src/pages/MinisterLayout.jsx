import { Outlet } from "react-router-dom";
import PortalTopbar from "@/components/PortalTopbar";

export default function MinisterLayout() {
  return (
    <div className="min-h-screen bg-slate-100" dir="rtl">
      <PortalTopbar subtitle="مكتب الوزير - وزارة النقل العراقية" />
      <main className="p-5 lg:p-8 max-w-6xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
