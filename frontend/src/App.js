import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "@/App.css";

import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeProvider";
import Layout, { ProtectedRoute } from "@/components/Layout";
import { Toaster } from "@/components/ui/sonner";

import Login from "@/pages/Login";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import Companies from "@/pages/Companies";
import CompanyDetail from "@/pages/CompanyDetail";
import Earnings from "@/pages/Earnings";
import Expenses from "@/pages/Expenses";
import Payables from "@/pages/Payables";
import Receivables from "@/pages/Receivables";
import Branches from "@/pages/Branches";
import Reports from "@/pages/Reports";
import Notifications from "@/pages/Notifications";
import Users from "@/pages/Users";
import AuditLogs from "@/pages/AuditLogs";
import MySubmissions from "@/pages/MySubmissions";
import CorrectionRequests from "@/pages/CorrectionRequests";
import FxRates from "@/pages/FxRates";
import Assets from "@/pages/Assets";
import Liabilities from "@/pages/Liabilities";
import SecuritySettings from "@/pages/SecuritySettings";

const ROLES = { SUPER_ADMIN: "super_admin", BRANCH_ADMIN: "branch_admin", EDITOR: "editor" };
const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.BRANCH_ADMIN];

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route element={<Layout />}>
              <Route path="/dashboard"      element={<ProtectedRoute roles={ADMIN_ROLES}><Dashboard /></ProtectedRoute>} />
              <Route path="/companies"      element={<ProtectedRoute roles={ADMIN_ROLES}><Companies /></ProtectedRoute>} />
              <Route path="/companies/:id"  element={<ProtectedRoute roles={ADMIN_ROLES}><CompanyDetail /></ProtectedRoute>} />
              <Route path="/earnings"       element={<Earnings />} />
              <Route path="/expenses"       element={<Expenses />} />
              <Route path="/payables"       element={<Payables />} />
              <Route path="/receivables"    element={<Receivables />} />
              <Route path="/assets"         element={<ProtectedRoute roles={ADMIN_ROLES}><Assets /></ProtectedRoute>} />
              <Route path="/liabilities"    element={<ProtectedRoute roles={ADMIN_ROLES}><Liabilities /></ProtectedRoute>} />
              <Route path="/branches"       element={<ProtectedRoute roles={ADMIN_ROLES}><Branches /></ProtectedRoute>} />
              <Route path="/reports"        element={<ProtectedRoute roles={ADMIN_ROLES}><Reports /></ProtectedRoute>} />
              <Route path="/notifications"  element={<Notifications />} />
              <Route path="/my-submissions" element={<MySubmissions />} />
              <Route path="/security"       element={<SecuritySettings />} />
              <Route path="/corrections"    element={<ProtectedRoute roles={ADMIN_ROLES}><CorrectionRequests /></ProtectedRoute>} />
              <Route path="/fx-rates"       element={<ProtectedRoute roles={ADMIN_ROLES}><FxRates /></ProtectedRoute>} />
              <Route path="/users"          element={<ProtectedRoute roles={ADMIN_ROLES}><Users /></ProtectedRoute>} />
              <Route path="/audit"          element={<ProtectedRoute roles={[ROLES.SUPER_ADMIN]}><AuditLogs /></ProtectedRoute>} />
            </Route>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
