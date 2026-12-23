import {
  BarChart3,
  Clock,
  FileDown,
  FolderCode,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ScanLine,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { AppPage, AuthUser } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';

interface SidebarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: AuthUser | null;
  onLogout: () => void;
  inspectionCount: number;
}

const NAV_ITEMS: Array<{
  id: AppPage;
  label: string;
  Icon: typeof Home;
}> = [
  { id: 'home', label: 'Overview', Icon: Home },
  { id: 'detect', label: 'Detect Freshness', Icon: ScanLine },
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'history', label: 'Inspection History', Icon: Clock },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
  { id: 'reports', label: 'Reports', Icon: FileDown },
  { id: 'kit', label: 'Project Kit', Icon: FolderCode },
];

export function Sidebar({
  currentPage,
  onNavigate,
  user,
  onLogout,
  inspectionCount,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (page: AppPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const navContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-[#DDE4DE]">
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-3 text-left group cursor-pointer"
        >
          <BrandMark className="w-8 h-8 shrink-0" />
          <span className="font-display text-[17px] font-bold tracking-tight text-[#111A14] whitespace-nowrap">
            FreshVision AI
          </span>
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = currentPage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0E3D22] text-white'
                  : 'text-[#4D5E52] hover:bg-[#EFF3EF] hover:text-[#111A14]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {id === 'history' && inspectionCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
                    active ? 'text-[#86EFAC]' : 'text-[#6F8074]'
                  }`}
                >
                  {inspectionCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="px-3 py-4 border-t border-[#DDE4DE]">
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-[#F6F8F6] border border-[#DDE4DE]">
              <div className="w-8 h-8 rounded-full bg-[#DCFCE7] text-[#14532D] flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#111A14] truncate">{user.name}</p>
                <p className="text-[11px] text-[#6F8074] truncate">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#4D5E52] hover:text-[#111A14] hover:bg-[#EFF3EF] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="px-2 text-[11px] leading-relaxed text-[#6F8074]">
              Sign in to save personal inspection logs to SQLite across visits.
            </p>
            <button
              type="button"
              onClick={() => handleSelect('auth')}
              className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                currentPage === 'auth'
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-white text-[#111A14] border-[#DDE4DE] hover:bg-[#EFF3EF]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In / Register
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar (compact, <= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-4 px-4 h-14 bg-white border-b border-[#DDE4DE]">
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandMark className="w-7 h-7" />
          <span className="font-display text-base font-bold text-[#111A14]">FreshVision AI</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelect('detect')}
            className="px-3 py-1.5 text-xs font-semibold bg-[#15803D] text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 text-[#111A14] hover:bg-[#EFF3EF] rounded-lg cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#111A14]/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#DDE4DE] shadow-xl flex flex-col">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-1.5 rounded-lg text-[#4D5E52] hover:bg-[#EFF3EF] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#DDE4DE] z-20">
        {navContent}
      </aside>
    </>
  );
}
