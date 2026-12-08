import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  ExternalLink,
  Maximize2,
  Minimize2,
  X,
  Lock,
  Globe,
  GraduationCap,
  Award,
  FileText,
  BookOpen,
  ShieldCheck,
  Search,
  Bot,
} from 'lucide-react';
import { UAJY_SITES_REGISTRY, findSiteByUrl } from '../services/uajySites';

interface AssistedBrowserProps {
  isOpen: boolean;
  onClose: () => void;
  initialUrl?: string;
  studentUsername?: string;
  studentName?: string;
  isLoggedIn?: boolean;
  onUrlChange?: (url: string) => void;
}

export const AssistedBrowser: React.FC<AssistedBrowserProps> = ({
  isOpen,
  onClose,
  initialUrl = 'https://kuliah.uajy.ac.id/my/',
  studentUsername,
  studentName,
  isLoggedIn = false,
  onUrlChange,
}) => {
  const [currentUrl, setCurrentUrl] = useState<string>(initialUrl);
  const [inputUrl, setInputUrl] = useState<string>(initialUrl);
  const [history, setHistory] = useState<string[]>([initialUrl]);
  const [historyIdx, setHistoryIdx] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Sync with initialUrl prop changes
  useEffect(() => {
    if (initialUrl && initialUrl !== currentUrl) {
      navigateTo(initialUrl);
    }
  }, [initialUrl]);

  const navigateTo = (url: string) => {
    let finalUrl = url.trim();
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      if (finalUrl.includes('.') && !finalUrl.includes(' ')) {
        finalUrl = 'https://' + finalUrl;
      } else {
        // Query search via Google
        finalUrl = `https://www.google.com/search?q=${encodeURIComponent(finalUrl)}`;
      }
    }
    setCurrentUrl(finalUrl);
    setInputUrl(finalUrl);
    setIsLoading(true);
    onUrlChange?.(finalUrl);

    setHistory((prev) => {
      const next = prev.slice(0, historyIdx + 1);
      return [...next, finalUrl];
    });
    setHistoryIdx((prev) => prev + 1);
  };

  const handleBack = () => {
    if (historyIdx > 0) {
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      const url = history[nextIdx];
      setCurrentUrl(url);
      setInputUrl(url);
      setIsLoading(true);
      onUrlChange?.(url);
    }
  };

  const handleForward = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      const url = history[nextIdx];
      setCurrentUrl(url);
      setInputUrl(url);
      setIsLoading(true);
      onUrlChange?.(url);
    }
  };

  const handleReload = () => {
    setIsLoading(true);
    if (iframeRef.current) {
      const iframeSrc = iframeRef.current.src;
      iframeRef.current.src = '';
      setTimeout(() => {
        if (iframeRef.current) iframeRef.current.src = iframeSrc;
      }, 50);
    }
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputUrl.trim()) {
      navigateTo(inputUrl.trim());
    }
  };

  const handleOpenExternal = () => {
    window.open(currentUrl, '_blank', 'noopener,noreferrer');
  };

  if (!isOpen) return null;

  // Build proxy URL
  const proxySrc = `/api/browser/proxy?url=${encodeURIComponent(currentUrl)}${
    studentUsername ? `&username=${encodeURIComponent(studentUsername)}` : ''
  }`;

  const currentSiteConfig = findSiteByUrl(currentUrl);

  const getPortalIcon = (iconName: string) => {
    switch (iconName) {
      case 'GraduationCap':
        return <GraduationCap className="w-3.5 h-3.5 text-blue-600" />;
      case 'Award':
        return <Award className="w-3.5 h-3.5 text-purple-600" />;
      case 'FileText':
        return <FileText className="w-3.5 h-3.5 text-amber-600" />;
      case 'BookOpen':
        return <BookOpen className="w-3.5 h-3.5 text-emerald-600" />;
      default:
        return <Globe className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  return (
    <div
      className={`
        border-l border-slate-200 bg-white flex flex-col h-full z-10
        transition-all duration-300 ease-in-out shadow-xl
        ${isExpanded ? 'w-full md:w-[65vw]' : 'w-full md:w-[48vw] lg:w-[45vw]'}
      `}
    >
      {/* 1. Canvas Top Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-slate-50/90 gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleBack}
            disabled={historyIdx <= 0}
            title="Kembali"
            className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleForward}
            disabled={historyIdx >= history.length - 1}
            title="Maju"
            className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleReload}
            title="Muat ulang"
            className="p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 cursor-pointer transition-colors"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#185ba8]' : ''}`} />
          </button>
        </div>

        {/* URL Bar */}
        <form onSubmit={handleUrlSubmit} className="flex-1 max-w-xl flex items-center">
          <div className="w-full flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs shadow-2xs focus-within:border-[#185ba8] focus-within:ring-1 focus-within:ring-blue-100">
            <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
            <input
              type="text"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              placeholder="Cari di Google atau masukkan URL (kuliah.uajy.ac.id, dll)..."
              className="w-full bg-transparent text-slate-800 text-xs focus:outline-none truncate"
            />
            {isLoading ? (
              <span className="text-[10px] text-blue-600 font-medium animate-pulse shrink-0">
                Memuat...
              </span>
            ) : (
              <button type="submit" title="Buka URL" className="text-slate-400 hover:text-slate-700">
                <Search className="w-3 h-3 shrink-0" />
              </button>
            )}
          </div>
        </form>

        {/* Action Buttons: Expand, External, Close */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            title={isExpanded ? 'Kecilkan Panel' : 'Perbesar Split-screen'}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 cursor-pointer hidden sm:flex"
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={handleOpenExternal}
            title="Buka di Tab Browser Baru"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/80 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            title="Tutup Browser Samping"
            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Quick Portals Bar & Session Sync Indicator */}
      <div className="px-3 py-1.5 border-b border-slate-200/80 bg-white flex items-center justify-between gap-2 overflow-x-auto text-xs">
        {/* Quick Tabs */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 hidden lg:inline">
            Portals:
          </span>
          {UAJY_SITES_REGISTRY.map((site) => {
            const isActive = currentUrl.startsWith(site.url);
            return (
              <button
                key={site.id}
                onClick={() => navigateTo(site.url + (site.defaultPath || ''))}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-[#185ba8] font-semibold border border-blue-200/80 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {getPortalIcon(site.iconName)}
                <span>{site.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Status Indicators: AI Context & Session Sync */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="flex items-center gap-1 px-2 py-0.5 bg-blue-50/90 border border-blue-200/80 rounded-full text-[10px] font-semibold text-[#185ba8] shrink-0"
            title="AI Gemini terhubung dan dapat membaca konteks halaman ini secara langsung"
          >
            <Bot className="w-3 h-3 text-[#185ba8]" />
            <span className="hidden sm:inline">AI Browser Context</span>
          </div>

          {/* Session Synchronization Pill */}
          {isLoggedIn ? (
            <div
              className="flex items-center gap-1 px-2 py-0.5 bg-emerald-50 border border-emerald-200/80 rounded-full text-[10px] font-semibold text-emerald-700 shrink-0"
              title={`Sesi portal otomatis tersinkron untuk akun ${studentName || studentUsername}`}
            >
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              <span className="truncate max-w-[110px]">
                {studentName?.split(' ')[0] || studentUsername}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 rounded-full text-[10px] text-slate-500 shrink-0">
              <span>Mode Tamu</span>
            </div>
          )}
        </div>
      </div>

      {/* 3. Iframe Canvas Area */}
      <div className="flex-1 relative bg-slate-50 overflow-hidden">
        {isLoading && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-2xs flex flex-col items-center justify-center gap-2.5 z-10 transition-opacity">
            <div className="w-7 h-7 border-2 border-[#185ba8] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-600">
              Memuat {currentSiteConfig?.shortName || 'halaman'}...
            </p>
          </div>
        )}

        <iframe
          ref={iframeRef}
          src={proxySrc}
          title="Assisted Browser Canvas"
          onLoad={() => setIsLoading(false)}
          onError={() => setIsLoading(false)}
          className="w-full h-full border-0 bg-white"
        />
      </div>
    </div>
  );
};

export default AssistedBrowser;
