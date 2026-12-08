import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  KeyRound,
  Eye,
  EyeOff,
  BookOpen,
  Trash2,
} from 'lucide-react';
import {
  getSavedGeminiApiKey,
  saveGeminiApiKey,
} from '../services/geminiLiveService';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAndReconnect: () => void;
  onOpenApiKeyGuide?: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  onSaveAndReconnect,
  onOpenApiKeyGuide,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setApiKeyInput(getSavedGeminiApiKey());
      setShowApiKey(false);
      setIsSaved(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = () => {
    saveGeminiApiKey(apiKeyInput);
    setIsSaved(true);
    setTimeout(() => {
      onSaveAndReconnect();
      onClose();
    }, 350);
  };

  const handleClear = () => {
    setApiKeyInput('');
    saveGeminiApiKey('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-tour="apikey-modal-card"
        className="bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22)] w-full max-w-md overflow-hidden flex flex-col animate-soft-enter"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#185ba8]/[0.08] text-[#185ba8] flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-[15px] text-slate-900 tracking-tight">
                Pengaturan API Key
              </h2>
              <p className="text-xs text-slate-500">
                Disimpan lokal di browser Anda (server tidak menyimpan key)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan API key"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <label
              htmlFor="dedicated-gemini-api-key"
              className="text-xs font-semibold text-slate-800"
            >
              Gemini API Key
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[#185ba8] hover:underline"
            >
              Buat di Google AI Studio
            </a>
          </div>

          <div className="relative">
            <input
              id="dedicated-gemini-api-key"
              type={showApiKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              autoComplete="off"
              className="w-full pl-3.5 pr-10 py-2.5 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#185ba8]/25 focus:border-[#185ba8]"
            />
            <button
              type="button"
              onClick={() => setShowApiKey((v) => !v)}
              aria-label={showApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Kunci disimpan di <code className="font-mono">localStorage</code> browser Anda dan dikirimkan setiap sesi Live tanpa disimpan di server.
          </p>

          {onOpenApiKeyGuide && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">Butuh langkah-langkah?</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenApiKeyGuide();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#185ba8] hover:text-[#0e2e5c] transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Panduan API Key</span>
              </button>
            </div>
          )}
        </div>

        <div className="bg-slate-50/75 border-t border-slate-100 px-6 py-3.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleClear}
            disabled={!apiKeyInput}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 rounded-xl transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!apiKeyInput.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#185ba8] hover:bg-[#134a8a] disabled:opacity-45 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              {isSaved ? <Check className="w-3.5 h-3.5 text-emerald-200" /> : null}
              <span>{isSaved ? 'Tersimpan' : 'Simpan & Hubungkan'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ApiKeyModal;
