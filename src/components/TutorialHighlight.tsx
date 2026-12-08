import React, {
  useEffect,
  useState,
  useCallback,
  useLayoutEffect,
  useRef,
} from 'react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  KeyRound,
  MessageSquare,
  GraduationCap,
  SlidersHorizontal,
  PanelRightOpen,
  RefreshCw,
  CheckCircle2,
  BookOpen,
  Volume2,
  Layers,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  getSavedGeminiApiKey,
  saveGeminiApiKey,
} from '../services/geminiLiveService';

export type TutorialStepId =
  | 'composer'
  | 'campus-auth'
  | 'tools-settings'
  | 'artifacts'
  | 'api-key-guide';

export type ToolsPreviewMode = 'settings' | 'mcp';

export interface TutorialStep {
  id: TutorialStepId;
  targets?: string[]; // matches [data-tour="..."], combined into a union rect if multiple match
  fallbackTargets?: string[];
  preferredPlacement?: 'above' | 'below' | 'left' | 'right';
  title: string;
  subtitle: string;
  description: string;
  highlights?: string[];
  icon: React.ReactNode;
  isApiKeyGuide?: boolean;
}

interface TutorialHighlightProps {
  isOpen: boolean;
  initialStep?: number;
  isLoggedIn?: boolean;
  onClose: () => void;
  onStepChange?: (stepId: TutorialStepId, options?: { toolsPreview?: ToolsPreviewMode }) => void;
  onRetryConnect?: () => void;
  isServerConfigured?: boolean | null;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CardSize {
  width: number;
  height: number;
}

export const API_KEY_TUTORIAL_STEP_INDEX = 4;

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'composer',
    targets: ['chat-composer'],
    preferredPlacement: 'above',
    title: 'Percakapan Teks, Suara Live & Unggah Berkas',
    subtitle: 'Langkah 1 · Ruang Kerja Utama',
    description:
      'Ketik pertanyaan akademik langsung di sini, seret file PDF/PPTX/DOCX untuk diringkas otomatis, atau aktifkan mikrofon untuk berdialog langsung dengan Gemini Live.',
    highlights: [
      'Tekan Enter untuk mengirim, Shift + Enter untuk baris baru',
      'Klik ikon klip atau tarik berkas kuliah langsung ke layar',
      'Klik ikon mikrofon untuk interaksi suara real-time dua arah',
    ],
    icon: <MessageSquare className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'campus-auth',
    targets: ['sidebar-auth-popover', 'sidebar-auth'],
    fallbackTargets: ['login-modal-card', 'sidebar-auth'],
    preferredPlacement: 'right',
    title: 'Sinkronisasi Akun Kampus UAJY',
    subtitle: 'Langkah 2 · Kuliah, SIAKAD & SIKMA',
    description:
      'Kelola akun mahasiswa UAJY untuk menyinkronkan mata kuliah, jadwal mingguan, pengingat, dan tenggat tugas secara langsung. Seluruh riwayat obrolan tersimpan rapi di perangkat Anda.',
    highlights: [
      'Akses cepat Jadwal Kuliah, Pengingat & Alarm, dan Pengaturan Suara',
      'AI otomatis membantu memeriksa tenggat tugas Moodle dan mengunduh materi',
    ],
    icon: <GraduationCap className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'tools-settings',
    targets: ['settings-modal-card'],
    fallbackTargets: ['sidebar-tools'],
    preferredPlacement: 'right',
    title: 'Karakter Suara AI & Integrasi MCP',
    subtitle: 'Langkah 3 · Personalisasi & Alat',
    description:
      'Pilih karakter suara Gemini Live sesuai preferensi Anda (Zephyr, Puck, Kore, Charon, dan lainnya) atau beralih ke Alat MCP untuk mengelola endpoint akademik maupun kustom.',
    highlights: [
      'Ubah warna suara respons audio kapan saja secara langsung',
      'Tambahkan atau aktifkan endpoint alat eksternal melalui Integrasi MCP',
    ],
    icon: <SlidersHorizontal className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'artifacts',
    targets: ['artifacts-panel'],
    fallbackTargets: ['header-artifacts'],
    preferredPlacement: 'left',
    title: 'Panel Artifacts, Kuis & Browser Kampus',
    subtitle: 'Langkah 4 · Ruang Kerja Samping',
    description:
      'Saat AI membuat aplikasi web interaktif, kuis latihan, ringkasan dokumen LaTeX/PDF, atau membuka halaman portal kampus, panel ini otomatis terbuka berdampingan dengan obrolan.',
    highlights: [
      'Pratinjau langsung HTML interaktif, kuis pilihan ganda, slide PPTX, dan PDF',
      'Kelola folder berkas sesi, unduh ZIP, atau konversi dokumen di browser',
    ],
    icon: <PanelRightOpen className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'api-key-guide',
    title: 'Cara Mendapatkan & Memasang Gemini API Key',
    subtitle: 'Langkah 5 · Setup di Browser',
    description:
      'Setiap pengguna menggunakan Gemini API Key masing-masing yang disimpan secara lokal di browser (localStorage), sehingga server tidak menyimpan API Key Anda.',
    targets: ['sidebar-settings'],
    icon: <KeyRound className="w-4 h-4 text-[#185ba8]" />,
    isApiKeyGuide: true,
  },
];

function measureSelectorUnion(targets: string[]): SpotlightRect | null {
  let minLeft = Infinity;
  let minTop = Infinity;
  let maxRight = -Infinity;
  let maxBottom = -Infinity;
  let foundCount = 0;

  for (const name of targets) {
    const el = document.querySelector(`[data-tour="${name}"]`) as HTMLElement | null;
    if (!el) continue;
    const b = el.getBoundingClientRect();
    if (b.width < 4 || b.height < 4) continue;
    minLeft = Math.min(minLeft, b.left);
    minTop = Math.min(minTop, b.top);
    maxRight = Math.max(maxRight, b.right);
    maxBottom = Math.max(maxBottom, b.bottom);
    foundCount++;
  }

  if (foundCount === 0) return null;

  const pad = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.max(8, minLeft - pad);
  const top = Math.max(8, minTop - pad);
  const right = Math.min(vw - 8, maxRight + pad);
  const bottom = Math.min(vh - 8, maxBottom + pad);

  return {
    top,
    left,
    width: Math.max(16, right - left),
    height: Math.max(16, bottom - top),
  };
}

export const TutorialHighlight: React.FC<TutorialHighlightProps> = ({
  isOpen,
  initialStep = 0,
  isLoggedIn = false,
  onClose,
  onStepChange,
  onRetryConnect,
  isServerConfigured,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(initialStep);
  const [toolsPreview, setToolsPreview] = useState<ToolsPreviewMode>('settings');
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [cardSize, setCardSize] = useState<CardSize>({ width: 384, height: 320 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Reset step & sub-preview when opened
  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(0, Math.min(initialStep, TUTORIAL_STEPS.length - 1));
      setStepIndex(clamped);
      setToolsPreview('settings');
      setApiKeyInput(getSavedGeminiApiKey());
      setShowApiKey(false);
    }
  }, [isOpen, initialStep]);

  const currentStep = TUTORIAL_STEPS[stepIndex] || TUTORIAL_STEPS[0];

  // Resolve active DOM target selectors for the current step
  const getActiveSelectors = useCallback((): { primary: string[]; fallback: string[] } => {
    if (currentStep.id === 'campus-auth') {
      return isLoggedIn
        ? {
            primary: ['sidebar-auth-popover', 'sidebar-auth'],
            fallback: ['sidebar-auth'],
          }
        : {
            primary: ['login-modal-card'],
            fallback: ['sidebar-auth'],
          };
    }

    if (currentStep.id === 'tools-settings') {
      return toolsPreview === 'mcp'
        ? { primary: ['mcp-modal-card'], fallback: ['sidebar-tools'] }
        : { primary: ['settings-modal-card'], fallback: ['sidebar-tools'] };
    }

    return {
      primary: currentStep.targets || [],
      fallback: currentStep.fallbackTargets || [],
    };
  }, [currentStep, isLoggedIn, toolsPreview]);

  // Orchestrate automatic UI opening in App whenever step or toolsPreview changes
  useEffect(() => {
    if (!isOpen) return;
    onStepChange?.(currentStep.id, { toolsPreview });
  }, [isOpen, currentStep.id, toolsPreview, onStepChange]);

  const measureTarget = useCallback(() => {
    if (!isOpen || currentStep.isApiKeyGuide) {
      setRect(null);
      return;
    }

    const { primary, fallback } = getActiveSelectors();
    const measured =
      (primary.length > 0 ? measureSelectorUnion(primary) : null) ||
      (fallback.length > 0 ? measureSelectorUnion(fallback) : null);

    setRect(measured);
  }, [isOpen, currentStep.isApiKeyGuide, getActiveSelectors]);

  // Measure target immediately + after sidebar/panel/modal transitions finish
  useLayoutEffect(() => {
    if (!isOpen) return;
    measureTarget();

    const rafId = window.requestAnimationFrame(() => measureTarget());
    const t1 = window.setTimeout(measureTarget, 80);
    const t2 = window.setTimeout(measureTarget, 220);
    const t3 = window.setTimeout(measureTarget, 360);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isOpen, stepIndex, toolsPreview, isLoggedIn, measureTarget]);

  // Observe card's real rendered size so positioning never clips the bottom/right edges
  useLayoutEffect(() => {
    if (!isOpen) return;
    const node = cardRef.current;
    if (!node) return;

    const updateCardSize = () => {
      const box = node.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.width - box.width) > 1 || Math.abs(prev.height - box.height) > 1
            ? { width: box.width, height: box.height }
            : prev
        );
      }
    };

    updateCardSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateCardSize);
      observer.observe(node);
      return () => observer.disconnect();
    }
  }, [isOpen, stepIndex, toolsPreview, isServerConfigured]);

  // Keep spotlight & viewport synced on window resize or scroll
  useEffect(() => {
    if (!isOpen) return;
    const handleUpdate = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      measureTarget();
    };
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [isOpen, measureTarget]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(prev + 1, TUTORIAL_STEPS.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const progressPct = ((stepIndex + 1) / TUTORIAL_STEPS.length) * 100;
  const isCentered = currentStep.isApiKeyGuide || !rect;

  // Deterministic, viewport-clamped placement using REAL measured card dimensions
  const getPositionedCardStyle = (): React.CSSProperties => {
    if (!rect) return {};

    const vw = viewport.width;
    const vh = viewport.height;
    const pad = 16;
    const gap = 16;

    const maxCardWidth = Math.min(392, vw - pad * 2);
    const cw = Math.min(cardSize.width || maxCardWidth, maxCardWidth);
    const maxCardHeight = vh - pad * 2;
    const ch = Math.min(cardSize.height || 310, maxCardHeight);

    const clampX = (x: number) => Math.max(pad, Math.min(x, vw - cw - pad));
    const clampY = (y: number) => Math.max(pad, Math.min(y, vh - ch - pad));

    const spaceRight = vw - (rect.left + rect.width) - gap - pad;
    const spaceLeft = rect.left - gap - pad;
    const spaceAbove = rect.top - gap - pad;
    const spaceBelow = vh - (rect.top + rect.height) - gap - pad;

    const placeRight = () => ({
      left: clampX(rect.left + rect.width + gap),
      top: clampY(rect.top + rect.height / 2 - ch / 2),
    });

    const placeLeft = () => ({
      left: clampX(rect.left - cw - gap),
      top: clampY(rect.top + rect.height / 2 - ch / 2),
    });

    const placeAbove = () => ({
      left: clampX(rect.left + rect.width / 2 - cw / 2),
      top: clampY(rect.top - ch - gap),
    });

    const placeBelow = () => ({
      left: clampX(rect.left + rect.width / 2 - cw / 2),
      top: clampY(rect.top + rect.height + gap),
    });

    const fits: Record<'right' | 'left' | 'above' | 'below', boolean> = {
      right: spaceRight >= cw,
      left: spaceLeft >= cw,
      above: spaceAbove >= ch,
      below: spaceBelow >= ch,
    };

    const order: Array<'right' | 'left' | 'above' | 'below'> = [];
    if (currentStep.preferredPlacement) {
      order.push(currentStep.preferredPlacement);
    }
    for (const side of ['right', 'left', 'above', 'below'] as const) {
      if (!order.includes(side)) order.push(side);
    }

    for (const side of order) {
      if (fits[side]) {
        const pos =
          side === 'right'
            ? placeRight()
            : side === 'left'
            ? placeLeft()
            : side === 'above'
            ? placeAbove()
            : placeBelow();
        return {
          top: `${Math.round(pos.top)}px`,
          left: `${Math.round(pos.left)}px`,
          maxHeight: `${Math.round(maxCardHeight)}px`,
        };
      }
    }

    // Fallback for tighter screens (e.g., centered modal open on a 1024px laptop):
    // Dock cleanly at the bottom-right (or bottom-center on mobile) so it never clips off-screen
    const dockedLeft = vw >= 768 ? vw - cw - pad : (vw - cw) / 2;
    const dockedTop = vh - ch - pad;

    return {
      top: `${Math.round(clampY(dockedTop))}px`,
      left: `${Math.round(clampX(dockedLeft))}px`,
      maxHeight: `${Math.round(maxCardHeight)}px`,
    };
  };

  const cardInner = (
    <div
      ref={cardRef}
      key={currentStep.id}
      style={isCentered ? { maxHeight: 'calc(100dvh - 2rem)' } : getPositionedCardStyle()}
      className={`${
        isCentered ? 'relative pointer-events-auto' : 'fixed z-[72]'
      } bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/85 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] flex flex-col overflow-hidden animate-soft-enter ${
        currentStep.isApiKeyGuide
          ? 'w-full max-w-xl'
          : 'w-[calc(100vw-2rem)] max-w-[392px]'
      }`}
    >
      {/* Top Progress Hairline (Pinned) */}
      <div className="h-1 w-full bg-slate-100 shrink-0">
        <div
          className="h-full bg-[#185ba8] transition-all duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Header (Pinned) */}
      <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3 border-b border-slate-100 shrink-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#185ba8]/[0.08] flex items-center justify-center shrink-0 mt-0.5">
            {currentStep.icon}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 tabular-nums">
              {currentStep.subtitle}
            </p>
            <h2 className="text-[15px] font-semibold text-slate-900 tracking-tight mt-0.5 leading-snug">
              {currentStep.title}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panduan"
          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body (Guaranteed never to push footer off-screen) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
        <p className="text-[13px] text-slate-600 leading-relaxed">
          {currentStep.description}
        </p>

        {/* Interactive Live Preview Switcher on Step 3 (Suara AI vs Alat MCP) */}
        {currentStep.id === 'tools-settings' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
            <button
              type="button"
              onClick={() => setToolsPreview('settings')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                toolsPreview === 'settings'
                  ? 'bg-white text-[#185ba8] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Panel Suara AI</span>
            </button>
            <button
              type="button"
              onClick={() => setToolsPreview('mcp')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                toolsPreview === 'mcp'
                  ? 'bg-white text-[#185ba8] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Panel Alat MCP</span>
            </button>
          </div>
        )}

        {/* Standard Step Highlights */}
        {currentStep.highlights && (
          <ul className="space-y-2 pt-0.5">
            {currentStep.highlights.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-[13px] text-slate-700 leading-snug"
              >
                <CheckCircle2 className="w-4 h-4 text-[#185ba8] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Dedicated Client-Side Gemini API Key Guide */}
        {currentStep.isApiKeyGuide && (
          <div className="space-y-2.5">
            {isServerConfigured !== null && isServerConfigured !== undefined && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                  isServerConfigured
                    ? 'bg-emerald-50/75 border-emerald-200/80 text-emerald-800'
                    : 'bg-amber-50/85 border-amber-200/80 text-amber-900'
                }`}
              >
                {isServerConfigured
                  ? 'Status: Gemini API Key sudah terpasang di browser dan siap digunakan.'
                  : 'Status: Gemini API Key belum diisi di browser Anda.'}
              </div>
            )}

            <ol className="space-y-2">
              <li className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    01. Buka Google AI Studio
                  </span>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#185ba8] hover:text-[#0e2e5c] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Buka AI Studio</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Masuk menggunakan akun Google Anda di halaman{' '}
                  <span className="font-mono text-[11px] text-slate-800">
                    aistudio.google.com/apikey
                  </span>
                  .
                </p>
              </li>

              <li className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70">
                <p className="text-xs font-semibold text-slate-900">
                  02. Buat &amp; Salin API Key Baru
                </p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Klik tombol <span className="font-semibold text-slate-800">Create API key</span>, pilih proyek Google Cloud Anda (atau buat baru), lalu salin kunci API yang tampil.
                </p>
              </li>

              <li className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70 space-y-2">
                <p className="text-xs font-semibold text-slate-900">
                  03. Isi Gemini API Key Anda (Disimpan di Browser)
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tempelkan API Key Anda langsung di bawah ini atau melalui menu{' '}
                  <span className="font-semibold text-slate-800">Pengaturan API Key</span> di akun sidebar. Kunci disimpan di <code className="font-mono text-[11px]">localStorage</code> browser Anda dan tidak pernah disimpan di server.
                </p>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder="Tempel Gemini API Key (AIzaSy...)"
                      autoComplete="off"
                      className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      aria-label={showApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      saveGeminiApiKey(apiKeyInput);
                      onRetryConnect?.();
                      onClose();
                    }}
                    disabled={!apiKeyInput.trim()}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#185ba8] hover:bg-[#134a8a] disabled:opacity-45 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Simpan &amp; Aktifkan
                  </button>
                </div>
              </li>

              <li className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/70">
                <p className="text-xs font-semibold text-slate-900">
                  04. Hubungkan Ulang Sesi Live
                </p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Setelah kunci API tersimpan di browser, klik tombol{' '}
                  <span className="font-semibold text-slate-800">Hubungkan Ulang</span> di bawah agar asisten langsung aktif.
                </p>
              </li>
            </ol>
          </div>
        )}
      </div>

      {/* Step Navigation Footer (Pinned) */}
      <div className="px-5 py-3 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
        {/* Step dots / quick jump */}
        <div className="flex items-center gap-1.5">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Langkah ${idx + 1}: ${s.title}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'w-5 bg-[#185ba8]'
                  : 'w-1.5 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isFirst ? (
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex(API_KEY_TUTORIAL_STEP_INDEX)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#185ba8] hover:bg-[#185ba8]/[0.08] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Info API Key</span>
            </button>
          )}

          {isLast ? (
            <div className="flex items-center gap-2">
              {onRetryConnect && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRetryConnect();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#185ba8] hover:bg-[#134a8a] rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Hubungkan Ulang</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Selesai
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.min(prev + 1, TUTORIAL_STEPS.length - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#185ba8] hover:bg-[#134a8a] rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              <span>Lanjut</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label={currentStep.title}
    >
      {/* Ambient Backdrop / Spotlight Cutout */}
      {rect && !currentStep.isApiKeyGuide ? (
        <>
          <div
            className="fixed inset-0 z-[70] cursor-pointer"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            className="fixed z-[71] rounded-2xl pointer-events-none transition-all duration-300 ease-out ring-2 ring-white/95"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow:
                '0 0 0 9999px rgba(15, 23, 42, 0.5), 0 0 0 6px rgba(24, 91, 168, 0.25)',
            }}
          />
        </>
      ) : (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/45 backdrop-blur-[3px] transition-opacity duration-200"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Centered Flex Wrapper (zero transform collision) vs Positioned Card */}
      {isCentered ? (
        <div className="fixed inset-0 z-[72] flex items-center justify-center p-4 pointer-events-none">
          {cardInner}
        </div>
      ) : (
        cardInner
      )}
    </div>
  );
};

export default TutorialHighlight;
