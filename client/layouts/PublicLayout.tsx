import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark, ResponsiveNavbar } from '../components/navigation/ResponsiveNavbar.tsx';

interface PublicLayoutProps {
  children: React.ReactNode;
  onOpenDesktopModal?: () => void;
}

export function PublicLayout({ children, onOpenDesktopModal }: PublicLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-900">
      <ResponsiveNavbar onOpenDesktopModal={onOpenDesktopModal} />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-4">
            <BrandMark />
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span>Consent-first browser remote support</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#how-it-works" className="hover:text-slate-800 transition-colors">
              How it works
            </a>
            <a href="#security" className="hover:text-slate-800 transition-colors">
              Privacy & Security
            </a>
            <Link to="/login" className="hover:text-slate-800 transition-colors">
              Support Engineer Portal
            </Link>
            <span>© {new Date().getFullYear()} RelayDesk</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
