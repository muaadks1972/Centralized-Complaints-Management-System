import { Outlet } from "react-router-dom";
import PortalTopbar from "@/components/PortalTopbar";

export default function SectionHeadLayout() {
  return (
    <div className="min-h-screen bg-slate-100" dir="rtl">
      <PortalTopbar subtitle="مدير قسم - وزارة النقل العراقية" />
      <main className="p-5 lg:p-8 max-w-6xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
