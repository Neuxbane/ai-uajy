import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  Paperclip,
  Mic,
  MicOff,
  User,
  Wrench,
  Volume2,
  Upload,
  Loader2,
  AlertCircle,
  RefreshCw,
  BookOpen,
  X,
  ClipboardList,
  FileText,
  GraduationCap,
  CalendarClock,
} from 'lucide-react';
import type {
  ConversationTurn,
  LiveAssistantStatus,
  LiveErrorCode,
  StudentContext,
} from '../services/geminiLiveService';
import MarkdownRenderer from './MarkdownRenderer';

export interface LiveConnectionError {
  code: LiveErrorCode;
  title: string;
  message: string;
  timestamp: number;
}

interface ChatCenterProps {
  isLoggedIn: boolean;
  student: StudentContext | null;
  turns: ConversationTurn[];
  liveStatus: LiveAssistantStatus;
  liveError: LiveConnectionError | null;
  onDismissError?: () => void;
  onRetryConnect?: () => void;
  onOpenApiKeyGuide?: () => void;
  onOpenTutorial?: () => void;
  streamText: string;
  isMicActive: boolean;
  onToggleMic: () => void;
  onSendMessage: (text: string) => void;
  onUploadFiles?: (files: FileList | File[], extraComment?: string) => Promise<void>;
  onOpenBrowserUrl?: (url: string, title?: string) => void;
  inputVolume: number;
  outputVolume: number;
}

const QUICK_PROMPTS = [
  {
    title: 'Periksa Tugas & Tenggat',
    desc: 'Lihat tugas Kuliah UAJY paling dekat beserta prioritasnya',
    prompt: 'Tolong cek daftar tugas kuliah saya yang paling dekat tenggatnya dan bantu prioritaskan.',
    icon: ClipboardList,
  },
  {
    title: 'Ringkas Materi Kuliah',
    desc: 'Ubah slide PPTX atau dokumen PDF menjadi catatan terstruktur',
    prompt: 'Saya ingin merangkum materi kuliah menjadi catatan belajar yang rapi. Format apa saja yang bisa saya unggah?',
    icon: FileText,
  },
  {
    title: 'Buat Kuis Latihan Interaktif',
    desc: 'Latihan soal pilihan ganda otomatis di Panel Artifacts',
    prompt: 'Buatkan kuis latihan interaktif 5 soal pilihan ganda tentang dasar algoritma dan struktur data.',
    icon: GraduationCap,
  },
  {
    title: 'Ringkasan Jadwal Mingguan',
    desc: 'Susun rencana belajar mingguan berdasarkan jadwal kelas',
    prompt: 'Tampilkan ringkasan jadwal kuliah saya minggu ini dan bantu susun rencana belajar yang efektif.',
    icon: CalendarClock,
  },
];

export const ChatCenter: React.FC<ChatCenterProps> = ({
  isLoggedIn,
  student,
  turns,
  liveStatus,
  liveError,
  onDismissError,
  onRetryConnect,
  onOpenApiKeyGuide,
  onOpenTutorial,
  streamText,
  isMicActive,
  onToggleMic,
  onSendMessage,
  onUploadFiles,
  onOpenBrowserUrl,
  inputVolume,
  outputVolume,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const dragCounterRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, streamText]);

  const handleSend = () => {
    if (!inputValue.trim()) return;
    onSendMessage(inputValue.trim());
    setInputValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDraggingOver(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);

    const droppedFiles = e.dataTransfer.files;
    if (droppedFiles && droppedFiles.length > 0) {
      if (onUploadFiles) {
        setIsUploading(true);
        try {
          await onUploadFiles(droppedFiles, inputValue.trim() || undefined);
          setInputValue('');
        } catch (err) {
          console.error('Gagal mengunggah berkas drop:', err);
        } finally {
          setIsUploading(false);
        }
      }
      return;
    }

    const droppedText =
      e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list');
    if (droppedText) {
      setInputValue((prev) => (prev ? `${prev}\n${droppedText}` : droppedText));
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0 && onUploadFiles) {
      setIsUploading(true);
      try {
        await onUploadFiles(files, inputValue.trim() || undefined);
        setInputValue('');
      } catch (err) {
        console.error('Gagal mengunggah berkas:', err);
      } finally {
        setIsUploading(false);
        e.target.value = '';
      }
    }
  };

  const displayName = student?.fullName?.trim() || '';
  const hasConversation = turns.length > 0;
  const isApiKeyIssue =
    liveError?.code === 'MISSING_API_KEY' ||
    liveError?.code === 'AUTH_ERROR' ||
    liveError?.code === 'QUOTA_ERROR';

  const statusLabel: Record<LiveAssistantStatus, string> = {
    connected: 'Gemini Live siap',
    listening: 'Mendengarkan suara Anda...',
    thinking: 'Sedang memproses...',
    speaking: 'Menjawab melalui audio...',
    executing_tool: 'Menjalankan alat kampus...',
    connecting: 'Menghubungkan ke server Live...',
    disconnected: 'Belum terhubung',
  };

  const statusDotColor: Record<LiveAssistantStatus, string> = {
    connected: 'bg-emerald-500',
    listening: 'bg-[#185ba8]',
    thinking: 'bg-amber-500',
    speaking: 'bg-[#185ba8]',
    executing_tool: 'bg-indigo-500',
    connecting: 'bg-amber-400',
    disconnected: 'bg-slate-300',
  };

  return (
    <main
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex-1 min-w-0 flex flex-col justify-between ambient-workspace overflow-hidden px-4 sm:px-6 py-4 relative"
    >
      {/* Drag & Drop Frosted Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-3 bg-[#185ba8]/[0.08] backdrop-blur-sm border-2 border-dashed border-[#185ba8]/60 rounded-2xl z-50 flex flex-col items-center justify-center pointer-events-none transition-opacity duration-200">
          <div className="p-6 bg-white/95 shadow-[0_16px_48px_-12px_rgba(15,23,42,0.18)] rounded-2xl flex flex-col items-center gap-3 border border-slate-200/80 text-center max-w-sm">
            <div className="w-12 h-12 rounded-2xl bg-[#185ba8]/[0.08] text-[#185ba8] flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Lepaskan berkas untuk mengunggah
              </p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Berkas akan disimpan ke sesi ini dan siap dianalisis oleh UAJY AI.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Top Live Connection Strip */}
      <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-3 px-1 pb-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotColor[liveStatus]}`}
            aria-hidden="true"
          />
          <span className="truncate font-medium">{statusLabel[liveStatus]}</span>

          {liveStatus === 'disconnected' && onRetryConnect && (
            <>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                onClick={onRetryConnect}
                className="text-[#185ba8] hover:text-[#0e2e5c] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Hubungkan ulang
              </button>
            </>
          )}
        </div>

        {/* Subtle Live Audio Meter when mic/speaker is active */}
        {(inputVolume > 0 || outputVolume > 0 || isMicActive) && (
          <div className="flex items-center gap-2 text-xs text-[#185ba8] font-medium shrink-0 animate-soft-enter">
            <Volume2 className="w-3.5 h-3.5" />
            <div className="flex items-center gap-0.5 h-3.5">
              {[0.3, 0.65, 0.95, 0.5, 0.8].map((h, i) => (
                <div
                  key={i}
                  className="w-0.5 bg-[#185ba8] rounded-full transition-all duration-75"
                  style={{
                    height: `${Math.max(
                      3,
                      (outputVolume > 0 ? outputVolume : inputVolume) * 14 * h + 3
                    )}px`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Soft Ambient Error Notice (Surfaces Server & Live Errors Cleanly in UI) */}
      {liveError && (
        <div
          role="alert"
          className="max-w-3xl w-full mx-auto mb-3 bg-white/92 backdrop-blur-xl border border-amber-200/85 rounded-2xl p-4 shadow-[0_10px_28px_-14px_rgba(180,83,9,0.18)] animate-soft-enter shrink-0"
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
              <AlertCircle className="w-4 h-4" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-slate-900 leading-snug">
                  {liveError.title}
                </h3>
                {onDismissError && (
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Tutup pemberitahuan"
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0 -mt-1 -mr-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {liveError.message}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                {isApiKeyIssue && onOpenApiKeyGuide && (
                  <button
                    type="button"
                    onClick={onOpenApiKeyGuide}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#185ba8] hover:bg-[#134a8a] transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Panduan API Key</span>
                  </button>
                )}

                {onRetryConnect && (
                  <button
                    type="button"
                    onClick={onRetryConnect}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100/90 hover:bg-slate-200/80 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Coba Hubungkan Ulang</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Uploading Status Bar */}
      {isUploading && (
        <div className="max-w-3xl w-full mx-auto mb-3 px-4 py-2.5 bg-white/90 border border-slate-200/80 rounded-xl flex items-center justify-between text-xs text-slate-700 shadow-xs shrink-0 animate-soft-enter">
          <div className="flex items-center gap-2 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#185ba8]" />
            <span>Mengunggah dan menyiapkan analisis berkas...</span>
          </div>
          <span className="text-[11px] text-slate-400">Mohon tunggu</span>
        </div>
      )}

      {/* Main Content: Welcoming Empty State OR Conversation Thread */}
      {!hasConversation ? (
        <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col justify-center items-center overflow-y-auto py-4">
          <div className="w-full flex flex-col items-center text-center animate-soft-enter">
            {/* Soft Emblem Halo */}
            <div className="w-20 h-20 rounded-3xl bg-white/92 border border-slate-200/70 shadow-[0_14px_36px_-14px_rgba(24,91,168,0.16)] flex items-center justify-center mb-5 p-3.5">
              <img
                src="/assets/uajy-logo-only.png"
                referrerPolicy="no-referrer"
                alt="Universitas Atma Jaya Yogyakarta"
                className="w-full h-full object-contain select-none"
              />
            </div>

            <h1 className="text-2xl sm:text-[30px] font-semibold text-slate-900 tracking-tight [text-wrap:balance] max-w-xl">
              {isLoggedIn && displayName ? (
                <>
                  Selamat Datang, <span className="text-[#185ba8]">{displayName}</span>
                </>
              ) : (
                <>
                  Selamat Datang di <span className="text-[#185ba8]">UAJY AI</span>
                </>
              )}
            </h1>

            <p className="text-[13px] sm:text-sm text-slate-500 max-w-lg mt-2.5 leading-relaxed">
              Ruang kerja akademik cerdas Universitas Atma Jaya Yogyakarta. Kelola tugas kuliah,
              ringkas dokumen, dan berdialog secara langsung dengan asisten suara real-time.
            </p>

            {/* Quick-Start Prompt Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full mt-7 text-left">
              {QUICK_PROMPTS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => onSendMessage(item.prompt)}
                    className="group p-3.5 rounded-2xl bg-white/82 hover:bg-white border border-slate-200/75 hover:border-[#185ba8]/30 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_24px_-14px_rgba(24,91,168,0.18)] transition-all duration-150 hover:-translate-y-0.5 cursor-pointer flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#185ba8]/[0.07] group-hover:bg-[#185ba8]/[0.12] text-[#185ba8] flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-800 group-hover:text-[#0e2e5c] transition-colors">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 leading-snug line-clamp-2">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#185ba8] transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Baru pertama kali? Lihat panduan interaktif &amp; konfigurasi API key</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl w-full mx-auto flex-1 overflow-y-auto space-y-5 px-1 py-3">
          {turns.map((turn) => {
            if (turn.role === 'user') {
              return (
                <div
                  key={turn.id}
                  className="flex items-start justify-end gap-2.5 animate-soft-enter"
                >
                  <div className="max-w-xl bg-[#185ba8] text-white px-4 py-3 rounded-2xl rounded-br-sm shadow-[0_4px_14px_-6px_rgba(24,91,168,0.45)] text-[13px] sm:text-sm leading-relaxed whitespace-pre-wrap">
                    {turn.text}
                  </div>
                  <div className="w-7 h-7 rounded-full bg-slate-200/80 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                </div>
              );
            }

            if (turn.role === 'tool') {
              return (
                <div
                  key={turn.id}
                  className="flex items-center gap-2 text-xs text-slate-500 pl-9 animate-soft-enter"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#185ba8] shrink-0" />
                  <span className="font-medium text-slate-600">
                    {turn.toolAction || 'Menjalankan aksi sistem'}
                  </span>
                </div>
              );
            }

            return (
              <div key={turn.id} className="flex items-start gap-2.5 animate-soft-enter">
                <div className="w-7 h-7 rounded-full bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <img
                    src="/assets/uajy-logo-only.png"
                    referrerPolicy="no-referrer"
                    alt="UAJY AI"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="max-w-2xl bg-white/95 border border-slate-200/75 px-4 py-3 rounded-2xl rounded-tl-sm shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[13px] sm:text-sm text-slate-800 leading-relaxed">
                  <MarkdownRenderer content={turn.text || ''} onOpenUrl={onOpenBrowserUrl} />
                </div>
              </div>
            );
          })}

          {/* Streaming Model Response */}
          {streamText && (
            <div className="flex items-start gap-2.5 animate-soft-enter">
              <div className="w-7 h-7 rounded-full bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                <img
                  src="/assets/uajy-logo-only.png"
                  referrerPolicy="no-referrer"
                  alt="UAJY AI"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="max-w-2xl bg-white/95 border border-[#185ba8]/25 px-4 py-3 rounded-2xl rounded-tl-sm shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[13px] sm:text-sm text-slate-800 leading-relaxed">
                <MarkdownRenderer content={streamText} onOpenUrl={onOpenBrowserUrl} />
                <span className="inline-block w-1.5 h-4 bg-[#185ba8] ml-1 animate-pulse align-middle rounded-xs" />
              </div>
            </div>
          )}

          {/* Soft Thinking State */}
          {liveStatus === 'thinking' && !streamText && (
            <div className="flex items-start gap-2.5 animate-soft-enter">
              <div className="w-7 h-7 rounded-full bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0 mt-0.5">
                <img
                  src="/assets/uajy-logo-only.png"
                  referrerPolicy="no-referrer"
                  alt="UAJY AI"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="bg-white/90 border border-slate-200/75 px-4 py-2.5 rounded-2xl text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 text-[#185ba8] animate-spin" />
                <span>UAJY AI sedang menyusun jawaban...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Floating Frosted Ambient Composer */}
      <div className="max-w-3xl w-full mx-auto pt-3 shrink-0">
        <div
          data-tour="chat-composer"
          className="relative bg-white/92 backdrop-blur-xl rounded-2xl border border-slate-200/85 shadow-[0_10px_34px_-14px_rgba(15,23,42,0.12)] focus-within:border-[#185ba8]/50 focus-within:ring-4 focus-within:ring-[#185ba8]/[0.08] transition-all duration-150"
        >
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder="Tanyakan apa saja seputar kuliah, tugas, atau materi UAJY..."
            className="w-full px-4 pt-3.5 pb-1.5 text-[13px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none resize-none bg-transparent leading-relaxed"
          />

          <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
            <div className="flex items-center gap-1">
              <input
                type="file"
                ref={fileInputRef}
                multiple
                onChange={handleFileInputChange}
                className="hidden"
              />
              <button
                type="button"
                data-tour="chat-attach"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Lampirkan berkas ke sesi chat ini"
                aria-label="Lampirkan berkas"
                className="h-9 px-2.5 inline-flex items-center gap-1.5 text-slate-500 hover:text-[#185ba8] hover:bg-[#185ba8]/[0.06] rounded-xl transition-colors cursor-pointer disabled:opacity-50 text-xs font-medium"
              >
                <Paperclip className="w-4 h-4" />
                <span className="hidden sm:inline">Lampirkan</span>
              </button>

              <button
                type="button"
                data-tour="chat-mic"
                onClick={onToggleMic}
                title={isMicActive ? 'Matikan Mikrofon' : 'Aktifkan Suara Live Mikrofon'}
                aria-label={isMicActive ? 'Matikan Mikrofon' : 'Aktifkan Mikrofon'}
                className={`h-9 px-2.5 inline-flex items-center gap-1.5 rounded-xl transition-all cursor-pointer text-xs font-medium ${
                  isMicActive
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'text-slate-500 hover:text-[#185ba8] hover:bg-[#185ba8]/[0.06]'
                }`}
              >
                {isMicActive ? (
                  <>
                    <Mic className="w-4 h-4" />
                    <span className="hidden sm:inline">Mic Aktif</span>
                  </>
                ) : (
                  <>
                    <MicOff className="w-4 h-4" />
                    <span className="hidden sm:inline">Suara</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={!inputValue.trim()}
              aria-label="Kirim pesan"
              className={`h-9 w-9 rounded-xl transition-all duration-150 flex items-center justify-center ${
                inputValue.trim()
                  ? 'bg-[#185ba8] text-white hover:bg-[#134a8a] shadow-[0_2px_8px_-2px_rgba(24,91,168,0.5)] cursor-pointer active:scale-95'
                  : 'bg-slate-100 text-slate-300 cursor-not-allowed'
              }`}
            >
              <ArrowUp className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400 mt-2.5">
          UAJY AI dapat membuat kesalahan. Verifikasi informasi akademik penting melalui{' '}
          <a
            href="https://uajy.ac.id"
            target="_blank"
            rel="noreferrer"
            className="text-slate-500 hover:text-[#185ba8] underline underline-offset-2 transition-colors"
          >
            uajy.ac.id
          </a>
          .
        </p>
      </div>
    </main>
  );
};

export default ChatCenter;
