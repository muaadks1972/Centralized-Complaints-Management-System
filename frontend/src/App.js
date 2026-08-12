import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import Login from "@/pages/Login";
import AdminLayout from "@/pages/AdminLayout";
import Dashboard from "@/pages/Dashboard";
import Formations from "@/pages/Formations";
import ComplaintTypes from "@/pages/ComplaintTypes";
import Users from "@/pages/Users";
import AdminComplaints from "@/pages/AdminComplaints";
import EmployeeLayout from "@/pages/EmployeeLayout";
import SubmitComplaint from "@/pages/SubmitComplaint";
import MyComplaints from "@/pages/MyComplaints";

function Loader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500">
      جاري التحميل...
    </div>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading || user === null) return <Loader />;
  const isAdmin = user && user.role === "admin";

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />

      {user && isAdmin && (
        <Route path="/" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="formations" element={<Formations />} />
          <Route path="complaint-types" element={<ComplaintTypes />} />
          <Route path="users" element={<Users />} />
          <Route path="complaints" element={<AdminComplaints />} />
        </Route>
      )}

      {user && !isAdmin && (
        <Route path="/" element={<EmployeeLayout />}>
          <Route index element={<SubmitComplaint />} />
          <Route path="my-complaints" element={<MyComplaints />} />
        </Route>
      )}

      {!user && <Route path="*" element={<Navigate to="/login" replace />} />}
      {user && <Route path="*" element={<Navigate to="/" replace />} />}
    </Routes>
  );
}

function App() {
  return (
    <div className="App" dir="rtl">
      <AuthProvider>
        <Toaster position="top-left" richColors />
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}

export default App;
