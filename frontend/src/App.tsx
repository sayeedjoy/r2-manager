import { lazy, Suspense } from "react"
import { BrowserRouter, Route, Routes } from "react-router-dom"
import { AppShell } from "@/components/layout/app-shell"
import { RequireAuth } from "@/components/auth/require-auth"
import { HiddenInDemo } from "@/components/demo"
import { PageLoading } from "@/components/page-loading"
import { OverviewPage } from "@/pages/overview"
import { BrowserPage } from "@/pages/browser"
import { UploadQueuePanel } from "@/features/upload/upload-queue-panel"

// R1.1: everything off the main browsing path loads on demand, so the first visit only
// downloads the file browser. The overview and browser pages stay in the main bundle.
const NotFoundPage = lazy(() =>
  import("@/pages/not-found").then((m) => ({ default: m.NotFoundPage }))
)
const AccountPage = lazy(() =>
  import("@/pages/account").then((m) => ({ default: m.AccountPage }))
)
const AdminUsersPage = lazy(() =>
  import("@/pages/admin/users").then((m) => ({ default: m.AdminUsersPage }))
)
const AdminSettingsPage = lazy(() =>
  import("@/pages/admin/settings").then((m) => ({
    default: m.AdminSettingsPage,
  }))
)
const AdminEmailPage = lazy(() =>
  import("@/pages/admin/email").then((m) => ({ default: m.AdminEmailPage }))
)
const AdminAuditPage = lazy(() =>
  import("@/pages/admin/audit").then((m) => ({ default: m.AdminAuditPage }))
)
const AdminHealthPage = lazy(() =>
  import("@/pages/admin/health").then((m) => ({ default: m.AdminHealthPage }))
)
const LoginPage = lazy(() =>
  import("@/pages/auth/login").then((m) => ({ default: m.LoginPage }))
)
const SetupPage = lazy(() =>
  import("@/pages/auth/setup").then((m) => ({ default: m.SetupPage }))
)
const ForgotPasswordPage = lazy(() =>
  import("@/pages/auth/forgot-password").then((m) => ({
    default: m.ForgotPasswordPage,
  }))
)
const ResetPasswordPage = lazy(() =>
  import("@/pages/auth/reset-password").then((m) => ({
    default: m.ResetPasswordPage,
  }))
)

export function App() {
  return (
    <BrowserRouter>
      {/* Signed-out pages suspend here. Pages inside the shell suspend in AppShell, so the sidebar stays put. */}
      <Suspense fallback={<PageLoading className="h-svh" />}>
        <Routes>
          {/* Signed-out screens sit outside RequireAuth and AppShell, so they make no management API calls. */}
          <Route path="/login" element={<LoginPage />} />
          <Route element={<HiddenInDemo />}>
            <Route path="/setup" element={<SetupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<OverviewPage />} />
            <Route path="/b/:bucket/*" element={<BrowserPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
            <Route path="/admin/email" element={<AdminEmailPage />} />
            <Route path="/admin/audit" element={<AdminAuditPage />} />
            <Route path="/admin/health" element={<AdminHealthPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
      <UploadQueuePanel />
    </BrowserRouter>
  )
}

export default App
