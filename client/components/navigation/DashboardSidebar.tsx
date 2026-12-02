import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ListVideo,
  LogOut,
  PlusCircle,
  Settings,
  ExternalLink,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { cn } from '../../utilities/format.ts';
import { BrandMark } from './ResponsiveNavbar.tsx';

interface DashboardSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenNewSession: () => void;
}

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/dashboard/sessions', label: 'Sessions', icon: ListVideo, exact: false },
  { to: '/dashboard/settings', label: 'Settings', icon: Settings, exact: true },
];

export function DashboardSidebar({
  mobileOpen,
  onCloseMobile,
  onOpenNewSession,
}: DashboardSidebarProps) {
  const { engineer, logoutEngineer } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logoutEngineer();
    onCloseMobile();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1021] text-slate-200">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link to="/dashboard" onClick={onCloseMobile} className="whitespace-nowrap shrink-0">
          <BrandMark light />
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pt-5 pb-3">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenNewSession();
          }}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4338CA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer whitespace-nowrap"
        >
          <PlusCircle className="h-4 w-4 shrink-0" />
          <span>New Support Session</span>
        </button>
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 px-3 py-2">
        {navItems.map((item) => {
          const isActive = item.exact
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onCloseMobile}
              className={cn(
                'flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
                isActive
                  ? 'bg-white/10 text-white'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-4">
          <Link
            to="/join"
            onClick={onCloseMobile}
            className="flex min-h-[42px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-100 whitespace-nowrap"
          >
            <span>Customer Join Page</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <img
            src={engineer?.avatarUrl || '/src/assets/images/engineer_avatar_1796195248595.jpg'}
            alt={engineer?.name || 'Support Engineer'}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg object-cover bg-slate-800 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {engineer?.name || 'Support Engineer'}
            </p>
            <p className="truncate text-xs text-slate-400">
              {engineer?.title || 'Technical Support'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#0B1021]/65 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
