import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  Paperclip,
  Mic,
  MicOff,
  Sparkles,
  Bot,
  User,
  Wrench,
  Volume2,
  Upload,
  Loader2,
} from 'lucide-react';
import type {
  ConversationTurn,
  LiveAssistantStatus,
  StudentContext,
} from '../services/geminiLiveService';
import MarkdownRenderer from './MarkdownRenderer';

interface ChatCenterProps {
  isLoggedIn: boolean;
  student: StudentContext | null;
  turns: ConversationTurn[];
  liveStatus: LiveAssistantStatus;
  streamText: string;
  isMicActive: boolean;
  onToggleMic: () => void;
  onSendMessage: (text: string) => void;
  onUploadFiles?: (files: FileList | File[], extraComment?: string) => Promise<void>;
  onOpenBrowserUrl?: (url: string, title?: string) => void;
  inputVolume: number;
  outputVolume: number;
}

export const ChatCenter: React.FC<ChatCenterProps> = ({
  isLoggedIn,
  student,
  turns,
  liveStatus,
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

  // Auto-scroll to bottom on new messages or streaming chunks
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

  // Drag & drop handlers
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

    // Text or link dropped
    const droppedText = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list');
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

  const displayName = student?.fullName || 'Adrianus Kevin';
  const hasConversation = turns.length > 0;

  return (
    <main
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex-1 min-w-0 flex flex-col justify-between bg-gradient-to-b from-white via-slate-50/50 to-blue-50/20 overflow-y-auto px-4 py-4 md:py-6 relative"
    >
      {/* Drag & Drop Visual Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 bg-[#185ba8]/15 backdrop-blur-xs border-3 border-dashed border-[#185ba8] rounded-2xl m-3 z-50 flex flex-col items-center justify-center pointer-events-none transition-all duration-200">
          <div className="p-6 bg-white/95 shadow-2xl rounded-2xl flex flex-col items-center gap-3 border border-blue-200 text-center max-w-sm">
            <div className="p-4 bg-blue-50 text-[#185ba8] rounded-full shadow-inner animate-bounce">
              <Upload className="w-8 h-8" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">Lepaskan berkas untuk mengunggah</p>
              <p className="text-xs text-slate-500 mt-1">
                Berkas akan otomatis disimpan ke sesi ini dan detailnya diberikan ke asisten AI
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Uploading Status Banner */}
      {isUploading && (
        <div className="max-w-3xl w-full mx-auto mb-3 px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-800 shadow-xs animate-pulse">
          <div className="flex items-center gap-2 font-semibold">
            <Loader2 className="w-4 h-4 animate-spin text-[#185ba8]" />
            <span>Mengunggah dan menyiapkan analisis berkas...</span>
          </div>
          <span className="text-[11px] text-blue-600 font-mono">Mengirim ke AI</span>
        </div>
      )}
      {/* Top Status Strip */}
      <div className="max-w-3xl w-full mx-auto flex items-center justify-between px-2 mb-2">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              liveStatus === 'connected'
                ? 'bg-emerald-500 shadow-sm shadow-emerald-400'
                : liveStatus === 'listening'
                ? 'bg-blue-500 animate-ping'
                : liveStatus === 'speaking'
                ? 'bg-amber-500 animate-pulse'
                : liveStatus === 'thinking'
                ? 'bg-purple-500 animate-bounce'
                : liveStatus === 'executing_tool'
                ? 'bg-indigo-500 animate-spin'
                : 'bg-slate-300'
            }`}
          />
          <span className="text-[11px] font-medium text-slate-500 capitalize">
            {liveStatus === 'connected' && 'Gemini Live Siap'}
            {liveStatus === 'listening' && 'Mendengarkan Anda...'}
            {liveStatus === 'thinking' && 'Memproses...'}
            {liveStatus === 'speaking' && 'Gemini sedang berbicara...'}
            {liveStatus === 'executing_tool' && 'Mengambil data kampus...'}
            {liveStatus === 'connecting' && 'Menghubungkan WebSocket...'}
            {liveStatus === 'disconnected' && 'Terputus'}
          </span>
        </div>

        {/* Live Audio Visualizer Pill when voice is active */}
        {(inputVolume > 0 || outputVolume > 0 || isMicActive) && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200/80 rounded-full text-[10px] text-[#185ba8] font-semibold animate-in fade-in">
            <Volume2 className="w-3 h-3 text-blue-600 animate-pulse" />
            <span>Live Audio:</span>
            <div className="flex items-center gap-0.5 h-3">
              {[0.2, 0.5, 0.8, 0.4, 0.7].map((h, i) => (
                <div
                  key={i}
                  className="w-1 bg-[#185ba8] rounded-full transition-all duration-75"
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

      {/* Main Content: Greeting or Message Thread */}
      {!hasConversation ? (
        /* 1. GREETING SCREEN (when no messages yet) */
        <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col justify-center items-center text-center">
          <div className="mb-6 flex flex-col items-center animate-in fade-in zoom-in-95 duration-300">
            {/* Direct Logo (no floated square) */}
            <div className="mb-3">
              <img
                src="/assets/uajy-logo-only.png"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src =
                    'https://logo.uajy.ac.id/wp-content/uploads/2021/08/UAJY-LOGOGRAM_-01.png';
                }}
                alt="UAJY Logogram"
                className="w-20 h-24 sm:w-24 sm:h-28 object-contain select-none"
              />
            </div>

            {/* Dynamic Greeting Title */}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              {isLoggedIn ? (
                <>
                  Selamat Datang, <span className="text-[#185ba8]">{displayName}</span>
                </>
              ) : (
                <>
                  Selamat Datang di <span className="text-[#185ba8]">UAJY AI</span>
                </>
              )}
            </h1>

            <p className="text-xs sm:text-sm text-slate-600 max-w-lg mt-3 leading-relaxed">
              Asisten cerdas civitas akademika Universitas Atma Jaya Yogyakarta dengan model live WebSocket.
              Tanyakan apa saja seputar perkuliahan, jadwal KRS, tugas kuliah, dan informasi kampus.
            </p>
          </div>
        </div>
      ) : (
        /* 2. CONVERSATION MESSAGE THREAD */
        <div className="max-w-3xl w-full mx-auto flex-1 overflow-y-auto space-y-4 px-2 py-3">
          {turns.map((turn) => {
            if (turn.role === 'user') {
              return (
                <div key={turn.id} className="flex items-start justify-end gap-2.5 animate-in fade-in">
                  <div className="max-w-xl bg-[#185ba8] text-white px-4 py-3 rounded-2xl rounded-tr-xs shadow-xs text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                    {turn.text}
                  </div>
                  <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                </div>
              );
            }

            if (turn.role === 'tool') {
              return (
                <div key={turn.id} className="flex items-center gap-2 text-xs text-slate-500 px-4 py-1.5 bg-slate-100/70 rounded-xl max-w-md animate-in fade-in">
                  <Wrench className="w-3.5 h-3.5 text-[#185ba8]" />
                  <span className="font-semibold text-slate-700">{turn.toolAction || 'Aksi sistem'}</span>
                </div>
              );
            }

            // Model turn
            return (
              <div key={turn.id} className="flex items-start gap-2.5 animate-in fade-in">
                <div className="w-7 h-7 rounded-full bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                  <img
                    src="/assets/uajy-logo-only.png"
                    alt="AI"
                    className="w-5 h-5 object-contain"
                  />
                </div>
                <div className="max-w-2xl bg-white border border-slate-200/80 px-4 py-3 rounded-2xl rounded-tl-xs shadow-xs text-xs sm:text-sm text-slate-800 leading-relaxed">
                  <MarkdownRenderer content={turn.text || ''} onOpenUrl={onOpenBrowserUrl} />
                </div>
              </div>
            );
          })}

          {/* Current Streaming Model Response Chunk */}
          {streamText && (
            <div className="flex items-start gap-2.5 animate-in fade-in">
              <div className="w-7 h-7 rounded-full bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <img
                  src="/assets/uajy-logo-only.png"
                  alt="AI"
                  className="w-5 h-5 object-contain"
                />
              </div>
              <div className="max-w-2xl bg-white border border-blue-200 px-4 py-3 rounded-2xl rounded-tl-xs shadow-xs text-xs sm:text-sm text-slate-800 leading-relaxed">
                <MarkdownRenderer content={streamText} onOpenUrl={onOpenBrowserUrl} />
                <span className="inline-block w-1.5 h-4 bg-[#185ba8] ml-1 animate-pulse align-middle" />
              </div>
            </div>
          )}

          {/* Thinking animation if model is thinking without stream yet */}
          {liveStatus === 'thinking' && !streamText && (
            <div className="flex items-start gap-2.5 animate-in fade-in">
              <div className="w-7 h-7 rounded-full bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <Bot className="w-4 h-4 text-[#185ba8]" />
              </div>
              <div className="bg-white border border-slate-200 px-4 py-3 rounded-2xl text-xs text-slate-500 flex items-center gap-2 shadow-xs">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-spin" />
                <span>UAJY AI sedang berpikir...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Floating Center/Bottom Chat Input Box */}
      <div className="max-w-3xl w-full mx-auto mt-auto pt-2">
        <div className="relative bg-white rounded-2xl border border-slate-200/90 shadow-lg focus-within:border-[#185ba8] focus-within:ring-2 focus-within:ring-blue-100 transition-all duration-200">
          {/* Text Area */}
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder="Tanyakan apa saja seputar perkuliahan di UAJY... (tekan Enter untuk mengirim)"
            className="w-full px-4 pt-3.5 pb-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none resize-none bg-transparent"
          />

          {/* Action Tools Toolbar inside input */}
          <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
            {/* Left Buttons: Attach and Mic toggle */}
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
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Lampirkan berkas ke sesi chat ini"
                className="p-1.5 text-slate-400 hover:text-[#185ba8] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {/* Real-time WebSocket Microphone */}
              <button
                type="button"
                onClick={onToggleMic}
                title={isMicActive ? 'Matikan Mikrofon' : 'Aktifkan Suara Live Mikrofon'}
                className={`p-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                  isMicActive
                    ? 'bg-red-500 text-white animate-pulse shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                }`}
              >
                {isMicActive ? (
                  <>
                    <Mic className="w-4 h-4" />
                    <span className="hidden sm:inline text-[11px]">Mic Aktif</span>
                  </>
                ) : (
                  <MicOff className="w-4 h-4 text-slate-400" />
                )}
              </button>
            </div>

            {/* Right: Send Button */}
            <button
              type="button"
              onClick={handleSend}
              disabled={!inputValue.trim()}
              className={`p-2 rounded-xl transition-all duration-200 flex items-center justify-center cursor-pointer ${
                inputValue.trim()
                  ? 'bg-[#185ba8] text-white hover:bg-[#134988] shadow-sm hover:scale-105 active:scale-95'
                  : 'bg-slate-100 text-slate-300 cursor-not-allowed'
              }`}
            >
              <ArrowUp className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Disclaimer Footer */}
        <p className="text-center text-[10px] sm:text-[11px] text-slate-400 mt-2.5">
          UAJY AI dapat membuat kesalahan. Harap verifikasi informasi penting dengan Biro Akademik atau website resmi{' '}
          <a
            href="https://uajy.ac.id"
            target="_blank"
            rel="noreferrer"
            className="text-[#185ba8] underline hover:text-[#0b2853]"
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
