import { Navigate, Route, Routes } from 'react-router'
import { PublicOnly, RequireAuth, RequireManager } from './auth/guards'
import { Layout } from './components/Layout'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { LoginPage } from './pages/LoginPage'
import { MyUseCasesPage } from './pages/MyUseCasesPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ReviewPage } from './pages/ReviewPage'
import { SignUpPage } from './pages/SignUpPage'
import { UseCaseFormPage } from './pages/UseCaseFormPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route index element={<Navigate to="/my-use-cases" replace />} />
          <Route path="/my-use-cases" element={<MyUseCasesPage />} />
          <Route path="/my-use-cases/new" element={<UseCaseFormPage />} />
          <Route path="/my-use-cases/:id/edit" element={<UseCaseFormPage />} />

          <Route element={<RequireManager />}>
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/dashboard" element={<ComingSoonPage title="Dashboard" />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
