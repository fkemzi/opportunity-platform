import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAdmin, RequireAuth } from './auth'
import AppLayout from './layout/AppLayout'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import OpportunitiesPage from './pages/OpportunitiesPage'
import NormalOpportunitiesPage from './pages/NormalOpportunitiesPage'
import ReviewPipelinePage from './pages/ReviewPipelinePage'
import TodosPage from './pages/TodosPage'
import RiskPage from './pages/RiskPage'
import RulesPage from './pages/RulesPage'
import ReportsPage from './pages/ReportsPage'
import AiReportsPage from './pages/AiReportsPage'
import ProductsPage from './pages/ProductsPage'
import CustomFieldsPage from './pages/CustomFieldsPage'
import OperationLogsPage from './pages/OperationLogsPage'
import UsersPage from './pages/UsersPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/opportunities" element={<OpportunitiesPage />} />
        <Route path="/opportunities/normal" element={<NormalOpportunitiesPage />} />
        <Route path="/review" element={<ReviewPipelinePage />} />
        <Route path="/todos" element={<TodosPage />} />
        <Route path="/risk" element={<RiskPage />} />
        <Route path="/rules" element={<RulesPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/ai-reports" element={<AiReportsPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/custom-fields" element={<CustomFieldsPage />} />
        <Route
          path="/operation-logs"
          element={
            <RequireAdmin>
              <OperationLogsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/users"
          element={
            <RequireAdmin>
              <UsersPage />
            </RequireAdmin>
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
