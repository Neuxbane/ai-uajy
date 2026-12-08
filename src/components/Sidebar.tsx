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
  onOpenSchedule?: () => void;
  onOpenMcp?: () => void;
  onOpenReminders?: () => void;
  student: StudentContext | null;
  chats: DBChat[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onNewChat: () => void;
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
  onOpenSchedule,
  onOpenMcp,
  onOpenReminders,
  student,
  chats = [],
  activeChatId,
  onSelectChat,
  onDeleteChat,
  onNewChat,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  const groupedChats = groupChatsByDate(chats);

  const displayName = student?.fullName || '';
  const displayRole = student?.role || (student?.username ? `${student.username} • Mahasiswa UAJY` : '');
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
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-20 md:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`
          fixed md:static inset-y-0 left-0 z-20
          w-72 sm:w-80 bg-white border-r border-slate-200/90
          flex flex-col justify-between
          transition-all duration-300 ease-in-out
          ${isOpen ? 'translate-x-0 w-72 sm:w-80' : '-translate-x-full md:w-0 md:translate-x-0 md:overflow-hidden md:border-r-0'}
          h-full
        `}
      >
        {/* TOP SECTION: New Chat Button & History */}
        <div className="flex flex-col flex-1 overflow-hidden p-3 sm:p-4">
          {/* New Chat Button (Clean, single plus, no right sparkles) */}
          <button
            onClick={onNewChat}
            className="w-full flex items-center gap-2.5 px-4 py-3 bg-[#185ba8] hover:bg-[#134988] text-white rounded-xl font-medium shadow-sm hover:shadow transition-all duration-200 group active:scale-[0.99] cursor-pointer"
          >
            <div className="p-1 rounded-lg bg-white/15 text-amber-300 group-hover:bg-white/25 transition-colors">
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span className="text-sm font-semibold tracking-wide">New Chat</span>
          </button>

          {/* Chat History Header */}
          <div className="mt-4 mb-2 px-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Riwayat Percakapan</span>
            <span className="text-[11px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
              {chats.length}
            </span>
          </div>

          {/* Chat History List (Loaded from local IndexedDB) */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin scrollbar-thumb-slate-200">
            {chats.length === 0 ? (
              <div className="text-center py-8 px-3 text-slate-400 text-xs">
                <p>Belum ada riwayat percakapan tersimpan di IndexedDB.</p>
                <p className="text-[11px] text-slate-400 mt-1">Ketik pesan baru untuk memulai obrolan!</p>
              </div>
            ) : (
              (Object.keys(groupedChats) as Array<keyof typeof groupedChats>).map(
                (group) => {
                  const items = groupedChats[group];
                  if (items.length === 0) return null;

                  return (
                    <div key={group} className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-400 px-2.5 py-1">
                        {group}
                      </div>

                      {items.map((chat) => {
                        const isSelected = activeChatId === chat.id;
                        return (
                          <div
                            key={chat.id}
                            onClick={() => onSelectChat(chat.id)}
                            className={`group relative flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-50 text-blue-900 font-semibold border border-blue-100'
                                : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-900'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate pr-6">
                              <MessageSquare
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected ? 'text-[#185ba8]' : 'text-slate-400 group-hover:text-slate-600'
                                }`}
                              />
                              <span className="truncate">{chat.title}</span>
                            </div>

                            {/* Hover Actions */}
                            <div className="absolute right-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                              <button
                                title="Hapus obrolan"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteChat(chat.id);
                                }}
                                className="p-1 hover:bg-red-100 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                }
              )
            )}
          </div>
        </div>

        {/* BOTTOM SECTION: Auth & Account Area */}
        <div className="p-3 border-t border-slate-200 bg-slate-50/70 relative">
          {!isLoggedIn ? (
            /* NOT LOGGED IN -> Login Button */
            <button
              onClick={onOpenLogin}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 bg-[#0b2853] hover:bg-[#185ba8] text-white rounded-xl font-semibold text-xs transition-all shadow-sm active:scale-[0.98] cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-amber-400" />
              <span>Masuk dengan akun UAJY</span>
            </button>
          ) : (
            /* LOGGED IN -> User Account Card with Settings Popover */
            <div className="relative">
              {/* Settings Dropdown Popover */}
              {isSettingsOpen && (
                <div className="absolute bottom-full left-0 right-0 mb-2 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="font-semibold text-slate-800">{displayName}</p>
                    <p className="text-[10px] text-slate-500">{student?.username}@students.uajy.ac.id</p>
                    {student?.courses && student.courses.length > 0 && (
                      <p className="text-[10px] text-[#185ba8] font-medium mt-0.5">
                        {student.courses.length} Mata Kuliah Terdaftar
                      </p>
                    )}
                  </div>

                  <div className="py-1">
                    {onOpenSchedule && (
                      <button
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-[#185ba8] hover:bg-blue-50 text-left transition-colors cursor-pointer font-medium"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenSchedule();
                        }}
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#185ba8]" />
                        <span>
                          Jadwal Kuliah Mingguan
                          {student?.schedule?.length ? ` (${student.schedule.length})` : ''}
                        </span>
                      </button>
                    )}

                    {onOpenMcp && (
                      <button
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:bg-slate-100 text-left transition-colors cursor-pointer"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenMcp();
                        }}
                      >
                        <Layers className="w-3.5 h-3.5 text-[#185ba8]" />
                        <span>Integrasi & Alat MCP</span>
                      </button>
                    )}

                    {onOpenReminders && (
                      <button
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:bg-slate-100 text-left transition-colors cursor-pointer"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenReminders();
                        }}
                      >
                        <Bell className="w-3.5 h-3.5 text-amber-500" />
                        <span>Pengingat & Alarm</span>
                      </button>
                    )}

                    <button
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:bg-slate-100 text-left transition-colors cursor-pointer"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        onOpenSettings();
                      }}
                    >
                      <Settings className="w-3.5 h-3.5 text-slate-400" />
                      <span>Pengaturan AI & Model</span>
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-red-600 hover:bg-red-50 text-left transition-colors cursor-pointer"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        onLogout();
                      }}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Keluar (Log Out)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Account Card Trigger */}
              <div
                onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                className={`flex items-center justify-between p-2 rounded-xl cursor-pointer transition-colors border ${
                  isSettingsOpen
                    ? 'bg-blue-50/80 border-blue-200'
                    : 'bg-white hover:bg-slate-100/90 border-slate-200/80 shadow-xs'
                }`}
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="w-8 h-8 rounded-full bg-[#185ba8] text-amber-300 flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    {userInitials}
                  </div>
                  <div className="truncate text-left">
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {displayName}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {displayRole}
                    </div>
                  </div>
                </div>

                <div className="flex items-center text-slate-400 hover:text-slate-600">
                  <ChevronUp
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isSettingsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
