import React, { useState, useEffect } from 'react';
import {
  X,
  Clock,
  Bell,
  Trash2,
  Volume2,
} from 'lucide-react';
import { reminderService } from '../services/reminderService';
import type { DBReminder } from '../services/db';

interface ReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ReminderModal: React.FC<ReminderModalProps> = ({ isOpen, onClose }) => {
  const [reminders, setReminders] = useState<DBReminder[]>([]);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());

  const loadReminders = async () => {
    const list = await reminderService.getReminders();
    setReminders(list);
  };

  useEffect(() => {
    if (isOpen) {
      loadReminders();
      const interval = setInterval(() => {
        setCurrentTime(Date.now());
        loadReminders();
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDeleteReminder = async (id: string) => {
    await reminderService.cancelReminder(id);
    await loadReminders();
  };

  const handleTestAudio = () => {
    reminderService.playAlarmChime();
  };

  const activeReminders = reminders.filter((r) => !r.completed);
  const completedReminders = reminders.filter((r) => r.completed);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-[#185ba8] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-amber-300">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm tracking-wide">Pengingat & Alarm AI</h2>
              <p className="text-[11px] text-blue-100/80">
                Alarm dan pengingat yang dijadwalkan oleh Gemini AI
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

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Daftar Pengingat Aktif ({activeReminders.length})
            </h3>

            <div className="flex items-center gap-2">
              <button
                onClick={handleTestAudio}
                title="Uji Bunyi Alarm"
                className="flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                Uji Suara
              </button>
              <button
                onClick={() => reminderService.requestNotificationPermission()}
                title="Aktifkan Notifikasi Desktop"
                className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-amber-200"
              >
                <Bell className="w-3.5 h-3.5" />
                Izin Desktop
              </button>
            </div>
          </div>

          {activeReminders.length === 0 ? (
            <div className="h-40 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 text-center p-6">
              <Clock className="w-8 h-8 stroke-1 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-600">Tidak ada alarm aktif saat ini</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                Minta AI melalui mikrofon atau teks: <em>"Ingatkan saya dalam 10 menit untuk kuis"</em>.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeReminders.map((rem) => {
                const diffSec = Math.max(0, Math.round((rem.triggerAt - currentTime) / 1000));
                const min = Math.floor(diffSec / 60);
                const sec = diffSec % 60;
                const formattedDiff = min > 0 ? `${min}m ${sec}d` : `${sec} detik`;

                return (
                  <div
                    key={rem.id}
                    className="p-3.5 bg-white border border-blue-200 rounded-2xl shadow-xs flex items-center justify-between gap-3 hover:border-blue-400 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <h4 className="text-xs font-bold text-slate-900 truncate">
                          {rem.title}
                        </h4>
                        <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-mono font-semibold">
                          {new Date(rem.triggerAt).toLocaleTimeString()}
                        </span>
                      </div>
                      {rem.description && (
                        <p className="text-[11px] text-slate-600 line-clamp-1">{rem.description}</p>
                      )}
                      <p className="text-[11px] font-bold text-blue-600">
                        Hitung Mundur: <span className="font-mono">{formattedDiff}</span>
                      </p>
                    </div>

                    <button
                      onClick={() => handleDeleteReminder(rem.id)}
                      title="Batalkan Pengingat"
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Completed Reminders History */}
          {completedReminders.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Riwayat Pengingat Selesai ({completedReminders.length})
              </h4>
              <div className="space-y-1.5">
                {completedReminders.slice(-5).map((rem) => (
                  <div
                    key={rem.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-slate-500 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
                      <span className="truncate">{rem.title}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {new Date(rem.triggerAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReminderModal;
