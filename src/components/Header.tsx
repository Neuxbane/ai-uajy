import React from 'react';
import { PanelRightOpen, PanelRightClose } from 'lucide-react';

interface HeaderProps {
  isBrowserOpen?: boolean;
  onToggleBrowser?: () => void;
  hasActiveSession?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  isBrowserOpen = false,
  onToggleBrowser,
  hasActiveSession = false,
}) => {
  return (
    <header className="w-full flex-none z-30 shadow-md bg-[#185ba8] px-4 sm:px-6 py-2.5 border-b border-blue-900/20">
      <div className="w-full flex items-center justify-between">
        {/* Official UAJY Header Logo */}
        <a href="/" className="flex items-center group">
          <img
            src="/assets/uajy-header-logo.png"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src =
                'https://uajy.ac.id/_nuxt/img/UAJY-LOGOGRAM_V.5b7a003.png';
            }}
            alt="Universitas Atma Jaya Yogyakarta"
            className="h-9 sm:h-11 w-auto object-contain drop-shadow-sm select-none"
          />
        </a>

        {/* Right Header Toolbar: Artifacts Workspace Toggle (only available when session exists) */}
        {hasActiveSession && onToggleBrowser && (
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleBrowser}
              title={isBrowserOpen ? 'Tutup Panel Artifacts' : 'Buka Panel Artifacts (Files, SPA, Quiz, Browser)'}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs ${
                isBrowserOpen
                  ? 'bg-white text-[#185ba8] shadow-sm font-bold'
                  : 'bg-blue-950/40 text-blue-100 hover:bg-blue-950/60 hover:text-white'
              }`}
            >
              {isBrowserOpen ? (
                <PanelRightClose className="w-4 h-4 text-[#185ba8]" />
              ) : (
                <PanelRightOpen className="w-4 h-4 text-amber-300" />
              )}
              <span className="hidden sm:inline">
                {isBrowserOpen ? 'Tutup Artifacts' : 'Artifacts'}
              </span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;

