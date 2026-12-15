import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import MapPortalPage from './pages/MapPortalPage';
import SubmitReportPage from './pages/SubmitReportPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-base-200">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<MapPortalPage />} />
              <Route path="/prijavi" element={<SubmitReportPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <footer className="footer footer-center bg-base-100 text-base-content/70 border-t border-base-300 p-4 text-xs">
            <p>
              Prijavi Problem BiH • Otvoreni kod (MIT) • Zaštita privatnosti i sigurnosni nadzor
            </p>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
