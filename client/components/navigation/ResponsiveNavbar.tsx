import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

interface ResponsiveNavbarProps {
  onOpenDesktopModal?: () => void;
}

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="7" fill="#4F46E5" />
        <path
          d="M8.5 14.25L12.5 10.25M12.5 10.25H9.25M12.5 10.25V13.5"
          stroke="white"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 13.75L15.5 17.75M15.5 17.75H18.75M15.5 17.75V14.5"
          stroke="#C7D2FE"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-display text-lg font-bold tracking-tight ${
          light ? 'text-white' : 'text-slate-900'
        }`}
      >
        RelayDesk
      </span>
    </span>
  );
}

export function ResponsiveNavbar({ onOpenDesktopModal }: ResponsiveNavbarProps) {
  const { engineer } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#F8FAFC]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <Link
          to="/join"
          className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-md"
        >
          <BrandMark />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#how-it-works"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
          >
            How it works
          </a>
          <a
            href="#security"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
          >
            Security
          </a>
          <button
            type="button"
            onClick={onOpenDesktopModal}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-slate-900 hover:underline underline-offset-4"
          >
            Desktop App
          </button>
          <Link
            to="/login"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
          >
            Engineer Portal
          </Link>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={engineer ? '/dashboard' : '/login'}
            className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 whitespace-nowrap shrink-0"
          >
            {engineer ? 'Open Dashboard' : 'Support Sign In'}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-2">
            <a
              href="#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              How it works
            </a>
            <a
              href="#security"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Security & Privacy
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenDesktopModal?.();
              }}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Desktop App
            </button>
            <Link
              to={engineer ? '/dashboard' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="mt-1 flex min-h-[44px] items-center justify-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white"
            >
              {engineer ? 'Open Dashboard' : 'Support Sign In'}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
