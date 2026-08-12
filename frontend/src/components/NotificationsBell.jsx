import { useEffect, useState, useRef } from "react";
import api from "@/lib/api";
import { Bell, CheckCheck, X } from "lucide-react";

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const ref = useRef();

  const loadCount = () => api.get("/notifications/unread-count").then((r) => setCount(r.data.count)).catch(() => {});
  const loadList = () => api.get("/notifications").then((r) => setItems(r.data)).catch(() => {});

  useEffect(() => {
    loadCount();
    const t = setInterval(loadCount, 20000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) await loadList();
  };

  const markAll = async () => {
    await api.put("/notifications/read-all");
    setCount(0);
    loadList();
  };

  return (
    <div className="relative" ref={ref}>
      <button data-testid="notifications-bell" onClick={toggle}
        className="relative w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
        <Bell className="w-5 h-5" />
        {count > 0 && (
          <span data-testid="notifications-badge" className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div data-testid="notifications-panel" className="absolute left-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden text-slate-800" dir="rtl">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="font-semibold text-sm">الإشعارات</span>
            <div className="flex items-center gap-2">
              <button data-testid="mark-all-read" onClick={markAll} className="text-xs text-amber-600 hover:text-amber-700 flex items-center gap-1">
                <CheckCheck className="w-3.5 h-3.5" /> تعليم الكل كمقروء
              </button>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="text-center text-sm text-slate-400 py-8">لا توجد إشعارات.</p>
            ) : (
              items.map((n) => (
                <div key={n.id} className={`px-4 py-3 border-b border-slate-50 ${n.is_read ? "" : "bg-amber-50/50"}`}>
                  <div className="flex items-start gap-2">
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-amber-500 mt-1.5 shrink-0" />}
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-800">{n.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{n.message}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{new Date(n.created_at).toLocaleString("ar-EG")}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
