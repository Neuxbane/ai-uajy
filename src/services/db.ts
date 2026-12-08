/**
 * IndexedDB storage engine for UAJY AI Assistant:
 * - Conversation history (chats, messages)
 * - Session-based File Manager (files, blobs, extracted text)
 * - Custom API Endpoints & Tool Registrations
 * - AI Reminders & Timers
 * - Interactive Canvas Quizzes
 */

export interface DBChat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  userId?: string;
}

export interface DBTurn {
  id: string;
  chatId: string;
  role: 'user' | 'model' | 'tool';
  text?: string;
  toolAction?: string;
  timestamp: number;
}

export interface DBFile {
  id: string;
  chatId: string;
  name: string;
  size: number;
  type: string;
  data: ArrayBuffer | Blob;
  textContent?: string;
  createdAt: number;
  isFolder?: boolean;
  parentId?: string | null;
  path?: string;
  conversionStatus?: 'pending' | 'processing' | 'done' | 'error';
  conversionProgress?: number;
  convertedFolderId?: string;
  metadata?: Record<string, unknown>;
}

export interface DBCustomEndpoint {
  id: string;
  name: string;
  url: string;
  description: string;
  requiresAuth: boolean;
  loginPath?: string;
  discoveredToolsCount: number;
  schema?: Record<string, unknown>;
  createdAt: number;
  lastTested?: number;
  status: 'active' | 'error' | 'pending';
}

export interface DBReminder {
  id: string;
  title: string;
  description?: string;
  triggerAt: number; // Unix timestamp ms
  completed: boolean;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

export interface DBQuiz {
  id: string;
  chatId?: string;
  title: string;
  description?: string;
  quizData: {
    title: string;
    description?: string;
    timeLimitSeconds?: number;
    questions: Array<{
      id: string;
      question: string;
      options: string[];
      correctAnswerIndex: number;
      explanation?: string;
    }>;
  };
  score?: number;
  completedAt?: number;
  createdAt: number;
}

const DB_NAME = 'uajy_ai_db';
const DB_VERSION = 2;

class IndexedDBService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB is not supported in this environment'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains('chats')) {
          const chatStore = db.createObjectStore('chats', { keyPath: 'id' });
          chatStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          chatStore.createIndex('userId', 'userId', { unique: false });
        }

        if (!db.objectStoreNames.contains('messages')) {
          const msgStore = db.createObjectStore('messages', { keyPath: 'id' });
          msgStore.createIndex('chatId', 'chatId', { unique: false });
          msgStore.createIndex('timestamp', 'timestamp', { unique: false });
        }

        if (!db.objectStoreNames.contains('files')) {
          const fileStore = db.createObjectStore('files', { keyPath: 'id' });
          fileStore.createIndex('chatId', 'chatId', { unique: false });
          fileStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('custom_endpoints')) {
          db.createObjectStore('custom_endpoints', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('reminders')) {
          const remStore = db.createObjectStore('reminders', { keyPath: 'id' });
          remStore.createIndex('triggerAt', 'triggerAt', { unique: false });
          remStore.createIndex('completed', 'completed', { unique: false });
        }

        if (!db.objectStoreNames.contains('quizzes')) {
          const quizStore = db.createObjectStore('quizzes', { keyPath: 'id' });
          quizStore.createIndex('chatId', 'chatId', { unique: false });
          quizStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  // --- CHATS ---
  async getAllChats(userId?: string): Promise<DBChat[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('chats', 'readonly');
      const store = tx.objectStore('chats');
      const request = store.getAll();

      request.onsuccess = () => {
        let chats: DBChat[] = request.result || [];
        if (userId) {
          chats = chats.filter((c) => !c.userId || c.userId === userId);
        }
        chats.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(chats);
      };

      request.onerror = () => reject(request.error);
    });
  }

  async saveChat(chat: DBChat): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('chats', 'readwrite');
      const store = tx.objectStore('chats');
      const request = store.put(chat);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async deleteChat(chatId: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['chats', 'messages', 'files'], 'readwrite');
      tx.objectStore('chats').delete(chatId);

      const msgStore = tx.objectStore('messages');
      const msgIndex = msgStore.index('chatId');
      const msgReq = msgIndex.getAllKeys(chatId);
      msgReq.onsuccess = () => {
        for (const k of msgReq.result) {
          msgStore.delete(k);
        }
      };

      const fileStore = tx.objectStore('files');
      const fileIndex = fileStore.index('chatId');
      const fileReq = fileIndex.getAllKeys(chatId);
      fileReq.onsuccess = () => {
        for (const k of fileReq.result) {
          fileStore.delete(k);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- MESSAGES / TURNS ---
  async getMessagesForChat(chatId: string): Promise<DBTurn[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('messages', 'readonly');
      const store = tx.objectStore('messages');
      const index = store.index('chatId');
      const request = index.getAll(chatId);

      request.onsuccess = () => {
        const messages: DBTurn[] = request.result || [];
        messages.sort((a, b) => a.timestamp - b.timestamp);
        resolve(messages);
      };

      request.onerror = () => reject(request.error);
    });
  }

  async saveMessage(message: DBTurn): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['messages', 'chats'], 'readwrite');
      tx.objectStore('messages').put(message);

      const chatStore = tx.objectStore('chats');
      const getChatReq = chatStore.get(message.chatId);
      getChatReq.onsuccess = () => {
        const chat: DBChat | undefined = getChatReq.result;
        if (chat) {
          chat.updatedAt = Date.now();
          chatStore.put(chat);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- FILE MANAGER (CHAT SESSION SCOPED) ---
  async getFilesForChat(chatId: string): Promise<DBFile[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readonly');
      const store = tx.objectStore('files');
      const index = store.index('chatId');
      const request = index.getAll(chatId);

      request.onsuccess = () => {
        const files: DBFile[] = request.result || [];
        files.sort((a, b) => b.createdAt - a.createdAt);
        resolve(files);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getFile(fileId: string): Promise<DBFile | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readonly');
      const store = tx.objectStore('files');
      const request = store.get(fileId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async saveFile(file: DBFile): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const req = store.put(file);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async deleteFile(fileId: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const req = store.delete(fileId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- CUSTOM ENDPOINTS ---
  async getCustomEndpoints(): Promise<DBCustomEndpoint[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('custom_endpoints', 'readonly');
      const store = tx.objectStore('custom_endpoints');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async saveCustomEndpoint(ep: DBCustomEndpoint): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('custom_endpoints', 'readwrite');
      const store = tx.objectStore('custom_endpoints');
      const req = store.put(ep);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async deleteCustomEndpoint(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('custom_endpoints', 'readwrite');
      const store = tx.objectStore('custom_endpoints');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- REMINDERS ---
  async getReminders(): Promise<DBReminder[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('reminders', 'readonly');
      const store = tx.objectStore('reminders');
      const req = store.getAll();
      req.onsuccess = () => {
        const list: DBReminder[] = req.result || [];
        list.sort((a, b) => a.triggerAt - b.triggerAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveReminder(rem: DBReminder): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('reminders', 'readwrite');
      const store = tx.objectStore('reminders');
      const req = store.put(rem);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async deleteReminder(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('reminders', 'readwrite');
      const store = tx.objectStore('reminders');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- QUIZZES ---
  async getQuizzes(chatId?: string): Promise<DBQuiz[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('quizzes', 'readonly');
      const store = tx.objectStore('quizzes');
      const req = store.getAll();
      req.onsuccess = () => {
        let list: DBQuiz[] = req.result || [];
        if (chatId) {
          list = list.filter((q) => q.chatId === chatId);
        }
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveQuiz(quiz: DBQuiz): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('quizzes', 'readwrite');
      const store = tx.objectStore('quizzes');
      const req = store.put(quiz);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

export const chatDB = new IndexedDBService();
