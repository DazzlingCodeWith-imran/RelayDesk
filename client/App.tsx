import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage.tsx';
import { JoinPage } from './pages/JoinPage.tsx';
import { LiveSessionPage } from './pages/LiveSessionPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { SessionDetailPage } from './pages/SessionDetailPage.tsx';
import { SessionsListPage } from './pages/SessionsListPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/join" replace />} />
            <Route path="/join" element={<JoinPage />} />
            <Route path="/session/:code" element={<LiveSessionPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<DashboardOverviewPage />} />
            <Route path="/dashboard/sessions" element={<SessionsListPage />} />
            <Route path="/dashboard/sessions/:id" element={<SessionDetailPage />} />
            <Route path="/dashboard/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/join" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
