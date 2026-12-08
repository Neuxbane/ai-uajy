import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  Check,
  RotateCcw,
  Cpu,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_SERVER_API_KEY,
  LIVE_MODEL_NAME,
  saveCustomApiKey,
} from '../services/geminiLiveService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAndReconnect: (newApiKey: string, voiceName: string) => void;
  currentVoice: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSaveAndReconnect,
  currentVoice,
}) => {
  const [customKey, setCustomKey] = useState('');
  const [selectedVoice, setSelectedVoice] = useState(currentVoice || 'Zephyr');
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (isOpen && typeof window !== 'undefined') {
      const stored = localStorage.getItem('uajy_custom_api_key') || '';
      setCustomKey(stored);
      setSelectedVoice(currentVoice || 'Zephyr');
      setIsSaved(false);
    }
  }, [isOpen, currentVoice]);

  if (!isOpen) return null;

  const handleSaveAI = () => {
    saveCustomApiKey(customKey);
    setIsSaved(true);
    setTimeout(() => {
      onSaveAndReconnect(customKey || DEFAULT_SERVER_API_KEY, selectedVoice);
      onClose();
    }, 600);
  };

  const handleResetToDefaultAI = () => {
    setCustomKey('');
    saveCustomApiKey('');
    setIsSaved(true);
    setTimeout(() => {
      onSaveAndReconnect(DEFAULT_SERVER_API_KEY, selectedVoice);
      onClose();
    }, 600);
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
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="bg-[#185ba8] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-amber-300">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm tracking-wide">Pengaturan AI & Model</h2>
              <p className="text-[11px] text-blue-100/80">
                Konfigurasi Gemini Multimodal Live API & Suara Audio
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-blue-200 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Active Model Info */}
          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-blue-100 text-[#185ba8]">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">Model AI Aktif</p>
                <p className="font-mono text-xs font-bold text-slate-900">{LIVE_MODEL_NAME}</p>
              </div>
            </div>
            <span className="px-2.5 py-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-full">
              Live Real-time
            </span>
          </div>

          {/* Voice Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-[#185ba8]" />
              Karakter Suara AI
            </label>
            <p className="text-[11px] text-slate-500">
              Pilih karakter nada suara Gemini Live yang akan merespons melalui audio speaker.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {voiceOptions.map((v) => (
                <button
                  key={v.name}
                  type="button"
                  onClick={() => setSelectedVoice(v.name)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedVoice === v.name
                      ? 'bg-blue-50 border-[#185ba8] ring-1 ring-[#185ba8]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">{v.name}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{v.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* API Key Input */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#185ba8]" />
              Kunci API Google Gemini (Opsional)
            </label>
            <p className="text-[11px] text-slate-500">
              Secara bawaan sistem telah menggunakan kunci API internal UAJY. Anda dapat memasukkan
              kunci pribadi Anda jika ingin batas kuota mandiri.
            </p>
            <input
              type="password"
              placeholder="Kunci API default server aktif (AIzaSy...)"
              value={customKey}
              onChange={(e) => setCustomKey(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#185ba8]"
            />
            <div className="flex items-center justify-between text-[11px] pt-1">
              <span className="text-slate-500">
                {customKey ? 'Menggunakan Kunci Pribadi' : 'Menggunakan Kunci Bawaan UAJY'}
              </span>
              {customKey && (
                <button
                  type="button"
                  onClick={handleResetToDefaultAI}
                  className="flex items-center gap-1 text-[#185ba8] hover:underline font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Kembalikan ke Kunci Default
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSaveAI}
            className="flex items-center gap-2 px-5 py-2 bg-[#185ba8] hover:bg-[#134885] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            {isSaved ? <Check className="w-4 h-4 text-emerald-300" /> : null}
            <span>{isSaved ? 'Tersimpan & Terhubung' : 'Simpan & Terapkan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
