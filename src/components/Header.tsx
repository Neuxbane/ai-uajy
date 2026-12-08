import React from 'react';
import {
  PanelRightOpen,
  PanelRightClose,
  PanelLeft,
  BookOpen,
} from 'lucide-react';

interface HeaderProps {
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  isBrowserOpen?: boolean;
  onToggleBrowser?: () => void;
  hasActiveSession?: boolean;
  onOpenTutorial?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isSidebarOpen = true,
  onToggleSidebar,
  isBrowserOpen = false,
  onToggleBrowser,
  hasActiveSession = false,
  onOpenTutorial,
}) => {
  return (
    <header className="w-full h-14 flex-none z-30 bg-white/80 backdrop-blur-xl border-b border-slate-200/75 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left Zone: Sidebar toggle + UAJY Brand Lockup */}
      <div className="flex items-center gap-3 min-w-0">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={isSidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
            title={isSidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100/90 transition-colors cursor-pointer shrink-0"
          >
            <PanelLeft className="w-[18px] h-[18px]" />
          </button>
        )}

        <a
          href="/"
          className="flex items-center gap-2.5 group whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#185ba8]/40 rounded-lg py-1"
        >
          <img
            src="/assets/uajy-logo-only.png"
            referrerPolicy="no-referrer"
            alt="Universitas Atma Jaya Yogyakarta"
            className="h-8 w-auto object-contain select-none"
          />
          <span className="text-[15px] font-semibold tracking-tight text-slate-900">
            UAJY AI
          </span>
        </a>
      </div>

      {/* Right Zone: Guide + Artifacts Workspace Toggle */}
      <div className="flex items-center gap-2 shrink-0">
        {onOpenTutorial && (
          <button
            type="button"
            data-tour="header-guide"
            onClick={onOpenTutorial}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#185ba8]" />
            <span>Panduan</span>
          </button>
        )}

        {hasActiveSession && onToggleBrowser && (
          <button
            type="button"
            data-tour="header-artifacts"
            onClick={onToggleBrowser}
            title={
              isBrowserOpen
                ? 'Tutup Panel Artifacts'
                : 'Buka Panel Artifacts (Berkas, SPA, Kuis, Browser)'
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
              isBrowserOpen
                ? 'bg-[#185ba8] text-white border-[#185ba8] shadow-[0_2px_8px_-2px_rgba(24,91,168,0.45)]'
                : 'bg-white text-slate-700 border-slate-200/90 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            {isBrowserOpen ? (
              <PanelRightClose className="w-3.5 h-3.5 text-white" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5 text-[#185ba8]" />
            )}
            <span className="hidden sm:inline">
              {isBrowserOpen ? 'Tutup Artifacts' : 'Artifacts'}
            </span>
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
