import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Store,
  Gauge,
  Boxes,
  List,
  Ruler,
  Receipt,
  CreditCard,
  Users,
  UserCog,
  Building2,
  TrendingUp,
  Wallet,
  FileSpreadsheet,
  Globe,
  Share2,
  Menu,
  LogOut,
  UserCircle,
  ChevronDown,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { roleLabel } from '../lib/format.js';
import { ShareModal } from './ShareModal.jsx';

export function Layout() {
  const { user, boutiques, activeBoutique, switchBoutique, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const navigate = useNavigate();

  const isAdmin = user?.role === 'admin';
  const isGerant = user?.role === 'gerant';
  const slug = activeBoutique?.slug || '';

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: Gauge, show: true },
    { to: '/produits', label: 'Stock & Produits', icon: Boxes, show: true },
    { to: '/categories', label: 'Les catégories', icon: List, show: isAdmin || isGerant },
    { to: '/unites', label: 'Les unités', icon: Ruler, show: isAdmin || isGerant },
    { to: '/ventes', label: 'Ventes', icon: Receipt, show: true },
    { to: '/caisses', label: 'Caisses', icon: CreditCard, show: true },
    { to: '/clients', label: 'Clients', icon: Users, show: true },
    { to: '/utilisateurs', label: 'Utilisateurs', icon: UserCog, show: isAdmin || isGerant },
    { to: '/boutiques', label: 'Boutiques', icon: Building2, show: isAdmin },
    { to: '/rapports', label: 'Rapports', icon: TrendingUp, show: isAdmin },
    { to: '/depenses', label: 'Dépenses', icon: Wallet, show: isAdmin },
    { to: '/importer-csv', label: 'Importer CSV', icon: FileSpreadsheet, show: isAdmin },
    {
      to: `/catalogue/${slug}`,
      label: 'Espace public',
      icon: Globe,
      external: true,
      show: true,
    },
  ].filter((item) => item.show);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="sidebar-dark flex h-full flex-col text-slate-300">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white">
            <Store className="h-4 w-4" />
          </div>
          {sidebarOpen && (
            <span className="truncate text-[15px] font-semibold tracking-tight text-white">
              MaBoutique
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-white/10 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          if (item.external) {
            return (
              <a
                key={item.label}
                href={item.to}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <Icon className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.9} />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </a>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                  isActive
                    ? 'sidebar-item-active text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 opacity-85" strokeWidth={1.9} />
              {sidebarOpen && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setShareOpen(true);
            setMobileOpen(false);
          }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <Share2 className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.9} />
          {sidebarOpen && <span className="truncate">Partager mon site</span>}
        </button>
      </nav>

      {/* Bottom user/role menu */}
      <div className="relative border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => setRoleMenuOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-xs font-semibold text-white transition hover:bg-white/10"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <UserCircle className="h-5 w-5 shrink-0 text-slate-300" />
            {sidebarOpen && <span className="truncate">{roleLabel(user?.role)}</span>}
          </div>
          {sidebarOpen && <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
        </button>

        {roleMenuOpen && (
          <div className="absolute bottom-14 left-3 right-3 z-40 overflow-hidden rounded-xl border border-slate-700 bg-[#272c30] py-1 shadow-xl">
            <div className="border-b border-white/10 px-3 py-2">
              <p className="truncate text-xs font-semibold text-white">{user?.nom}</p>
              <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Se déconnecter
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f6f9]">
      {/* Desktop sidebar */}
      <aside
        className={`no-print hidden shrink-0 transition-all duration-200 lg:block ${
          sidebarOpen ? 'w-[215px]' : 'w-[68px]'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[230px]">
            <SidebarContent />
          </div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileOpen(true);
                else setSidebarOpen((v) => !v);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50"
              aria-label="Basculer le menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-slate-800 sm:text-[15px]">
              {activeBoutique?.nom || 'MaBoutique'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isAdmin && boutiques.length > 0 ? (
              <select
                value={activeBoutique?.id || ''}
                onChange={(e) => switchBoutique(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              >
                {boutiques.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nom}
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {activeBoutique?.nom}
              </span>
            )}
            <span className="hidden text-xs text-slate-500 sm:inline">
              Bienvenue, <strong className="font-semibold text-slate-700">{user?.nom}</strong>
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        boutique={activeBoutique}
      />
    </div>
  );
}
