import React, { useState, useEffect, useRef, useCallback } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import ChatCenter, { type LiveConnectionError } from './components/ChatCenter';
import LoginModal from './components/LoginModal';
import SettingsModal from './components/SettingsModal';
import ApiKeyModal from './components/ApiKeyModal';
import ScheduleModal from './components/ScheduleModal';
import McpModal from './components/McpModal';
import ReminderModal from './components/ReminderModal';
import ArtifactsPanel, { type ArtifactTab } from './components/ArtifactsPanel';
import TutorialHighlight, {
  API_KEY_TUTORIAL_STEP_INDEX,
  type TutorialStepId,
  type ToolsPreviewMode,
} from './components/TutorialHighlight';
import type { QuizData } from './components/QuizRunner';
import { GeminiLiveService, getSavedGeminiApiKey } from './services/geminiLiveService';
import type {
  ConversationTurn,
  LiveAssistantStatus,
  LiveErrorCode,
  StudentContext,
} from './services/geminiLiveService';
import { chatDB, type DBChat, type DBFile } from './services/db';
import { matchCoursesToSchedule } from './services/scheduleMatcher';
import { fileStorage } from './services/fileStorageService';

function formatLiveError(rawMsg: string, code?: LiveErrorCode): LiveConnectionError {
  const lower = rawMsg.toLowerCase();

  if (code === 'MISSING_API_KEY' || lower.includes('gemini_api_key')) {
    return {
      code: 'MISSING_API_KEY',
      title: 'Kunci API Gemini Belum Diatur',
      message:
        'Silakan masukkan Gemini API Key Anda di menu Pengaturan API Key (disimpan lokal di browser Anda dan dikirim ke server tiap sesi).',
      timestamp: Date.now(),
    };
  }

  if (
    code === 'AUTH_ERROR' ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      code: 'AUTH_ERROR',
      title: 'Kunci API Gemini Tidak Valid',
      message:
        'Server menolak autentikasi Gemini API. Periksa kembali nilai GEMINI_API_KEY pada Settings > Secrets atau konfigurasi environment server Anda.',
      timestamp: Date.now(),
    };
  }

  if (code === 'QUOTA_ERROR' || lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      code: 'QUOTA_ERROR',
      title: 'Batas Kuota Gemini API Tercapai',
      message:
        'Kuota permintaan API sedang penuh. Tunggu beberapa saat lalu hubungkan ulang, atau gunakan kunci API dengan kuota aktif di Settings > Secrets.',
      timestamp: Date.now(),
    };
  }

  if (code === 'MIC_ERROR') {
    return {
      code: 'MIC_ERROR',
      title: 'Akses Mikrofon Tidak Tersedia',
      message: rawMsg,
      timestamp: Date.now(),
    };
  }

  return {
    code: 'CONNECTION_ERROR',
    title: 'Koneksi Gemini Live Terputus',
    message:
      rawMsg ||
      'Tidak dapat terhubung ke layanan Gemini Live server. Pastikan server berjalan dan coba hubungkan ulang.',
    timestamp: Date.now(),
  };
}

export const App: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState<boolean>(false);
  const [isMcpModalOpen, setIsMcpModalOpen] = useState<boolean>(false);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState<boolean>(false);

  // Artifacts Workspace State
  const [isArtifactsOpen, setIsArtifactsOpen] = useState<boolean>(false);
  const [artifactTab, setArtifactTab] = useState<ArtifactTab>('files');
  const [openedFile, setOpenedFile] = useState<DBFile | null>(null);
  const [browserUrl, setBrowserUrl] = useState<string>('https://kuliah.uajy.ac.id/my/');
  const currentBrowserUrlRef = useRef<string>('https://kuliah.uajy.ac.id/my/');

  // Student Auth state (real session only, null by default)
  const [student, setStudent] = useState<StudentContext | null>(() => {
    if (typeof window !== 'undefined') {
      const savedStr = localStorage.getItem('uajy_student_session');
      if (savedStr) {
        try {
          const parsed = JSON.parse(savedStr);
          if (!parsed.schedule && parsed.courses) {
            parsed.schedule = matchCoursesToSchedule(parsed.courses);
          }
          if (parsed.tasks && parsed.courses) {
            parsed.tasks = parsed.tasks.map((t: { name: string; due?: string; courseName?: string; url?: string; courseId?: string }) => {
              if (t.url && t.url.startsWith('http')) return t;
              const matched = parsed.courses.find((c: { id: string; name: string }) => c.name === t.courseName || (t.courseName && c.name.includes(t.courseName)));
              const courseId = t.courseId || matched?.id;
              const fallbackUrl = courseId ? `https://kuliah.uajy.ac.id/course/view.php?id=${courseId}` : 'https://kuliah.uajy.ac.id/my/';
              return { ...t, url: t.url ? (t.url.startsWith('/') ? 'https://kuliah.uajy.ac.id' + t.url : t.url) : fallbackUrl, courseId };
            });
          }
          return parsed;
        } catch {
          return null;
        }
      }
    }
    return null;
  });

  // IndexedDB Chat History State
  const [chats, setChats] = useState<DBChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);

  // Gemini Live AI state
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [liveStatus, setLiveStatus] = useState<LiveAssistantStatus>('disconnected');
  const [liveError, setLiveError] = useState<LiveConnectionError | null>(null);
  const [isServerConfigured, setIsServerConfigured] = useState<boolean | null>(null);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(false);
  const [tutorialInitialStep, setTutorialInitialStep] = useState<number>(0);
  const [tourForceAccountMenu, setTourForceAccountMenu] = useState<boolean>(false);
  const [isArtifactsTourPreview, setIsArtifactsTourPreview] = useState<boolean>(false);
  const preTutorialStateRef = useRef<{ isSidebarOpen: boolean; isArtifactsOpen: boolean } | null>(
    null
  );
  const [streamText, setStreamText] = useState<string>('');
  const [isMicActive, setIsMicActive] = useState<boolean>(false);
  const [inputVolume, setInputVolume] = useState<number>(0);
  const [outputVolume, setOutputVolume] = useState<number>(0);
  const [currentVoice, setCurrentVoice] = useState<string>('Zephyr');

  const liveServiceRef = useRef<GeminiLiveService | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  activeChatIdRef.current = activeChatId;

  const checkServerConfig = useCallback(async (): Promise<boolean | null> => {
    try {
      const res = await fetch('/api/gemini/config');
      if (!res.ok) return null;
      const data = (await res.json()) as { configured?: boolean };
      const configured = Boolean(data.configured) || Boolean(getSavedGeminiApiKey());
      setIsServerConfigured(configured);
      return configured;
    } catch {
      return null;
    }
  }, []);

  const handleOpenTutorial = (step = 0) => {
    if (!isTutorialOpen) {
      preTutorialStateRef.current = {
        isSidebarOpen,
        isArtifactsOpen,
      };
    }
    checkServerConfig();
    setTutorialInitialStep(step);
    setIsTutorialOpen(true);
  };

  const handleCloseTutorial = useCallback(() => {
    setIsTutorialOpen(false);
    setTourForceAccountMenu(false);
    setIsArtifactsTourPreview(false);
    setIsLoginModalOpen(false);
    setIsSettingsModalOpen(false);
    setIsMcpModalOpen(false);
    if (preTutorialStateRef.current) {
      setIsSidebarOpen(preTutorialStateRef.current.isSidebarOpen);
      setIsArtifactsOpen(preTutorialStateRef.current.isArtifactsOpen);
      preTutorialStateRef.current = null;
    }
  }, []);

  const handleTutorialStepChange = useCallback(
    (stepId: TutorialStepId, options?: { toolsPreview?: ToolsPreviewMode }) => {
      // Reset transient overlays before opening the surface for the active step
      setTourForceAccountMenu(false);
      setIsLoginModalOpen(false);
      setIsSettingsModalOpen(false);
      setIsMcpModalOpen(false);
      setIsArtifactsTourPreview(false);

      if (stepId === 'composer') {
        setIsArtifactsOpen(false);
        return;
      }

      if (stepId === 'campus-auth') {
        setIsArtifactsOpen(false);
        setIsSidebarOpen(true);
        if (student) {
          setTourForceAccountMenu(true);
        } else {
          setIsLoginModalOpen(true);
        }
        return;
      }

      if (stepId === 'tools-settings') {
        setIsArtifactsOpen(false);
        setIsSidebarOpen(true);
        if (options?.toolsPreview === 'mcp') {
          setIsMcpModalOpen(true);
        } else {
          setIsSettingsModalOpen(true);
        }
        return;
      }

      if (stepId === 'artifacts') {
        if (typeof window !== 'undefined' && window.innerWidth < 1100) {
          setIsSidebarOpen(false);
        }
        setIsArtifactsTourPreview(true);
        setIsArtifactsOpen(true);
        return;
      }

      if (stepId === 'api-key-guide') {
        setIsArtifactsOpen(false);
        checkServerConfig();
      }
    },
    [student, checkServerConfig]
  );

  // Sync activeChatId to GeminiLiveService
  useEffect(() => {
    if (liveServiceRef.current) {
      liveServiceRef.current.setActiveChatId(activeChatId);
    }
  }, [activeChatId]);

  // Load chats from IndexedDB
  const refreshChats = async (userId?: string) => {
    try {
      const list = await chatDB.getAllChats(userId);
      // Clean up any legacy placeholder 'Sesi Obrolan Baru' that have no messages or files
      const validList: DBChat[] = [];
      for (const c of list) {
        if (c.title === 'Sesi Obrolan Baru') {
          const tList = await chatDB.getMessagesForChat(c.id);
          const fList = await chatDB.getFilesForChat(c.id);
          if (tList.length === 0 && fList.length === 0) {
            await chatDB.deleteChat(c.id);
            continue;
          }
        }
        validList.push(c);
      }
      setChats(validList);
      if (validList.length > 0 && !activeChatIdRef.current) {
        handleSelectChat(validList[0].id);
      }
    } catch (err) {
      console.warn('Failed to load chats from IndexedDB:', err);
    }
  };

  useEffect(() => {
    refreshChats(student?.username);
  }, [student]);

  // Listen to custom event for loading quizzes from anywhere
  useEffect(() => {
    const handleLoadQuizEvt = async (e: Event) => {
      const customEvt = e as CustomEvent<QuizData>;
      if (customEvt.detail && activeChatId) {
        const title = customEvt.detail.title || 'quiz';
        const fileName = `${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.quiz.json`;
        const file = await fileStorage.createFile(
          activeChatId,
          fileName,
          JSON.stringify(customEvt.detail, null, 2)
        );
        setOpenedFile(file);
        setArtifactTab('view');
        setIsArtifactsOpen(true);
      }
    };
    window.addEventListener('UAJY_LOAD_QUIZ', handleLoadQuizEvt);
    return () => window.removeEventListener('UAJY_LOAD_QUIZ', handleLoadQuizEvt);
  }, [activeChatId]);

  // Initialize and connect to server-backed Gemini Live WebSocket
  const initGeminiLive = async (voice = currentVoice) => {
    if (liveServiceRef.current) {
      liveServiceRef.current.disconnect();
    }

    const service = new GeminiLiveService({
      onStatusChange: (status) => {
        setLiveStatus(status);
        if (status === 'connected') {
          setLiveError(null);
          setIsServerConfigured(true);
        } else if (status === 'listening') {
          setIsMicActive(true);
        } else if (status === 'disconnected') {
          setIsMicActive(false);
        }
      },
      onTurn: (turn) => {
        setTurns((prev) => {
          if (prev.some((t) => t.id === turn.id)) return prev;
          const next = [...prev, turn];
          return next.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        });
        setStreamText('');

        // Persist turn to IndexedDB under current chat
        const currentId = activeChatIdRef.current || liveServiceRef.current?.activeChatId;
        if (currentId) {
          chatDB.saveMessage({
            id: turn.id,
            chatId: currentId,
            role: turn.role,
            text: turn.text || '',
            toolAction: turn.toolAction,
            timestamp: turn.timestamp.getTime(),
          }).catch(console.warn);
        }
      },
      onStreamChunk: (chunk) => {
        setStreamText(chunk);
      },
      onInputVolume: (vol) => {
        setInputVolume(vol);
      },
      onOutputVolume: (vol) => {
        setOutputVolume(vol);
      },
      onError: (err, code) => {
        const formatted = formatLiveError(err, code);
        if (formatted.code === 'MISSING_API_KEY') {
          setIsServerConfigured(false);
        }
        setLiveError((prev) => {
          // Keep the more specific API key setup guidance instead of replacing it with a generic disconnect notice
          if (
            prev &&
            (prev.code === 'MISSING_API_KEY' || prev.code === 'AUTH_ERROR') &&
            formatted.code === 'CONNECTION_ERROR'
          ) {
            return prev;
          }
          return formatted;
        });
      },
      onOpenAssistedBrowser: (url) => {
        handleOpenBrowser(url);
      },
      onGetCurrentBrowserUrl: () => {
        return currentBrowserUrlRef.current || browserUrl;
      },
      onRenderCanvasApp: async (app) => {
        const currentId = activeChatIdRef.current || `chat-${Date.now()}`;
        const fileName = `${app.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.html`;
        const file = await fileStorage.createFile(currentId, fileName, app.code);
        setOpenedFile(file);
        setArtifactTab('view');
        setIsArtifactsOpen(true);
      },
      onLoadQuiz: async (quiz) => {
        const currentId = activeChatIdRef.current || `chat-${Date.now()}`;
        const fileName = `${quiz.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.quiz.json`;
        const file = await fileStorage.createFile(currentId, fileName, JSON.stringify(quiz, null, 2));
        setOpenedFile(file);
        setArtifactTab('view');
        setIsArtifactsOpen(true);
      },
      onSwitchCanvasTab: () => {
        setArtifactTab('view');
        setIsArtifactsOpen(true);
      },
    });

    service.setActiveChatId(activeChatId);
    service.setStudentContext(student);
    liveServiceRef.current = service;

    await service.connect(voice);
  };

  useEffect(() => {
    checkServerConfig().then((configured) => {
      if (configured === false) {
        setTutorialInitialStep(API_KEY_TUTORIAL_STEP_INDEX);
        setIsTutorialOpen(true);
      } else {
        initGeminiLive();
      }
    });
    return () => {
      liveServiceRef.current?.disconnect();
    };
  }, []);

  // Update Gemini student context whenever student state changes
  useEffect(() => {
    if (liveServiceRef.current) {
      liveServiceRef.current.setStudentContext(student);
    }
  }, [student]);

  const handleLoginSuccess = (user: StudentContext) => {
    const schedule = matchCoursesToSchedule(user.courses || []);
    const enrichedUser: StudentContext = { ...user, schedule };
    setStudent(enrichedUser);
    if (typeof window !== 'undefined') {
      localStorage.setItem('uajy_student_session', JSON.stringify(enrichedUser));
    }
    if (liveServiceRef.current) {
      liveServiceRef.current.setStudentContext(enrichedUser);
    }
    initGeminiLive(currentVoice);
    refreshChats(user.username);
  };

  const handleLogout = () => {
    setStudent(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('uajy_student_session');
    }
    if (liveServiceRef.current) {
      liveServiceRef.current.setStudentContext(null);
    }
    initGeminiLive(currentVoice);
    refreshChats(undefined);
  };

  // Select chat from IndexedDB
  const handleSelectChat = async (chatId: string) => {
    try {
      setActiveChatId(chatId);
      activeChatIdRef.current = chatId;
      if (liveServiceRef.current) {
        liveServiceRef.current.setActiveChatId(chatId);
      }
      setOpenedFile(null);
      const messages = await chatDB.getMessagesForChat(chatId);
      const chat = chats.find((c) => c.id === chatId);
      // Auto-heal: If first message is missing user prompt, reconstruct it from chat title
      if (messages.length > 0 && messages[0].role !== 'user' && chat?.title) {
        const restoredUserMsg = {
          id: `restored-user-${chat.createdAt || Date.now()}`,
          chatId,
          role: 'user' as const,
          text: chat.title,
          timestamp: (chat.createdAt || messages[0].timestamp) - 500,
        };
        chatDB.saveMessage(restoredUserMsg).catch(console.warn);
        messages.unshift(restoredUserMsg);
      }
      setTurns(
        messages.map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          toolAction: m.toolAction,
          timestamp: new Date(m.timestamp),
        }))
      );
      setStreamText('');
    } catch (err) {
      console.warn('Failed to load messages from IndexedDB:', err);
    }
  };

  // Delete chat from IndexedDB
  const handleDeleteChat = async (chatId: string) => {
    try {
      await chatDB.deleteChat(chatId);
      if (activeChatId === chatId) {
        setActiveChatId(null);
        if (liveServiceRef.current) {
          liveServiceRef.current.setActiveChatId(null);
        }
        setTurns([]);
        setOpenedFile(null);
      }
      refreshChats(student?.username);
    } catch (err) {
      console.warn('Failed to delete chat:', err);
    }
  };

  // Start new chat session (does NOT create session in DB until user types or uploads)
  const handleNewChat = () => {
    setActiveChatId(null);
    activeChatIdRef.current = null;
    if (liveServiceRef.current) {
      liveServiceRef.current.setActiveChatId(null);
    }
    setTurns([]);
    setOpenedFile(null);
    setStreamText('');
    setIsArtifactsOpen(false);
  };

  // Send message
  const handleSendMessage = async (text: string) => {
    let currentId = activeChatId;

    // Create a new chat session in IndexedDB if none is active
    if (!currentId) {
      currentId = `chat-${Date.now()}`;
      const title = text.length > 32 ? `${text.slice(0, 32)}...` : text;
      const newChat: DBChat = {
        id: currentId,
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        userId: student?.username,
      };

      try {
        await chatDB.saveChat(newChat);
        setActiveChatId(currentId);
        activeChatIdRef.current = currentId;
        if (liveServiceRef.current) {
          liveServiceRef.current.setActiveChatId(currentId);
        }
        refreshChats(student?.username);
      } catch (err) {
        console.warn('Failed to save chat to IndexedDB:', err);
      }
    } else {
      activeChatIdRef.current = currentId;
    }

    if (!liveServiceRef.current || !liveServiceRef.current.isConnected()) {
      await initGeminiLive();
    }
    liveServiceRef.current?.sendTextPrompt(text);
  };

  // Upload files from chat drag-and-drop or attachment & prompt AI
  const handleUploadFilesFromChat = async (files: FileList | File[], extraComment?: string) => {
    if (!files || files.length === 0) return;

    let currentId = activeChatId;
    if (!currentId) {
      currentId = `chat-${Date.now()}`;
      const firstFileName = files[0].name;
      const title = `Unggahan: ${firstFileName}`;
      const newChat: DBChat = {
        id: currentId,
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        userId: student?.username,
      };
      try {
        await chatDB.saveChat(newChat);
        setActiveChatId(currentId);
        activeChatIdRef.current = currentId;
        if (liveServiceRef.current) {
          liveServiceRef.current.setActiveChatId(currentId);
        }
        refreshChats(student?.username);
      } catch (err) {
        console.warn('Failed to save chat to IndexedDB:', err);
      }
    } else {
      activeChatIdRef.current = currentId;
    }

    const formatBytes = (bytes: number): string => {
      if (bytes === 0) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
    };

    const uploadedInfo: Array<{ name: string; sizeStr: string; type: string }> = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const buffer = await file.arrayBuffer();
      let textContent: string | undefined = undefined;

      if (
        file.type.startsWith('text/') ||
        file.name.endsWith('.tex') ||
        file.name.endsWith('.md') ||
        file.name.endsWith('.xml') ||
        file.name.endsWith('.json') ||
        file.name.endsWith('.py') ||
        file.name.endsWith('.js') ||
        file.name.endsWith('.ts') ||
        file.name.endsWith('.nxmd')
      ) {
        try {
          textContent = new TextDecoder('utf-8').decode(buffer);
        } catch {}
      }

      await fileStorage.saveFile(currentId, {
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        data: buffer,
        textContent,
        parentId: null,
      });

      uploadedInfo.push({
        name: file.name,
        sizeStr: formatBytes(file.size),
        type: file.type || 'file',
      });
    }

    // Format detailed prompt to AI
    const fileListMarkdown = uploadedInfo
      .map((item, idx) => `${idx + 1}. **${item.name}** (${item.sizeStr})`)
      .join('\n');

    let prompt = `Saya telah mengunggah ${uploadedInfo.length} berkas ke sesi chat ini:\n${fileListMarkdown}\n\nSilakan periksa dan pelajari berkas-berkas tersebut menggunakan tools Anda.`;
    if (extraComment && extraComment.trim()) {
      prompt += `\n\nCatatan tambahan dari pengguna: ${extraComment.trim()}`;
    }

    // Automatically send prompt to AI
    await handleSendMessage(prompt);
  };

  const handleToggleMic = () => {
    if (!liveServiceRef.current) return;
    const nextMute = isMicActive;
    setIsMicActive(!nextMute);
    liveServiceRef.current.setMicMuted(nextMute);
  };

  const handleSaveSettingsAndReconnect = (voiceName: string) => {
    setCurrentVoice(voiceName);
    initGeminiLive(voiceName);
  };

  const handleOpenBrowser = async (url: string) => {
    currentBrowserUrlRef.current = url;
    setBrowserUrl(url);
    if (activeChatId) {
      const bookmarkFile = await fileStorage.createFile(
        activeChatId,
        'portal.url',
        url,
        { description: 'Pintasan Portal UAJY' }
      );
      setOpenedFile(bookmarkFile);
    }
    setArtifactTab('view');
    setIsArtifactsOpen(true);
  };

  const isLoggedIn = !!student;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#f7f9fc] overflow-hidden font-sans text-slate-900">
      {/* Frosted Header with Sidebar Toggle, Panduan Guide, and Artifacts Toggle */}
      <Header
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        isBrowserOpen={isArtifactsOpen}
        onToggleBrowser={() => setIsArtifactsOpen(!isArtifactsOpen)}
        hasActiveSession={Boolean(activeChatId || isArtifactsTourPreview)}
        onOpenTutorial={() => handleOpenTutorial(0)}
      />

      {/* Main Workspace Layout (Sidebar + ChatCenter + Artifacts Workspace) */}
      <div className="flex-1 flex overflow-hidden relative">
        <Sidebar
          isOpen={isSidebarOpen}
          onCloseMobile={() => setIsSidebarOpen(false)}
          isLoggedIn={isLoggedIn}
          onOpenLogin={() => setIsLoginModalOpen(true)}
          onLogout={handleLogout}
          onOpenSettings={() => setIsSettingsModalOpen(true)}
          onOpenApiKey={() => setIsApiKeyModalOpen(true)}
          onOpenSchedule={() => setIsScheduleModalOpen(true)}
          onOpenMcp={() => setIsMcpModalOpen(true)}
          onOpenReminders={() => setIsReminderModalOpen(true)}
          student={student}
          chats={chats}
          activeChatId={activeChatId}
          onSelectChat={handleSelectChat}
          onDeleteChat={handleDeleteChat}
          onNewChat={handleNewChat}
          forceAccountMenuOpen={tourForceAccountMenu}
        />

        <ChatCenter
          isLoggedIn={isLoggedIn}
          student={student}
          turns={turns}
          liveStatus={liveStatus}
          liveError={liveError}
          onDismissError={() => setLiveError(null)}
          onRetryConnect={() => {
            setLiveError(null);
            checkServerConfig();
            initGeminiLive(currentVoice);
          }}
          onOpenApiKeyGuide={() => handleOpenTutorial(API_KEY_TUTORIAL_STEP_INDEX)}
          onOpenTutorial={() => handleOpenTutorial(0)}
          streamText={streamText}
          isMicActive={isMicActive}
          onToggleMic={handleToggleMic}
          onSendMessage={handleSendMessage}
          onUploadFiles={handleUploadFilesFromChat}
          onOpenBrowserUrl={handleOpenBrowser}
          inputVolume={inputVolume}
          outputVolume={outputVolume}
        />

        {/* Artifacts Workspace Panel (Files & Folders, View/Runner for SPA, Quiz, Browser, Documents) */}
        <ArtifactsPanel
          isOpen={Boolean((activeChatId || isArtifactsTourPreview) && isArtifactsOpen)}
          onClose={() => {
            setIsArtifactsTourPreview(false);
            setIsArtifactsOpen(false);
          }}
          activeChatId={activeChatId}
          activeTab={artifactTab}
          onTabChange={setArtifactTab}
          openedFile={openedFile}
          onFileSelect={setOpenedFile}
          initialBrowserUrl={browserUrl}
        />
      </div>

      {/* Interactive Spotlight Tutorial & Server API Key Guide */}
      <TutorialHighlight
        isOpen={isTutorialOpen}
        initialStep={tutorialInitialStep}
        isLoggedIn={isLoggedIn}
        onClose={handleCloseTutorial}
        onStepChange={handleTutorialStepChange}
        onRetryConnect={() => {
          setLiveError(null);
          checkServerConfig();
          initGeminiLive(currentVoice);
        }}
        isServerConfigured={isServerConfigured}
      />

      {/* Login Modal (Authenticates with Kuliah, SIKMA, and SIAKAD APIs) */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Settings Modal (Voice Only) */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        onSaveAndReconnect={handleSaveSettingsAndReconnect}
        onOpenApiKeyGuide={() => handleOpenTutorial(API_KEY_TUTORIAL_STEP_INDEX)}
        currentVoice={currentVoice}
      />

      {/* Dedicated Browser Gemini API Key Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onSaveAndReconnect={() => {
          setLiveError(null);
          checkServerConfig();
          initGeminiLive(currentVoice);
        }}
        onOpenApiKeyGuide={() => handleOpenTutorial(API_KEY_TUTORIAL_STEP_INDEX)}
      />

      {/* Dedicated MCP Endpoints & Tools Modal */}
      <McpModal
        isOpen={isMcpModalOpen}
        onClose={() => setIsMcpModalOpen(false)}
      />

      {/* Dedicated Reminders & Alarms Modal */}
      <ReminderModal
        isOpen={isReminderModalOpen}
        onClose={() => setIsReminderModalOpen(false)}
      />

      {/* Weekly Course Schedule Modal */}
      <ScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        schedule={student?.schedule || []}
        studentName={student?.fullName}
      />
    </div>
  );
};

export default App;
