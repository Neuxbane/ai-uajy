import React, { useState } from 'react';
import {
  Plus,
  MessageSquare,
  Trash2,
  LogIn,
  Settings,
  LogOut,
  ChevronUp,
  Calendar,
  Layers,
  Bell,
  Volume2,
  KeyRound,
} from 'lucide-react';
import type { StudentContext } from '../services/geminiLiveService';
import type { DBChat } from '../services/db';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile?: () => void;
  isLoggedIn: boolean;
  onOpenLogin: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  onOpenApiKey?: () => void;
  onOpenSchedule?: () => void;
  onOpenMcp?: () => void;
  onOpenReminders?: () => void;
  student: StudentContext | null;
  chats: DBChat[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onNewChat: () => void;
  forceAccountMenuOpen?: boolean;
}

function groupChatsByDate(chats: DBChat[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const today: DBChat[] = [];
  const yesterday: DBChat[] = [];
  const previous7Days: DBChat[] = [];
  const older: DBChat[] = [];

  for (const chat of chats) {
    const time = chat.updatedAt || chat.createdAt;
    if (time >= startOfToday) {
      today.push(chat);
    } else if (time >= startOfYesterday) {
      yesterday.push(chat);
    } else if (time >= sevenDaysAgo) {
      previous7Days.push(chat);
    } else {
      older.push(chat);
    }
  }

  return {
    'Hari Ini': today,
    'Kemarin': yesterday,
    '7 Hari Terakhir': previous7Days,
    'Sebelumnya': older,
  };
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onCloseMobile,
  isLoggedIn,
  onOpenLogin,
  onLogout,
  onOpenSettings,
  onOpenApiKey,
  onOpenSchedule,
  onOpenMcp,
  onOpenReminders,
  student,
  chats = [],
  activeChatId,
  onSelectChat,
  onDeleteChat,
  onNewChat,
  forceAccountMenuOpen = false,
}) => {
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState<boolean>(false);
  const effectiveAccountMenuOpen = forceAccountMenuOpen || isAccountMenuOpen;

  const groupedChats = groupChatsByDate(chats);

  const displayName = student?.fullName || '';
  const displayRole =
    student?.role || (student?.username ? `${student.username} · Mahasiswa UAJY` : '');
  const userInitials = displayName
    ? displayName
        .split(' ')
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'U';

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] z-20 md:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`
          fixed md:static inset-y-0 left-0 z-20
          bg-white/78 backdrop-blur-xl border-r border-slate-200/75
          flex flex-col justify-between
          transition-all duration-250 ease-out
          ${
            isOpen
              ? 'translate-x-0 w-72'
              : '-translate-x-full md:w-0 md:translate-x-0 md:overflow-hidden md:border-r-0'
          }
          h-full shrink-0
        `}
      >
        {/* TOP SECTION: New Chat CTA & History */}
        <div className="flex flex-col flex-1 overflow-hidden p-4">
          <button
            type="button"
            onClick={onNewChat}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#185ba8] hover:bg-[#134a8a] text-white rounded-xl text-[13px] font-semibold shadow-[0_2px_10px_-3px_rgba(24,91,168,0.45)] transition-all duration-150 active:scale-[0.99] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.25]" />
            <span>Percakapan Baru</span>
          </button>

          {/* Chat History Header (Clean unboxed metadata) */}
          <div className="mt-5 mb-2.5 px-1.5 flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Riwayat Percakapan</span>
            <span className="tabular-nums text-slate-400">{chats.length}</span>
          </div>

          {/* Chat History List */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {chats.length === 0 ? (
              <div className="py-10 px-3 text-center">
                <p className="text-xs font-medium text-slate-500">
                  Belum ada riwayat percakapan
                </p>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  Mulai obrolan pertama Anda untuk menyimpannya di perangkat ini.
                </p>
              </div>
            ) : (
              (Object.keys(groupedChats) as Array<keyof typeof groupedChats>).map((group) => {
                const items = groupedChats[group];
                if (items.length === 0) return null;

                return (
                  <div key={group} className="space-y-1">
                    <div className="text-[11px] font-medium text-slate-400 px-2 py-1">
                      {group}
                    </div>

                    {items.map((chat) => {
                      const isSelected = activeChatId === chat.id;
                      return (
                        <div
                          key={chat.id}
                          onClick={() => onSelectChat(chat.id)}
                          className={`group relative flex items-center justify-between px-2.5 py-2 rounded-xl text-[13px] cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#185ba8]/[0.09] text-[#0e2e5c] font-semibold'
                              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate pr-7">
                            <MessageSquare
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isSelected
                                  ? 'text-[#185ba8]'
                                  : 'text-slate-400 group-hover:text-slate-500'
                              }`}
                            />
                            <span className="truncate">{chat.title}</span>
                          </div>

                          <div className="absolute right-1.5 opacity-0 group-hover:opacity-100 flex items-center transition-opacity">
                            <button
                              type="button"
                              title="Hapus percakapan"
                              aria-label="Hapus percakapan"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteChat(chat.id);
                              }}
                              className="p-1.5 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* BOTTOM SECTION: Quick Tools + Account Area */}
        <div className="p-3.5 border-t border-slate-200/70 bg-slate-50/55 space-y-2.5">
          {/* Quick Workspace Controls (Accessible to Guests & Logged-in Students) */}
          <div
            data-tour="sidebar-tools"
            className="grid grid-cols-2 gap-1.5"
          >
            <button
              type="button"
              data-tour="sidebar-settings"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 bg-white/80 hover:bg-white border border-slate-200/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#185ba8]" />
              <span>Suara AI</span>
            </button>
            {onOpenMcp && (
              <button
                type="button"
                onClick={onOpenMcp}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 bg-white/80 hover:bg-white border border-slate-200/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-[#185ba8]" />
                <span>Alat MCP</span>
              </button>
            )}
          </div>

          {/* Auth / Student Account Area */}
          <div data-tour="sidebar-auth" className="relative">
            {!isLoggedIn ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0e2e5c] hover:bg-[#185ba8] text-white rounded-xl font-semibold text-xs transition-colors shadow-xs active:scale-[0.99] cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-amber-300" />
                <span>Masuk dengan Akun UAJY</span>
              </button>
            ) : (
              <div>
                {/* Account Popover Menu */}
                {effectiveAccountMenuOpen && (
                  <div
                    data-tour="sidebar-auth-popover"
                    className="absolute bottom-full left-0 right-0 mb-2 bg-white/98 backdrop-blur-xl rounded-2xl shadow-[0_16px_40px_-12px_rgba(15,23,42,0.18)] border border-slate-200/80 py-1.5 z-50 text-xs animate-soft-enter"
                  >
                    <div className="px-3.5 py-2.5 border-b border-slate-100">
                      <p className="font-semibold text-slate-900 truncate">{displayName}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {student?.username}@students.uajy.ac.id
                      </p>
                      {student?.courses && student.courses.length > 0 && (
                        <p className="text-[11px] text-[#185ba8] font-medium mt-1 tabular-nums">
                          {student.courses.length} Mata Kuliah Aktif
                        </p>
                      )}
                    </div>

                    <div className="py-1 px-1">
                      {onOpenSchedule && (
                        <button
                          type="button"
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-700 hover:bg-slate-100/80 text-left transition-colors cursor-pointer font-medium"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenSchedule();
                          }}
                        >
                          <Calendar className="w-3.5 h-3.5 text-[#185ba8]" />
                          <span className="truncate">
                            Jadwal Kuliah
                            {student?.schedule?.length ? ` (${student.schedule.length})` : ''}
                          </span>
                        </button>
                      )}

                      {onOpenReminders && (
                        <button
                          type="button"
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-700 hover:bg-slate-100/80 text-left transition-colors cursor-pointer font-medium"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenReminders();
                          }}
                        >
                          <Bell className="w-3.5 h-3.5 text-amber-500" />
                          <span>Pengingat &amp; Alarm</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-700 hover:bg-slate-100/80 text-left transition-colors cursor-pointer font-medium"
                        onClick={() => {
                          setIsAccountMenuOpen(false);
                          onOpenSettings();
                        }}
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-400" />
                        <span>Pengaturan Suara AI</span>
                      </button>

                      {onOpenApiKey && (
                        <button
                          type="button"
                          data-tour="sidebar-apikey"
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-700 hover:bg-slate-100/80 text-left transition-colors cursor-pointer font-medium"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenApiKey();
                          }}
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#185ba8]" />
                          <span>Pengaturan API Key</span>
                        </button>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-1 px-1">
                      <button
                        type="button"
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-left transition-colors cursor-pointer font-medium"
                        onClick={() => {
                          setIsAccountMenuOpen(false);
                          onLogout();
                        }}
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Account Card Trigger */}
                <button
                  type="button"
                  onClick={() => setIsAccountMenuOpen(!isAccountMenuOpen)}
                  className={`w-full flex items-center justify-between p-2 rounded-xl cursor-pointer transition-colors border ${
                    effectiveAccountMenuOpen
                      ? 'bg-[#185ba8]/[0.06] border-[#185ba8]/25'
                      : 'bg-white/90 hover:bg-white border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="w-8 h-8 rounded-full bg-[#185ba8] text-amber-200 flex items-center justify-center font-semibold text-xs shrink-0">
                      {userInitials}
                    </div>
                    <div className="truncate text-left">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{displayRole}</div>
                    </div>
                  </div>

                  <ChevronUp
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                      effectiveAccountMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
