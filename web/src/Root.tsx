import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { AuthProvider } from "./auth/AuthProvider"
import { RequireAuth } from "./auth/RequireAuth"
import { ChatPage } from "./pages/Chat"
import { LoginPage } from "./pages/Login"
import { PrivacyPage } from "./pages/Privacy"
import { RecoverPage } from "./pages/Recover"
import { RegisterPage } from "./pages/Register"
import { ResetPage } from "./pages/Reset"
import { TermsPage } from "./pages/Terms"

export function Root() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/app">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/recover" element={<RecoverPage />} />
          <Route path="/reset" element={<ResetPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <ChatPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
