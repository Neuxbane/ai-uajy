import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Cpu,
  Volume2,
  BookOpen,
} from 'lucide-react';
import { LIVE_MODEL_NAME } from '../services/geminiLiveService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAndReconnect: (voiceName: string) => void;
  onOpenApiKeyGuide?: () => void;
  currentVoice: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSaveAndReconnect,
  onOpenApiKeyGuide,
  currentVoice,
}) => {
  const [selectedVoice, setSelectedVoice] = useState(currentVoice || 'Zephyr');
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedVoice(currentVoice || 'Zephyr');
      setIsSaved(false);
    }
  }, [isOpen, currentVoice]);

  if (!isOpen) return null;

  const handleSaveAI = () => {
    setIsSaved(true);
    setTimeout(() => {
      onSaveAndReconnect(selectedVoice);
      onClose();
    }, 450);
  };

  const voiceOptions = [
    { name: 'Zephyr', desc: 'Tenang, ramah, dan profesional' },
    { name: 'Puck', desc: 'Energik, ceria, dan interaktif' },
    { name: 'Charon', desc: 'Dalam, berwibawa, dan tenang' },
    { name: 'Kore', desc: 'Lembut, artikulatif, dan natural' },
    { name: 'Fenrir', desc: 'Tegas, percaya diri, dan bersemangat' },
    { name: 'Aoede', desc: 'Hangat, melodis, dan jelas' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-tour="settings-modal-card"
        className="bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22)] w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh] animate-soft-enter"
      >
        {/* Soft Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#185ba8]/[0.08] text-[#185ba8] flex items-center justify-center">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-semibold text-[15px] text-slate-900 tracking-tight">
                Pengaturan AI &amp; Suara
              </h2>
              <p className="text-xs text-slate-500">
                Sesuaikan karakter suara respons Gemini Live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Active Model Metadata Row */}
          <div className="p-4 bg-slate-50/85 border border-slate-200/70 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-white border border-slate-200/70 text-[#185ba8] shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 font-medium">Model Live Aktif</p>
                <p className="font-mono text-xs font-semibold text-slate-800 truncate">
                  {LIVE_MODEL_NAME}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
              Server Live
            </span>
          </div>

          {/* Voice Selector */}
          <div className="space-y-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-800">
                Karakter Suara Audio
              </label>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih warna suara yang digunakan asisten saat merespons melalui speaker.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              {voiceOptions.map((v) => {
                const active = selectedVoice === v.name;
                return (
                  <button
                    key={v.name}
                    type="button"
                    onClick={() => setSelectedVoice(v.name)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#185ba8]/[0.06] border-[#185ba8]/50 ring-1 ring-[#185ba8]/25'
                        : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold ${
                        active ? 'text-[#0e2e5c]' : 'text-slate-900'
                      }`}
                    >
                      {v.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{v.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Informational Server API Key Guide Link */}
          {onOpenApiKeyGuide && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Kunci API dikelola secara terpusat di sisi server.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenApiKeyGuide();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#185ba8] hover:text-[#0e2e5c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Panduan API Key</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50/75 border-t border-slate-100 px-6 py-3.5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSaveAI}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#185ba8] hover:bg-[#134a8a] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            {isSaved ? <Check className="w-3.5 h-3.5 text-emerald-200" /> : null}
            <span>{isSaved ? 'Tersimpan' : 'Simpan & Terapkan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
