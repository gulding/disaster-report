import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Map, PlusCircle, ShieldCheck, Sun, Moon, LogOut, Menu } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const location = useLocation();
  const { user, isAnonymous, role, signOut } = useAuth();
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
    `btn btn-sm gap-2 ${location.pathname === path ? 'btn-primary' : 'btn-ghost'}`;

  return (
    <header className="navbar bg-base-100 border-b border-base-300 sticky top-0 z-30 shadow-xs px-3 lg:px-6">
      <div className="navbar-start gap-2">
        <div className="dropdown lg:hidden">
          <div tabIndex={0} role="button" className="btn btn-ghost btn-square" aria-label="Meni">
            <Menu className="w-5 h-5" />
          </div>
          <ul
            tabIndex={0}
            className="menu menu-sm dropdown-content bg-base-100 rounded-box z-40 mt-3 w-56 p-2 shadow-lg border border-base-300"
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

        <Link to="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-primary text-primary-content font-black shadow-xs">
            BiH
          </span>
          <div className="leading-tight">
            <span className="block">Prijavi Problem BiH</span>
            <span className="block text-[11px] font-normal opacity-65">
              Građanski portal &amp; sigurnosni nadzor
            </span>
          </div>
        </Link>
      </div>

      <nav className="navbar-center hidden lg:flex gap-2">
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
            <span className="badge badge-xs badge-secondary uppercase">{role}</span>
          )}
        </Link>
      </nav>

      <div className="navbar-end gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          className="btn btn-ghost btn-circle btn-sm"
          title={theme === 'bih-light' ? 'Tamni režim' : 'Svijetli režim'}
          aria-label="Promijeni temu"
        >
          {theme === 'bih-light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        {!isAnonymous && user ? (
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline badge badge-outline badge-sm max-w-44 truncate">
              {user.email}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="btn btn-ghost btn-sm text-error gap-1"
              title="Odjavi se"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Odjava</span>
            </button>
          </div>
        ) : (
          <Link to="/admin" className="btn btn-outline btn-primary btn-sm">
            Prijava
          </Link>
        )}
      </div>
    </header>
  );
}
