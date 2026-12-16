import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Map, PlusCircle, ShieldCheck, Sun, Moon, LogOut, Menu, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import { formatBadgeCount } from '../lib/notifications';

export default function Navbar() {
  const location = useLocation();
  const { user, isAnonymous, role, signOut } = useAuth();
  const { unreadCount, isOpen: notifOpen, toggleSidebar } = useNotifications();
  const badgeText = formatBadgeCount(unreadCount);
  const [theme, setTheme] = useState<'bih-light' | 'bih-dark'>(() => {
    const saved = localStorage.getItem('bih_theme');
    if (saved === 'bih-dark' || saved === 'bih-light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'bih-dark' : 'bih-light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('bih_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'bih-light' ? 'bih-dark' : 'bih-light'));
  };

  const navLinkClass = (path: string) =>
    `btn btn-sm rounded-full gap-2 px-4 ${
      location.pathname === path ? 'btn-primary shadow-xs' : 'btn-ghost'
    }`;

  return (
    <div className="sticky top-0 z-30 px-3 pt-3 lg:px-6">
      <header className="navbar max-w-7xl mx-auto bg-base-100/90 backdrop-blur-md border border-base-300 rounded-3xl shadow-sm px-3 lg:px-5">
        <div className="navbar-start gap-2">
          <div className="dropdown lg:hidden">
            <div tabIndex={0} role="button" className="btn btn-ghost btn-circle btn-sm" aria-label="Meni">
              <Menu className="w-5 h-5" />
            </div>
            <ul
              tabIndex={0}
              className="menu menu-sm dropdown-content bg-base-100 rounded-3xl z-40 mt-3 w-56 p-2.5 shadow-lg border border-base-300"
            >
              <li>
                <Link to="/">
                  <Map className="w-4 h-4" /> Javna Mapa
                </Link>
              </li>
              <li>
                <Link to="/prijavi">
                  <PlusCircle className="w-4 h-4" /> Nova Prijava
                </Link>
              </li>
              <li>
                <Link to="/admin">
                  <ShieldCheck className="w-4 h-4" /> Admin / Moderacija
                </Link>
              </li>
            </ul>
          </div>

          <Link to="/" className="flex items-center gap-3 font-extrabold text-base sm:text-lg tracking-tight">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-primary text-primary-content font-black shadow-xs relative">
              BiH
              <span className="w-2.5 h-2.5 rounded-full bg-accent absolute -top-0.5 -right-0.5 ring-2 ring-base-100" />
            </span>
            <div className="leading-tight">
              <span className="block">Prijavi Problem BiH</span>
              <span className="block text-[11px] font-medium opacity-65">
                Građanski portal &amp; moderacija
              </span>
            </div>
          </Link>
        </div>

        <nav className="navbar-center hidden lg:flex gap-1.5 bg-base-200/80 p-1 rounded-full border border-base-300/70">
          <Link to="/" className={navLinkClass('/')}>
            <Map className="w-4 h-4" />
            Javna Mapa
          </Link>
          <Link to="/prijavi" className={navLinkClass('/prijavi')}>
            <PlusCircle className="w-4 h-4" />
            Prijavi Problem
          </Link>
          <Link to="/admin" className={navLinkClass('/admin')}>
            <ShieldCheck className="w-4 h-4" />
            Moderacija
            {(role === 'admin' || role === 'moderator') && (
              <span className="badge badge-xs badge-accent uppercase">{role}</span>
            )}
          </Link>
        </nav>

        <div className="navbar-end gap-2">
          <div className="indicator">
            {unreadCount > 0 && (
              <span
                className="indicator-item badge badge-accent badge-xs font-extrabold px-1.5 min-w-5 h-5 rounded-full shadow-xs pointer-events-none"
                aria-hidden="true"
              >
                {badgeText}
              </span>
            )}
            <button
              id="notif-drawer-trigger"
              type="button"
              onClick={toggleSidebar}
              className={`btn btn-ghost btn-circle btn-sm ${
                notifOpen ? 'bg-primary/15 text-primary' : 'bg-base-200/70'
              }`}
              title={
                unreadCount > 0
                  ? `Obavještenja (${unreadCount} nepročitanih)`
                  : 'Obavještenja o riješenim prijavama'
              }
              aria-label={
                unreadCount > 0
                  ? `Obavještenja, ${unreadCount} nepročitanih`
                  : 'Otvori obavještenja'
              }
              aria-expanded={notifOpen}
              aria-controls="notif-drawer"
            >
              <Bell className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="btn btn-ghost btn-circle btn-sm bg-base-200/70"
            title={theme === 'bih-light' ? 'Tamni režim' : 'Svijetli režim'}
            aria-label="Promijeni temu"
          >
            {theme === 'bih-light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          {!isAnonymous && user ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline badge badge-soft badge-primary badge-sm max-w-44 truncate">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="btn btn-ghost btn-sm rounded-full text-error gap-1"
                title="Odjavi se"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline">Odjava</span>
              </button>
            </div>
          ) : (
            <Link to="/admin" className="btn btn-primary btn-soft btn-sm rounded-full px-4">
              Prijava
            </Link>
          )}
        </div>
      </header>
    </div>
  );
}
