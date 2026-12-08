import React, { useEffect, useState, useCallback, useLayoutEffect } from 'react';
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
} from 'lucide-react';

export interface TutorialStep {
  id: string;
  target?: string; // matches [data-tour="..."]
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
  onClose: () => void;
  onRetryConnect?: () => void;
  isServerConfigured?: boolean | null;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const API_KEY_TUTORIAL_STEP_INDEX = 4;

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'composer',
    target: 'chat-composer',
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
    target: 'sidebar-auth',
    title: 'Sinkronisasi Akun Kampus UAJY',
    subtitle: 'Langkah 2 · Kuliah, SIAKAD & SIKMA',
    description:
      'Masuk dengan akun mahasiswa UAJY untuk menyinkronkan mata kuliah, jadwal mingguan, dan tenggat tugas secara langsung. Seluruh riwayat obrolan tersimpan rapi di perangkat Anda.',
    highlights: [
      'Akses otomatis tugas Moodle, jadwal kuliah, KRS, dan SPAMA',
      'AI dapat membantu memeriksa tenggat tugas terdekat dan mengunduh materi',
    ],
    icon: <GraduationCap className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'tools-settings',
    target: 'sidebar-tools',
    title: 'Karakter Suara AI & Integrasi MCP',
    subtitle: 'Langkah 3 · Personalisasi & Alat',
    description:
      'Pilih karakter suara Gemini Live sesuai preferensi Anda (Zephyr, Puck, Kore, Charon, dan lainnya) serta kelola endpoint MCP akademik maupun kustom dari menu ini.',
    highlights: [
      'Ubah karakter suara respons audio kapan saja',
      'Tambahkan atau aktifkan endpoint alat eksternal melalui Integrasi MCP',
    ],
    icon: <SlidersHorizontal className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'artifacts',
    target: 'header-artifacts',
    title: 'Panel Artifacts, Kuis & Browser Kampus',
    subtitle: 'Langkah 4 · Ruang Kerja Samping',
    description:
      'Saat AI membuat aplikasi web interaktif, kuis latihan, ringkasan dokumen LaTeX/PDF, atau membuka halaman portal kampus, hasilnya tampil berdampingan di Panel Artifacts.',
    highlights: [
      'Pratinjau langsung HTML interaktif, kuis pilihan ganda, dan berkas dokumen',
      'Unduh arsip ZIP atau konversi dokumen langsung dari browser',
    ],
    icon: <PanelRightOpen className="w-4 h-4 text-[#185ba8]" />,
  },
  {
    id: 'api-key-guide',
    title: 'Cara Mendapatkan & Memasang Gemini API Key',
    subtitle: 'Langkah 5 · Konfigurasi Server',
    description:
      'Demi keamanan seluruh pengguna, kunci Gemini API disimpan dan dijalankan sepenuhnya di sisi server melalui variabel lingkungan GEMINI_API_KEY (bukan di browser).',
    icon: <KeyRound className="w-4 h-4 text-[#185ba8]" />,
    isApiKeyGuide: true,
  },
];

export const TutorialHighlight: React.FC<TutorialHighlightProps> = ({
  isOpen,
  initialStep = 0,
  onClose,
  onRetryConnect,
  isServerConfigured,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(initialStep);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(0, Math.min(initialStep, TUTORIAL_STEPS.length - 1));
      setStepIndex(clamped);
    }
  }, [isOpen, initialStep]);

  const currentStep = TUTORIAL_STEPS[stepIndex] || TUTORIAL_STEPS[0];

  const measureTarget = useCallback(() => {
    if (!isOpen || !currentStep.target) {
      setRect(null);
      return;
    }

    const el = document.querySelector(`[data-tour="${currentStep.target}"]`) as HTMLElement | null;
    if (!el) {
      setRect(null);
      return;
    }

    const bounds = el.getBoundingClientRect();
    if (bounds.width < 4 || bounds.height < 4) {
      setRect(null);
      return;
    }

    const pad = 8;
    setRect({
      top: Math.max(8, bounds.top - pad),
      left: Math.max(8, bounds.left - pad),
      width: Math.min(window.innerWidth - 16, bounds.width + pad * 2),
      height: Math.min(window.innerHeight - 16, bounds.height + pad * 2),
    });
  }, [isOpen, currentStep.target]);

  useLayoutEffect(() => {
    measureTarget();
  }, [measureTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const handleUpdate = () => measureTarget();
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [isOpen, measureTarget]);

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

  // Calculate smart popover position relative to spotlight target
  const getCardPositionStyle = (): React.CSSProperties => {
    if (!rect || currentStep.isApiKeyGuide) {
      return {
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }

    const cardWidth = Math.min(400, window.innerWidth - 32);
    const cardHeightEst = 290;
    const gap = 16;

    // Prefer placing above if target is near the bottom (e.g., composer or sidebar bottom)
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const spaceRight = window.innerWidth - (rect.left + rect.width);

    // If target is in the left sidebar and there's room to the right on desktop
    if (rect.left < 120 && rect.width < 340 && spaceRight >= cardWidth + gap + 16) {
      const idealTop = Math.min(
        Math.max(16, rect.top + rect.height / 2 - cardHeightEst / 2),
        window.innerHeight - cardHeightEst - 16
      );
      return {
        top: `${idealTop}px`,
        left: `${rect.left + rect.width + gap}px`,
      };
    }

    // Center horizontally relative to spotlight, clamped inside viewport
    const clampedLeft = Math.min(
      Math.max(16, rect.left + rect.width / 2 - cardWidth / 2),
      window.innerWidth - cardWidth - 16
    );

    if (spaceAbove >= cardHeightEst + gap) {
      return {
        bottom: `${window.innerHeight - rect.top + gap}px`,
        left: `${clampedLeft}px`,
      };
    }

    if (spaceBelow >= cardHeightEst + gap) {
      return {
        top: `${rect.top + rect.height + gap}px`,
        left: `${clampedLeft}px`,
      };
    }

    return {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
    };
  };

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={currentStep.title}
    >
      {/* Ambient Backdrop / Spotlight Cutout */}
      {rect && !currentStep.isApiKeyGuide ? (
        <>
          <div
            className="fixed inset-0 cursor-pointer"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            className="fixed rounded-2xl pointer-events-none transition-all duration-300 ease-out ring-2 ring-white/90"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow:
                '0 0 0 9999px rgba(15, 23, 42, 0.48), 0 0 0 6px rgba(24, 91, 168, 0.25)',
            }}
          />
        </>
      ) : (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-[3px] transition-opacity duration-200"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Floating Frosted Tutorial Card */}
      <div
        className={`fixed z-50 bg-white/96 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] overflow-hidden animate-soft-enter ${
          currentStep.isApiKeyGuide
            ? 'w-[calc(100vw-2rem)] max-w-xl max-h-[88vh] flex flex-col'
            : 'w-[calc(100vw-2rem)] max-w-[400px]'
        }`}
        style={getCardPositionStyle()}
      >
        {/* Top Progress Hairline */}
        <div className="h-1 w-full bg-slate-100">
          <div
            className="h-full bg-[#185ba8] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Header */}
        <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#185ba8]/[0.08] flex items-center justify-center shrink-0 mt-0.5">
              {currentStep.icon}
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                {currentStep.subtitle}
              </p>
              <h2 className="text-base font-semibold text-slate-900 tracking-tight mt-0.5 leading-snug">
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

        {/* Body */}
        <div className="px-5 py-4 overflow-y-auto space-y-4">
          <p className="text-[13px] text-slate-600 leading-relaxed">
            {currentStep.description}
          </p>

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

          {/* Dedicated Server Gemini API Key Guide */}
          {currentStep.isApiKeyGuide && (
            <div className="space-y-3">
              {/* Live server configuration indicator (read-only informational state) */}
              {isServerConfigured !== null && isServerConfigured !== undefined && (
                <div
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
                    isServerConfigured
                      ? 'bg-emerald-50/70 border-emerald-200/80 text-emerald-800'
                      : 'bg-amber-50/80 border-amber-200/80 text-amber-900'
                  }`}
                >
                  <span className="font-medium">
                    {isServerConfigured
                      ? 'Status server: GEMINI_API_KEY sudah terdeteksi dan siap digunakan.'
                      : 'Status server: GEMINI_API_KEY belum terdeteksi di environment server.'}
                  </span>
                </div>
              )}

              <ol className="space-y-2.5">
                <li className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70">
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
                    Masuk menggunakan akun Google Anda di halaman <span className="font-mono text-[11px] text-slate-800">aistudio.google.com/apikey</span>.
                  </p>
                </li>

                <li className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70">
                  <p className="text-xs font-semibold text-slate-900">
                    02. Buat &amp; Salin API Key Baru
                  </p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Klik tombol <span className="font-semibold text-slate-800">Create API key</span>, pilih proyek Google Cloud Anda (atau buat baru), lalu salin kunci API yang tampil.
                  </p>
                </li>

                <li className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70">
                  <p className="text-xs font-semibold text-slate-900">
                    03. Pasang sebagai Environment Variable Server
                  </p>
                  <div className="text-xs text-slate-600 mt-1 space-y-1.5 leading-relaxed">
                    <p>
                      <span className="font-medium text-slate-800">Di AI Studio:</span> Buka panel{' '}
                      <span className="font-semibold text-slate-800">Settings &gt; Secrets</span> dan atur nilai{' '}
                      <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-800">
                        GEMINI_API_KEY
                      </code>
                      .
                    </p>
                    <p>
                      <span className="font-medium text-slate-800">Di Docker / Server Mandiri:</span> Tambahkan{' '}
                      <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-800">
                        GEMINI_API_KEY=kunci_anda
                      </code>{' '}
                      pada file <code className="font-mono text-[11px]">.env</code> server lalu jalankan ulang container.
                    </p>
                  </div>
                </li>

                <li className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70">
                  <p className="text-xs font-semibold text-slate-900">
                    04. Hubungkan Ulang Sesi Live
                  </p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Setelah server memuat kunci tersebut, klik tombol <span className="font-semibold text-slate-800">Hubungkan Ulang</span> di bawah agar asisten langsung aktif.
                  </p>
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Step Navigation Footer */}
        <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-3">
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
    </div>
  );
};

export default TutorialHighlight;
