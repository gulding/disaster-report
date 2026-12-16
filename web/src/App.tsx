import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationsProvider } from './context/NotificationsContext';
import Navbar from './components/Navbar';
import NotificationSidebar from './components/NotificationSidebar';
import MapPortalPage from './pages/MapPortalPage';
import SubmitReportPage from './pages/SubmitReportPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

export default function App() {
  return (
    <AuthProvider>
      <NotificationsProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col bg-base-200">
            <Navbar />
            <NotificationSidebar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<MapPortalPage />} />
                <Route path="/prijavi" element={<SubmitReportPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
            <div className="px-3 pb-4 pt-6 lg:px-6">
              <footer className="footer footer-center max-w-7xl mx-auto rounded-3xl bg-base-100/85 text-base-content/70 border border-base-300 p-4 text-xs shadow-xs">
                <p>
                  Prijavi Problem BiH • Otvoreni kod (MIT) • Zaštita privatnosti i sigurnosni nadzor
                </p>
              </footer>
            </div>
          </div>
        </BrowserRouter>
      </NotificationsProvider>
    </AuthProvider>
  );
}
