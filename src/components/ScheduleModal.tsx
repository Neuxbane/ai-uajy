import React from 'react';
import { X, Calendar, Clock, MapPin, User, BookOpen } from 'lucide-react';
import type { EnrichedCourseSchedule } from '../services/scheduleMatcher';

interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedule: EnrichedCourseSchedule[];
  studentName?: string;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  onClose,
  schedule,
  studentName,
}) => {
  if (!isOpen) return null;

  const weekdays: Array<'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat'> = [
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
  ];

  // Group by day
  const grouped: Record<string, EnrichedCourseSchedule[]> = {
    Senin: [],
    Selasa: [],
    Rabu: [],
    Kamis: [],
    Jumat: [],
  };

  for (const item of schedule) {
    if (grouped[item.day]) {
      grouped[item.day].push(item);
    }
  }

  // Determine current day for rolling order or highlighting
  const dayMap = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const currentDayName = dayMap[new Date().getDay()];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#185ba8] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-white/10 text-amber-300">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm tracking-wide">Jadwal Kuliah Mahasiswa</h2>
              <p className="text-[11px] text-blue-100/80">
                {studentName ? `${studentName} • ` : ''}Semester Gasal UAJY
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

        {/* Schedule List Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {schedule.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Tidak ada jadwal kuliah yang cocok</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Mata kuliah Anda mungkin belum memiliki jadwal terdaftar di database master timetable.
              </p>
            </div>
          ) : (
            weekdays.map((day) => {
              const items = grouped[day];
              if (!items || items.length === 0) return null;

              const isToday = day === currentDayName;

              return (
                <div
                  key={day}
                  className={`rounded-xl border overflow-hidden transition-all ${
                    isToday
                      ? 'border-blue-300 bg-blue-50/20 shadow-xs ring-1 ring-blue-300'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {/* Day Header */}
                  <div
                    className={`px-4 py-2.5 flex items-center justify-between font-bold text-xs border-b ${
                      isToday
                        ? 'bg-blue-100/70 text-[#185ba8] border-blue-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span>📅 {day}</span>
                      {isToday && (
                        <span className="px-2 py-0.5 bg-[#185ba8] text-white text-[10px] rounded-full uppercase tracking-wider font-semibold">
                          Hari Ini
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-normal text-slate-500">
                      {items.length} Mata Kuliah
                    </span>
                  </div>

                  {/* Day Slots */}
                  <div className="divide-y divide-slate-100">
                    {items.map((slot, idx) => (
                      <div
                        key={idx}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                          slot.status === 'active'
                            ? 'bg-emerald-50/70 border-l-4 border-l-emerald-500'
                            : slot.status === 'upcoming'
                            ? 'bg-amber-50/70 border-l-4 border-l-amber-500'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                              <Clock className="w-3 h-3 text-slate-500" />
                              {slot.timeRange}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded text-[11px]">
                              <MapPin className="w-3 h-3" />
                              {slot.room}
                            </span>
                            {slot.lecturer && (
                              <span className="inline-flex items-center gap-1 text-slate-500 text-[11px]">
                                <User className="w-3 h-3" />
                                {slot.lecturer}
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-slate-800 text-sm">
                            {slot.matchedName}
                          </p>
                        </div>

                        {/* Status badge */}
                        {slot.status === 'active' && (
                          <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wide animate-pulse">
                            🔴 Sedang Berlangsung
                          </span>
                        )}
                        {slot.status === 'upcoming' && (
                          <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 uppercase tracking-wide">
                            ⏳ Segera Dimulai
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default ScheduleModal;
