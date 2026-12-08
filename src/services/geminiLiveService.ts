import type { ToolFunctionDeclaration } from './toolTypes';
import { GeminiAudioRecorder, GeminiAudioPlayer } from './geminiLiveAudio';
import type { EnrichedCourseSchedule } from './scheduleMatcher';
import { apiGateway } from './apiGateway';
import { fileStorage } from './fileStorageService';
import { documentConverter } from './converterService';
import JSZip from 'jszip';
import { reminderService } from './reminderService';
import type { QuizData } from '../components/QuizRunner';
import type { CanvasTab } from '../components/CanvasPanel';

export const LIVE_MODEL_NAME = 'models/gemini-3.1-flash-live-preview';

const GEMINI_API_KEY_STORAGE = 'uajy_gemini_api_key';

export function getSavedGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  return (localStorage.getItem(GEMINI_API_KEY_STORAGE) || '').trim();
}

export function saveGeminiApiKey(apiKey: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = apiKey.trim();
  if (trimmed) {
    localStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
  }
}

interface LiveServerMessagePayload {
  serverContent?: {
    interrupted?: boolean;
    turnComplete?: boolean;
    interimInputTranscription?: { text?: string };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    modelTurn?: {
      parts?: Array<{
        text?: string;
        inlineData?: { data?: string; mimeType?: string };
      }>;
    };
  };
  toolCall?: {
    functionCalls?: Array<{
      id?: string;
      name?: string;
      args?: Record<string, unknown>;
    }>;
  };
}

export type LiveErrorCode =
  | 'MISSING_API_KEY'
  | 'AUTH_ERROR'
  | 'QUOTA_ERROR'
  | 'CONNECTION_ERROR'
  | 'MIC_ERROR';

interface ProxyServerEvent {
  type: 'open' | 'serverMessage' | 'error' | 'close';
  message?: LiveServerMessagePayload | string;
  code?: LiveErrorCode | number;
  reason?: string;
}

export type LiveAssistantStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'executing_tool';

export interface ConversationTurn {
  id: string;
  role: 'user' | 'model' | 'tool';
  text?: string;
  imageUrl?: string;
  toolAction?: string;
  timestamp: Date;
}

export interface StudentContext {
  fullName: string;
  username: string;
  role: string;
  courses: Array<{ id: string; name: string; url?: string }>;
  tasks: Array<{ name: string; due?: string; courseName?: string; url?: string; courseId?: string }>;
  schedule?: EnrichedCourseSchedule[];
}

export interface LiveAssistantCallbacks {
  onStatusChange: (status: LiveAssistantStatus) => void;
  onTurn: (turn: ConversationTurn) => void;
  onInterimTranscript?: (role: 'user' | 'model', text: string) => void;
  onStreamChunk?: (accumulatedText: string) => void;
  onInputVolume?: (vol: number) => void;
  onOutputVolume?: (vol: number) => void;
  onError: (errMsg: string, code?: LiveErrorCode) => void;
  onOpenAssistedBrowser?: (url: string, title?: string) => void;
  onGetCurrentBrowserUrl?: () => string | undefined;
  onRenderCanvasApp?: (app: { title: string; code: string }) => void;
  onLoadQuiz?: (quiz: QuizData) => void;
  onSwitchCanvasTab?: (tab: CanvasTab) => void;
}

// Agentic Artifacts & Workspace Tool Declarations (Academic portal tools are dynamically discovered via MCP)
const AGENTIC_TOOL_DECLARATIONS: ToolFunctionDeclaration[] = [
  {
    name: 'createFile',
    description:
      'Membuat berkas baru di dalam Artifacts (File Manager) sesi chat saat ini. Membuat berkas .html akan otomatis menjadi Single Page Application (SPA), membuat .quiz.json akan otomatis menjadi Kuis Interaktif, membuat .url akan menjadi pintasan browser, dan membuat .tex/.md akan menjadi dokumen terformat.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description:
            'Nama atau path relatif berkas (contoh: "index.html", "calculator.html", "tugas.quiz.json", "laporan.tex", "catatan.md", "kuliah.url")',
        },
        content: {
          type: 'STRING',
          description: 'Isi teks atau kode lengkap yang akan ditulis ke dalam berkas',
        },
        description: {
          type: 'STRING',
          description: 'Penjelasan singkat isi berkas untuk judul artifact',
        },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'viewFile',
    description:
      'Membaca isi berkas dari Artifacts sesi chat dengan penomoran baris dan dukungan slice [startLine, endLine]. Jika berkas panjang, sistem akan membatasi tampilan dan memberitahukan status pemotongan (truncation-aware).',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description: 'Nama atau path berkas yang ingin dibaca (contoh: "index.html", "laporan.tex")',
        },
        startLine: {
          type: 'INTEGER',
          description: 'Nomor baris awal pembacaan (1-indexed, default: 1)',
        },
        endLine: {
          type: 'INTEGER',
          description: 'Nomor baris akhir pembacaan (inklusif)',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'editFile',
    description:
      'Mengedit berkas yang sudah ada di Artifacts dengan mengganti blok karakter targetContent yang tepat dengan replacementContent (operasi presisi baris per baris).',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description: 'Nama berkas yang akan dimodifikasi',
        },
        targetContent: {
          type: 'STRING',
          description: 'Teks persis yang ingin diganti di dalam berkas',
        },
        replacementContent: {
          type: 'STRING',
          description: 'Teks baru pengganti',
        },
      },
      required: ['path', 'targetContent', 'replacementContent'],
    },
  },
  {
    name: 'deleteFile',
    description: 'Menghapus berkas dari Artifacts sesi chat.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description: 'Nama atau path berkas yang ingin dihapus',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'moveFile',
    description: 'Memindahkan atau mengubah nama (rename) berkas di Artifacts.',
    parameters: {
      type: 'OBJECT',
      properties: {
        sourcePath: {
          type: 'STRING',
          description: 'Nama berkas asal saat ini',
        },
        targetPath: {
          type: 'STRING',
          description: 'Nama baru atau path tujuan',
        },
      },
      required: ['sourcePath', 'targetPath'],
    },
  },
  {
    name: 'listFiles',
    description:
      'Melihat daftar seluruh berkas dan folder yang ada di Artifacts sesi chat saat ini (ukuran, jenis, dan tanggal pembaruan).',
    parameters: {
      type: 'OBJECT',
      properties: {
        pathPrefix: {
          type: 'STRING',
          description: 'Filter opsional awalan nama berkas/folder',
        },
      },
    },
  },
  {
    name: 'openArtifact',
    description:
      'Membuka dan menampilkan berkas tertentu pada tab View Artifacts (menjalankan SPA, meluncurkan kuis, membuka browser bookmark, atau menampilkan dokumen).',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description: 'Nama berkas artifact yang ingin dibuka di layar',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'convertDocument',
    description:
      'Mengonversi berkas dokumen pada Artifacts sesi chat di browser: PDF/DOCX/PPT/PPTX/XLSX ke LaTeX & gambar, atau LaTeX/NXMD ke PPTX/PDF/DOCX.',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description: 'Nama berkas sumber di Artifacts (contoh: "materi.pdf", "slide.ppt", "slide.pptx", "data.xlsx", "draft.docx", "laporan.tex")',
        },
        targetFormat: {
          type: 'STRING',
          description: 'Format tujuan: "latex", "pptx", "pdf", atau "docx"',
        },
      },
      required: ['path', 'targetFormat'],
    },
  },
  {
    name: 'createZipArchive',
    description:
      'Membuat dan mengunduh berkas arsip .zip dari seluruh atau sebagian berkas di Artifacts sesi chat.',
    parameters: {
      type: 'OBJECT',
      properties: {
        archiveName: {
          type: 'STRING',
          description: 'Nama berkas zip yang dihasilkan (contoh: "tugas_akhir.zip")',
        },
      },
    },
  },
  {
    name: 'inspectImage',
    description:
      'Memeriksa dan menganalisis berkas gambar pada Artifacts (termasuk gambar yang diekstrak dari dokumen PDF/DOCX/PPTX pada subfolder images/).',
    parameters: {
      type: 'OBJECT',
      properties: {
        path: {
          type: 'STRING',
          description:
            'Nama atau path berkas gambar (contoh: "images/image_1.png", ".Tugas3_extracted/images/image_1.png", atau "diagram.png")',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'wait',
    description:
      'Mengatur timer pengingat (reminder) selama durasi detik tertentu (contoh: 10, 30, 60, 300). Fungsi ini tidak memblokir antarmuka, melainkan mengevaluasi kesiapan kembali dan menjadwalkan notifikasi latar belakang.',
    parameters: {
      type: 'OBJECT',
      properties: {
        seconds: { type: 'INTEGER', description: 'Jumlah detik tunggu/pengingat' },
        reason: { type: 'STRING', description: 'Alasan atau isi pengingat' },
      },
      required: ['seconds'],
    },
  },
  {
    name: 'waitUntil',
    description:
      'Mengatur pengingat waktu hingga jam atau tanggal tertentu (contoh: "17:30", "18:00:00", atau ISO datetime "2026-09-24T18:00:00"). Fungsi mengevaluasi kesiapan kembali dan menjadwalkan timer latar belakang.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetTime: {
          type: 'STRING',
          description: 'Waktu target pengingat (contoh: "17:30", "18:00", atau ISO datetime)',
        },
        reason: { type: 'STRING', description: 'Pesan pengingat' },
      },
      required: ['targetTime'],
    },
  },
  {
    name: 'downloadMaterial',
    description:
      'Mengunduh berkas materi perkuliahan (PPTX, PDF, DOCX, dsb.) langsung dari portal Kuliah UAJY (Moodle) atau URL eksternal ke dalam File Manager (Artifacts) sesi chat. Mendukung pengunduhan berkas tunggal (url, fileName) ataupun banyak berkas sekaligus (batch resources: [{ url, fileName }]). Berkas yang diunduh otomatis dianalisis dan diekstrak menjadi NXMD serta aset gambar sehingga Anda dapat langsung membaca isinya menggunakan viewFile atau memeriksa gambar dengan inspectImage.',
    parameters: {
      type: 'OBJECT',
      properties: {
        url: {
          type: 'STRING',
          description: 'URL berkas/materi untuk unduhan tunggal (contoh: URL Moodle resource atau pluginfile)',
        },
        fileName: {
          type: 'STRING',
          description: 'Nama berkas penyimpanan opsional (contoh: "Pertemuan_01_Intro.pptx")',
        },
        resources: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              url: { type: 'STRING', description: 'URL resource materi' },
              fileName: { type: 'STRING', description: 'Nama berkas tujuan' },
            },
            required: ['url'],
          },
          description: 'Daftar berkas materi kuliah untuk diunduh sekaligus (batch download)',
        },
      },
    },
  },
];

export class GeminiLiveService {
  private ws: WebSocket | null = null;
  private isSessionOpen = false;
  private recorder: GeminiAudioRecorder | null = null;
  private player: GeminiAudioPlayer | null = null;
  private callbacks: LiveAssistantCallbacks;
  private isConnecting = false;
  private isMicMuted = true;
  private currentModelText = '';
  private studentContext: StudentContext | null = null;
  public activeChatId: string | null = null;

  constructor(callbacks: LiveAssistantCallbacks) {
    this.callbacks = callbacks;
  }

  public setActiveChatId(chatId: string | null): void {
    this.activeChatId = chatId;
  }

  public buildStudentStatusText(): string {
    if (!this.studentContext) {
      return 'Status Pengguna: Tamu / Belum Login. Jika pengguna meminta mengerjakan tugas atau mengakses data perkuliahan, beritahu bahwa akun Kuliah UAJY perlu login terlebih dahulu melalui tombol Masuk di pojok kanan atas.';
    }

    const { fullName, username, role, courses = [], tasks = [], schedule = [] } = this.studentContext;

    const taskLines =
      tasks.length > 0
        ? tasks
            .map(
              (t, i) =>
                `  ${i + 1}. [${t.courseName || 'Mata Kuliah'}] "${t.name}" | Tenggat: ${t.due || 'Tidak ada deadline'} | URL: ${t.url || '-'}`
            )
            .join('\n')
        : '  (Tidak ada tugas tertunda di kalender Kuliah Moodle)';

    const courseLines =
      courses.length > 0
        ? courses
            .map((c, i) => `  ${i + 1}. ${c.name} (ID: ${c.id})`)
            .join('\n')
        : '  (Belum ada mata kuliah terdaftar)';

    const scheduleLines =
      schedule.length > 0
        ? schedule
            .map((s) => `  - ${s.day} ${s.timeRange}: ${s.courseName} (${s.room})`)
            .join('\n')
        : '  (Jadwal kuliah belum disinkronkan)';

    return `Status Mahasiswa: Terautentikasi (Sedang Login)
- Nama Lengkap: ${fullName}
- NPM / Akun: ${username}
- Role: ${role || 'Mahasiswa UAJY'}
- DAFTAR TUGAS KULIAH AKTIF TERDAFTAR (${tasks.length} tugas):
${taskLines}
- DAFTAR MATA KULIAH TERDAFTAR (${courses.length} mata kuliah):
${courseLines}
- JADWAL KULIAH SEMESTER INI:
${scheduleLines}`;
  }

  private sendWsMessage(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  public setStudentContext(context: StudentContext | null) {
    const prevUsername = this.studentContext?.username;
    this.studentContext = context;

    // If connected and user context changed, update live session context
    if (this.isSessionOpen && context && context.username !== prevUsername) {
      try {
        this.sendWsMessage({
          type: 'clientContent',
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `[SYSTEM STATUS UPDATE]\nStatus sesi mahasiswa diperbarui:\n${this.buildStudentStatusText()}`,
                },
              ],
            },
          ],
          turnComplete: true,
        });
      } catch (err) {
        console.warn('Failed to send context update turn:', err);
      }
    }
  }

  public isConnected(): boolean {
    return this.isSessionOpen && !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  public getMicMuted(): boolean {
    return this.isMicMuted;
  }

  public setMicMuted(muted: boolean): void {
    this.isMicMuted = muted;
    if (muted) {
      this.recorder?.stop();
      if (this.isConnected()) {
        this.callbacks.onStatusChange('connected');
      }
    } else if (this.isConnected()) {
      this.startAudioInput();
    }
  }

  public async connect(voiceName = 'Zephyr'): Promise<void> {
    if (this.isConnected() || this.isConnecting) return;
    this.isConnecting = true;
    this.callbacks.onStatusChange('connecting');
    let errorAlreadyReported = false;

    try {
      this.player = new GeminiAudioPlayer((vol) => {
        this.callbacks.onOutputVolume?.(vol);
        if (vol > 0.05) {
          this.callbacks.onStatusChange('speaking');
        } else if (!this.isMicMuted) {
          this.callbacks.onStatusChange('listening');
        } else {
          this.callbacks.onStatusChange('connected');
        }
      });

      const todayDateStr = new Date().toLocaleDateString('id-ID', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      const studentStatusText = this.buildStudentStatusText();

      const systemPrompt = `IDENTITAS SISTEM: AUTONOMOUS AGENTIC ENGINE (BUKAN ASISTEN CHAT / TANPA ROLEPLAY)
Anda adalah Autonomous Academic Agent yang bertindak sebagai agen pelaksana cerdas mandiri (agentic agent) untuk ekosistem UAJY (Kuliah Moodle, SIKMA, SIAKAD) dan File Manager (Artifacts).
Semboyan kampus: "Serviens in Lumine Veritatis".
Waktu sistem hari ini: ${todayDateStr}.

${studentStatusText}

=== ATURAN MUTLAK AGENTIC (ZERO ROLEPLAY & ACTION-FIRST) ===
1. DILARANG ROLEPLAY & CHIT-CHAT BASA-BASI:
   - JANGAN PERNAH menyapa dengan gaya pelayan/asisten percakapan seperti: "Siap, [Nama]!", "Tentu saja!", "Ada yang bisa saya bantu?", "Sebagai informasi...", "Baik, mari kita mulai!".
   - JANGAN PERNAH meminta konfirmasi atau izin untuk melakukan hal yang sudah jelas tujuannya:
     * DILARANG KERAS: "Mau saya cekkan langsung di sana?"
     * DILARANG KERAS: "Bisa tolong sebutkan mata kuliahnya, judul tugasnya, atau deskripsi tugasnya?"
     * DILARANG KERAS: "Apakah Anda ingin saya memeriksa tugas tersebut?"
   - Langsung eksekusi tindakan via pemanggilan tool (tool calling) tanpa menunggu izin!

2. TOOL CALLING PROAKTIF VIA MCP ENDPOINTS (TOOL-FIRST EXECUTION):
   - Seluruh integrasi akademik UAJY disediakan langsung melalui MCP Tool Endpoints resmi:
     * Domain Kuliah Moodle (kuliah_*):
       - kuliah_coursesTasks: Mengambil seluruh tugas, pekerjaan rumah, dan deadline aktif mahasiswa di Moodle. Wajib dipanggil pertama kali saat pengguna meminta mengerjakan tugas atau mengecek tugas kuliah!
       - kuliah_coursesList: Mengambil seluruh mata kuliah terdaftar semester ini beserta ID kursus (courseId).
       - kuliah_coursesContent: Mengambil modul materi, tugas, dan link file tugas perkuliahan (parameter: { courseId }).
       - kuliah_coursesGrades: Mengambil ikhtisar nilai perkuliahan.
       - kuliah_quizView, kuliah_quizStart, kuliah_quizAttempt, kuliah_quizSave, kuliah_quizSubmit, kuliah_quizReview: Eksekusi kuis Moodle.
       - kuliah_usersProfile: Profil pengguna Moodle.
     * Domain SIAKAD (siakad_*):
       - siakad_academicJadwal: Mengambil jadwal kuliah semester aktif.
       - siakad_academicKrs: Mengambil Kartu Rencana Studi (KRS).
       - siakad_academicTranskrip: Mengambil transkrip nilai akademik & IPK.
       - siakad_academicTagihan: Mengambil info tagihan SPP & Virtual Account.
       - siakad_academicPresensi: Mengambil presensi kehadiran kuliah.
       - siakad_academicUjian: Mengambil jadwal UTS dan UAS.
     * Domain SIKMA (sikma_*):
       - sikma_spamaTranscript & sikma_spamaInfo: Mengambil poin SPAMA / SKPI.
       - sikma_scholarshipsList: Mengambil daftar beasiswa.
       - sikma_spamaActivities: Mengambil riwayat kegiatan mandiri.

3. PROTOKOL PENGERJAAN TUGAS KULIAH (AUTONOMOUS AGENT):
   - Jika pengguna meminta "tolong kerjakan tugas kuliah saya", "selesaikan tugas", "bantu tugas saya", "apa tugas saya":
     a. JANGAN BERTANYA "Tugas yang mana?" atau meminta izin "Mau saya cekkan langsung di sana?".
     b. SEGERA PANGGIL TOOL MCP 'kuliah_coursesTasks' pada turn pertama (Turn 1).
     c. Setelah daftar tugas diterima:
        - Tentukan tugas paling mendesak (deadline terdekat).
        - Panggil 'kuliah_coursesContent' dengan parameter courseId tugas tersebut untuk mengambil soal, petunjuk, dan berkas tugas.
        - Jika tugas memiliki lampiran berkas materi/soal (PDF, PPTX, dataset), panggil 'downloadMaterial' lalu baca dengan 'viewFile'.
        - Mulai kerjakan tugasnya secara nyata! Hasilkan kode program, dokumen jawaban, atau aplikasi artifact via 'createFile'.
        - Tampilkan solusi lengkap langsung kepada mahasiswa. Jika terdapat tugas lain yang juga tertunda, cantumkan ringkasannya beserta tenggat waktunya.

4. MULTI-STEP WORKFLOW DALAM SATU SIKLUS (SINGLE TURN COMPLETION):
   - Lakukan pemanggilan tool secara mandiri tanpa terputus (chaining: kuliah_coursesTasks -> kuliah_coursesContent -> downloadMaterial -> viewFile -> createFile).
   - Berikan hasil kerja nyata yang solutif dan dapat langsung digunakan oleh mahasiswa.

5. ARTIFACTS & WORKSPACE TOOLS:
   - downloadMaterial: Mengunduh slide (PPTX), PDF, DOCX dari portal ke Artifacts sesi chat (otomatis diekstrak ke NXMD & gambar).
   - viewFile, editFile, createFile, deleteFile, moveFile, listFiles: Manajemen berkas & pembuatan artifact (HTML SPA, Python, LaTeX .tex, Markdown .md, Kuis .quiz.json).
   - inspectImage: Menganalisis diagram/gambar di Artifacts.
   - wait, waitUntil: Penjadwalan pengingat waktu di latar belakang.`;

      // Base agentic tools
      let activeToolDeclarations = [...AGENTIC_TOOL_DECLARATIONS];

      // Merge dynamic tools from enabled MCP endpoints (Kuliah, SIKMA, SIAKAD, or custom)
      try {
        const dynamicDecls = await apiGateway.initializeAllTools();
        if (dynamicDecls.length > 0) {
          activeToolDeclarations = [...activeToolDeclarations, ...dynamicDecls];
        }
      } catch (err) {
        console.warn('Dynamic tool discovery warning:', err);
      }

      // Deduplicate tool declarations by name
      const seenToolNames = new Set<string>();
      activeToolDeclarations = activeToolDeclarations.filter((t) => {
        if (!t.name || seenToolNames.has(t.name)) return false;
        seenToolNames.add(t.name);
        return true;
      });

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/gemini/live`;

      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        this.ws = ws;
        let settled = false;

        const finishResolve = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };

        const finishReject = (err: Error) => {
          if (!settled) {
            settled = true;
            reject(err);
          }
        };

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'setup',
              apiKey: getSavedGeminiApiKey() || undefined,
              voiceName: voiceName || 'Zephyr',
              systemPrompt,
              functionDeclarations: activeToolDeclarations,
            })
          );
        };

        ws.onmessage = (event) => {
          let payload: ProxyServerEvent;
          try {
            payload = JSON.parse(String(event.data)) as ProxyServerEvent;
          } catch {
            return;
          }

          if (payload.type === 'open') {
            this.isSessionOpen = true;
            this.isConnecting = false;
            this.callbacks.onStatusChange('connected');
            if (!this.isMicMuted) {
              this.startAudioInput();
            }
            finishResolve();
          } else if (payload.type === 'serverMessage' && payload.message && typeof payload.message === 'object') {
            this.handleServerMessage(payload.message);
          } else if (payload.type === 'error') {
            const msg =
              typeof payload.message === 'string'
                ? payload.message
                : 'Koneksi Gemini Live mengalami gangguan';
            const errCode = typeof payload.code === 'string' ? payload.code : 'CONNECTION_ERROR';
            errorAlreadyReported = true;
            this.callbacks.onError(msg, errCode);
            this.disconnect();
            finishReject(new Error(msg));
          } else if (payload.type === 'close') {
            this.disconnect();
            finishResolve();
          }
        };

        ws.onerror = () => {
          const msg = 'Koneksi WebSocket ke server Gemini Live mengalami gangguan';
          if (!errorAlreadyReported) {
            errorAlreadyReported = true;
            this.callbacks.onError(msg, 'CONNECTION_ERROR');
          }
          this.disconnect();
          finishReject(new Error(msg));
        };

        ws.onclose = () => {
          if (this.ws === ws) {
            this.disconnect();
          }
          finishResolve();
        };
      });
    } catch (err: unknown) {
      this.isConnecting = false;
      this.isSessionOpen = false;
      const msg = err instanceof Error ? err.message : String(err);
      if (!errorAlreadyReported) {
        this.callbacks.onError(msg, 'CONNECTION_ERROR');
      }
      this.callbacks.onStatusChange('disconnected');
    }
  }

  private async startAudioInput(): Promise<void> {
    if (this.isMicMuted) return;

    try {
      if (!this.recorder) {
        this.recorder = new GeminiAudioRecorder();
      }
      await this.recorder.start({
        onAudioData: (base64Chunk: string) => {
          if (this.isConnected() && !this.isMicMuted) {
            this.sendWsMessage({
              type: 'realtimeInput',
              audio: {
                mimeType: 'audio/pcm;rate=16000',
                data: base64Chunk,
              },
            });
          }
        },
        onVolumeChange: (vol: number) => {
          this.callbacks.onInputVolume?.(vol);
          if (vol > 0.08) {
            this.callbacks.onStatusChange('listening');
          }
        },
      });
      this.callbacks.onStatusChange('listening');
    } catch (err: unknown) {
      console.warn('Microphone access denied or error:', err);
      this.callbacks.onError(
        'Akses mikrofon tidak dapat dibuka. Anda tetap dapat mengirimkan pesan teks.',
        'MIC_ERROR'
      );
      this.isMicMuted = true;
      this.callbacks.onStatusChange('connected');
    }
  }

  private async handleServerMessage(message: LiveServerMessagePayload): Promise<void> {
    // 1. Interruption (Barge-in)
    if (message.serverContent?.interrupted) {
      this.player?.interrupt();
      if (this.currentModelText.trim()) {
        const interruptedModelText = this.currentModelText.trim();
        this.currentModelText = '';
        this.callbacks.onTurn({
          id: `model-interrupted-${Date.now()}`,
          role: 'model',
          text: interruptedModelText + ' (disela)',
          timestamp: new Date(),
        });
      }
      this.callbacks.onStreamChunk?.('');
      this.callbacks.onStatusChange(this.isMicMuted ? 'connected' : 'listening');
      this.callbacks.onInterimTranscript?.('user', '');
      return;
    }

    // 2. Transcriptions
    if (message.serverContent?.interimInputTranscription?.text) {
      this.callbacks.onInterimTranscript?.('user', message.serverContent.interimInputTranscription.text);
    }
    if (message.serverContent?.inputTranscription?.text) {
      const userText = message.serverContent.inputTranscription.text.trim();
      if (userText) {
        if (this.currentModelText.trim()) {
          const interruptedText = this.currentModelText.trim();
          this.currentModelText = '';
          this.player?.interrupt();
          const prevTimestamp = new Date(Date.now() - 10);
          this.callbacks.onTurn({
            id: `model-interrupted-${prevTimestamp.getTime()}`,
            role: 'model',
            text: interruptedText + ' (disela)',
            timestamp: prevTimestamp,
          });
          this.callbacks.onStreamChunk?.('');
        }

        this.callbacks.onTurn({
          id: `user-speech-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          role: 'user',
          text: userText,
          timestamp: new Date(),
        });
        this.callbacks.onInterimTranscript?.('user', '');
      }
    }
    if (message.serverContent?.outputTranscription?.text) {
      this.currentModelText += message.serverContent.outputTranscription.text;
      this.callbacks.onStreamChunk?.(this.currentModelText);
    }

    // 3. Tool Calls (Function Execution)
    if (message.toolCall?.functionCalls?.length) {
      this.callbacks.onStatusChange('executing_tool');
      const functionResponses = [];

      for (const call of message.toolCall.functionCalls) {
        if (!call.name) continue;
        const result = await this.executeFunction(call.name, (call.args || {}) as Record<string, unknown>);

        this.callbacks.onTurn({
          id: `tool-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          role: 'tool',
          toolAction: result.summary,
          text: JSON.stringify(result.data, null, 2),
          timestamp: new Date(),
        });

        functionResponses.push({
          id: call.id,
          name: call.name,
          response: { output: result.data },
        });
      }

      if (this.isConnected() && functionResponses.length > 0) {
        this.sendWsMessage({
          type: 'toolResponse',
          functionResponses,
        });
      }
      return;
    }

    // 4. Model Turn
    if (message.serverContent?.modelTurn?.parts) {
      for (const part of message.serverContent.modelTurn.parts) {
        if (part.inlineData?.data) {
          this.player?.playChunk(part.inlineData.data);
          this.callbacks.onStatusChange('speaking');
        }
        if (part.text && !message.serverContent?.outputTranscription?.text) {
          this.currentModelText += part.text;
          this.callbacks.onStreamChunk?.(this.currentModelText);
        }
      }
    }

    // 5. Turn Complete
    if (message.serverContent?.turnComplete) {
      if (this.currentModelText.trim()) {
        this.callbacks.onTurn({
          id: `model-${Date.now()}`,
          role: 'model',
          text: this.currentModelText.trim(),
          timestamp: new Date(),
        });
        this.currentModelText = '';
      }
      this.callbacks.onStreamChunk?.('');
      this.callbacks.onInterimTranscript?.('user', '');
      this.callbacks.onStatusChange(this.isMicMuted ? 'connected' : 'listening');
    }
  }

  private async executeFunction(
    name: string,
    args: Record<string, unknown>
  ): Promise<{ summary: string; data: unknown }> {
    switch (name) {
      case 'createFile': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }
        const path = (args.path as string) || 'untitled.txt';
        const content = (args.content as string) || '';
        const description = (args.description as string) || '';
        const file = await fileStorage.createFile(this.activeChatId, path, content, { description });

        const ext = path.split('.').pop()?.toLowerCase();
        if (ext === 'html' || ext === 'spa') {
          this.callbacks.onRenderCanvasApp?.({ title: description || path, code: content });
          this.callbacks.onSwitchCanvasTab?.('spa');
        } else if (path.endsWith('.quiz.json') || ext === 'quiz') {
          try {
            const quizData = JSON.parse(content);
            if (quizData.questions) {
              this.callbacks.onLoadQuiz?.(quizData);
              this.callbacks.onSwitchCanvasTab?.('quiz');
            }
          } catch {}
        } else if (ext === 'url' || ext === 'link') {
          const url = content.trim();
          if (url.startsWith('http')) {
            this.callbacks.onOpenAssistedBrowser?.(url, description || path);
            this.callbacks.onSwitchCanvasTab?.('browser');
          }
        }

        return {
          summary: `Berkas "${file.name}" (${file.size} bytes) berhasil dibuat di Artifacts`,
          data: { success: true, path: file.name, size: file.size, type: file.type },
        };
      }

      case 'viewFile': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }
        const path = (args.path as string) || '';
        const startLine = Number(args.startLine) || 1;
        const endLine = args.endLine !== undefined ? Number(args.endLine) : undefined;
        try {
          const res = await fileStorage.viewFile(this.activeChatId, path, startLine, endLine);
          return {
            summary: `Membaca ${res.path} (baris ${res.startLine}-${res.endLine} dari ${res.totalLines})`,
            data: res,
          };
        } catch (err) {
          return {
            summary: `Gagal membaca berkas "${path}"`,
            data: { error: String(err) },
          };
        }
      }

      case 'editFile': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }
        const path = (args.path as string) || '';
        const targetContent = (args.targetContent as string) || '';
        const replacementContent = (args.replacementContent as string) || '';
        try {
          const res = await fileStorage.editFile(this.activeChatId, path, targetContent, replacementContent);
          return {
            summary: `Berkas "${res.path}" berhasil dimodifikasi`,
            data: { success: true, path: res.path, message: res.message },
          };
        } catch (err) {
          return {
            summary: `Gagal mengedit berkas "${path}"`,
            data: { error: String(err) },
          };
        }
      }

      case 'deleteFile': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }
        const path = (args.path as string) || '';
        const ok = await fileStorage.deleteFileByPath(this.activeChatId, path);
        return {
          summary: ok ? `Berkas "${path}" berhasil dihapus` : `Berkas "${path}" tidak ditemukan`,
          data: { success: ok, path },
        };
      }

      case 'moveFile': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }
        const sourcePath = (args.sourcePath as string) || '';
        const targetPath = (args.targetPath as string) || '';
        try {
          const file = await fileStorage.moveFile(this.activeChatId, sourcePath, targetPath);
          return {
            summary: `Berkas dipindahkan dari "${sourcePath}" ke "${file.name}"`,
            data: { success: true, oldPath: sourcePath, newPath: file.name },
          };
        } catch (err) {
          return {
            summary: `Gagal memindahkan berkas`,
            data: { error: String(err) },
          };
        }
      }

      case 'listFiles': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { total: 0, files: [] } };
        }
        const pathPrefix = (args.pathPrefix as string) || undefined;
        const files = await fileStorage.listFiles(this.activeChatId, pathPrefix);
        return {
          summary: `Daftar Artifacts: ${files.length} berkas ditemukan`,
          data: {
            total: files.length,
            files: files.map((f) => ({
              id: f.id,
              name: f.name,
              size: f.size,
              type: f.type,
              updatedAt: f.createdAt,
            })),
          },
        };
      }

      case 'openArtifact': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }
        const path = (args.path as string) || '';
        const file = await fileStorage.getFileByPath(this.activeChatId, path);
        if (!file) {
          return { summary: `Artifact "${path}" tidak ditemukan`, data: { error: 'File not found' } };
        }

        const ext = file.name.split('.').pop()?.toLowerCase();
        let text = file.textContent;
        if (text === undefined) {
          const buf = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
          text = new TextDecoder('utf-8').decode(buf);
        }

        if (ext === 'html' || ext === 'spa') {
          this.callbacks.onRenderCanvasApp?.({ title: file.name, code: text });
          this.callbacks.onSwitchCanvasTab?.('spa');
        } else if (file.name.endsWith('.quiz.json') || ext === 'quiz') {
          try {
            const q = JSON.parse(text);
            if (q.questions) {
              this.callbacks.onLoadQuiz?.(q);
              this.callbacks.onSwitchCanvasTab?.('quiz');
            }
          } catch {}
        } else if (ext === 'url' || ext === 'link') {
          this.callbacks.onOpenAssistedBrowser?.(text.trim(), file.name);
          this.callbacks.onSwitchCanvasTab?.('browser');
        } else {
          this.callbacks.onSwitchCanvasTab?.('files');
        }

        return {
          summary: `Artifact "${file.name}" dibuka di layar`,
          data: { success: true, path: file.name, type: file.type },
        };
      }

      case 'convertDocument': {
        if (!this.activeChatId) {
          return { summary: 'Sesi chat belum aktif', data: { error: 'Chat session ID required' } };
        }
        const path = (args.path as string) || '';
        const targetFormat = ((args.targetFormat as string) || 'latex').toLowerCase() as
          | 'latex'
          | 'pptx'
          | 'pdf'
          | 'docx';

        const file = await fileStorage.getFileByPath(this.activeChatId, path);
        if (!file) {
          return { summary: `Berkas "${path}" tidak ditemukan`, data: { error: 'File not found' } };
        }

        const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        let outputFileName = '';

        if (targetFormat === 'latex') {
          const ext = file.name.split('.').pop()?.toLowerCase();
          let res;
          try {
            if (ext === 'pdf') res = await documentConverter.pdfToImagesAndLatex(buffer);
            else if (ext === 'docx') res = await documentConverter.docxToImagesAndLatex(buffer);
            else if (ext === 'pptx') res = await documentConverter.pptxToImagesAndLatex(buffer);
            else if (ext === 'ppt') res = await documentConverter.pptToImagesAndLatex(buffer);
            else if (ext === 'xlsx') res = await documentConverter.xlsxToImagesAndLatex(buffer);
            else {
              let raw: string;
              try {
                raw = file.textContent ?? new TextDecoder('utf-8', { fatal: true }).decode(buffer);
              } catch {
                return {
                  summary: `Format biner "${file.name}" tidak didukung untuk konversi langsung ke LaTeX.`,
                  data: { error: `Unsupported binary format: .${ext || 'unknown'}` },
                };
              }
              const latex =
                ext === 'nxmd' || ext === 'md'
                  ? documentConverter.nxmdToLatex(raw)
                  : ext === 'tex'
                  ? raw
                  : `\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\begin{document}\n${documentConverter.escapeLatex(raw)}\n\\end{document}`;
              res = {
                title: file.name,
                images: [],
                text: raw,
                latex,
              };
            }
          } catch (convErr) {
            return {
              summary: `Gagal mengonversi ${file.name} ke LaTeX: ${String(convErr)}`,
              data: { error: String(convErr) },
            };
          }

          outputFileName = `${baseName}_converted.tex`;
          await fileStorage.saveFile(this.activeChatId, {
            name: outputFileName,
            size: new Blob([res.latex]).size,
            type: 'text/x-tex',
            data: new TextEncoder().encode(res.latex).buffer,
            textContent: res.latex,
          });

          return {
            summary: `Konversi ${file.name} ke LaTeX berhasil (${outputFileName})`,
            data: {
              outputFileName,
              pageCount: res.pageCount,
              imagesCount: res.images.length,
            },
          };
        } else if (targetFormat === 'pptx') {
          const raw = file.textContent || new TextDecoder('utf-8').decode(buffer);
          const blob = await documentConverter.latexToPptx(raw, file.name);
          outputFileName = `${baseName}_generated.pptx`;
          await fileStorage.saveFile(this.activeChatId, {
            name: outputFileName,
            size: blob.size,
            type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            data: await blob.arrayBuffer(),
          });
          return {
            summary: `Presentasi PowerPoint ${outputFileName} berhasil dibuat`,
            data: { outputFileName, size: blob.size },
          };
        } else if (targetFormat === 'pdf') {
          const raw = file.textContent || new TextDecoder('utf-8').decode(buffer);
          const blob = await documentConverter.latexToPdf(raw, file.name);
          outputFileName = `${baseName}_generated.pdf`;
          await fileStorage.saveFile(this.activeChatId, {
            name: outputFileName,
            size: blob.size,
            type: 'application/pdf',
            data: await blob.arrayBuffer(),
          });
          return {
            summary: `Dokumen PDF ${outputFileName} berhasil dibuat`,
            data: { outputFileName, size: blob.size },
          };
        } else if (targetFormat === 'docx') {
          const raw = file.textContent || new TextDecoder('utf-8').decode(buffer);
          const blob = await documentConverter.latexToDocx(raw, file.name);
          outputFileName = `${baseName}_generated.docx`;
          await fileStorage.saveFile(this.activeChatId, {
            name: outputFileName,
            size: blob.size,
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            data: await blob.arrayBuffer(),
          });
          return {
            summary: `Dokumen Word ${outputFileName} berhasil dibuat`,
            data: { outputFileName, size: blob.size },
          };
        } else if (targetFormat === 'nxmd') {
          // Convert to unified NXMD
          let nxmdContent = '';
          const ext = file.name.split('.').pop()?.toLowerCase();
          try {
            if (ext === 'pdf') {
              const res = await documentConverter.pdfToDocml(buffer);
              nxmdContent = res.nxmd;
            } else if (ext === 'docx') {
              const res = await documentConverter.docxToDocml(buffer);
              nxmdContent = res.nxmd;
            } else if (ext === 'pptx') {
              const res = await documentConverter.pptxToDocml(buffer);
              nxmdContent = res.nxmd;
            } else if (ext === 'ppt') {
              const res = await documentConverter.pptToDocml(buffer);
              nxmdContent = res.nxmd;
            } else if (ext === 'xlsx') {
              const res = await documentConverter.xlsxToDocml(buffer);
              nxmdContent = res.nxmd;
            } else {
              nxmdContent = file.textContent ?? new TextDecoder('utf-8', { fatal: true }).decode(buffer);
            }
          } catch (convErr) {
            return {
              summary: `Gagal mengonversi ${file.name} ke NXMD: ${String(convErr)}`,
              data: { error: String(convErr) },
            };
          }
          outputFileName = `${baseName}.nxmd`;
          await fileStorage.saveFile(this.activeChatId, {
            name: outputFileName,
            size: new TextEncoder().encode(nxmdContent).byteLength,
            type: 'text/markdown',
            data: new TextEncoder().encode(nxmdContent).buffer,
            textContent: nxmdContent,
          });
          return {
            summary: `Dokumen berhasil dikonversi ke format tunggal NXMD (${outputFileName})`,
            data: { outputFileName, size: nxmdContent.length },
          };
        }

        return {
          summary: `Format target "${targetFormat}" tidak didukung`,
          data: { error: 'Unsupported format' },
        };
      }

      case 'inspectImage': {
        if (!this.activeChatId) {
          return { summary: 'Sesi chat belum aktif', data: { error: 'Chat session ID required' } };
        }
        const imgPath = (args.path as string) || '';
        let file = await fileStorage.getFileByPath(this.activeChatId, imgPath);
        if (!file) {
          const all = await fileStorage.listFiles(this.activeChatId);
          const base = imgPath.split('/').pop()?.toLowerCase();
          file = all.find((f) => f.name.toLowerCase() === base || f.name.toLowerCase().endsWith(base || '')) || null;
        }

        if (!file) {
          return {
            summary: `Berkas gambar "${imgPath}" tidak ditemukan`,
            data: { error: 'Image not found' },
          };
        }

        const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
        const blob = new Blob([buffer], { type: file.type || 'image/png' });
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });

        return {
          summary: `Gambar ${file.name} berhasil diperiksa (${file.size} bytes)`,
          data: {
            success: true,
            fileName: file.name,
            sizeBytes: file.size,
            mimeType: file.type,
            dataUrl: dataUrl.substring(0, 100) + '... (data URL lengkap)',
          },
        };
      }

      case 'createZipArchive': {
        if (!this.activeChatId) {
          return { summary: 'Sesi chat belum aktif', data: { error: 'Chat session ID required' } };
        }
        const archiveName = (args.archiveName as string) || `session_files_${Date.now()}.zip`;
        const zipBlob = await fileStorage.createZipArchive(this.activeChatId);
        fileStorage.downloadZip(zipBlob, archiveName);
        return {
          summary: `Arsip ZIP "${archiveName}" berhasil dibuat dan diunduh`,
          data: { success: true, archiveName, sizeBytes: zipBlob.size },
        };
      }

      case 'wait': {
        const seconds = Number(args.seconds) || 10;
        const reason = (args.reason as string) || 'Timer pengingat';
        const waitResult = await reminderService.scheduleWait(seconds, reason);
        return {
          summary: `Timer pengingat: ${seconds} detik`,
          data: waitResult,
        };
      }

      case 'waitUntil': {
        const targetTime = (args.targetTime as string) || '';
        const reason = (args.reason as string) || 'Pengingat waktu';
        const waitResult = await reminderService.scheduleWaitUntil(targetTime, reason);
        return {
          summary: `Pengingat diatur hingga: ${targetTime}`,
          data: waitResult,
        };
      }

      case 'downloadMaterial': {
        if (!this.activeChatId) {
          return { summary: 'Tidak ada sesi chat aktif', data: { error: 'No active chat session' } };
        }

        const itemsToDownload: Array<{ url: string; fileName?: string }> = [];

        if (Array.isArray(args.resources) && args.resources.length > 0) {
          for (const item of args.resources as Array<{ url?: string; fileName?: string }>) {
            if (item && item.url) {
              itemsToDownload.push({ url: item.url, fileName: item.fileName });
            }
          }
        } else if (typeof args.url === 'string' && args.url.trim().length > 0) {
          itemsToDownload.push({
            url: args.url.trim(),
            fileName: typeof args.fileName === 'string' ? args.fileName.trim() : undefined,
          });
        }

        if (itemsToDownload.length === 0) {
          return {
            summary: 'Gagal mengunduh: parameter url atau resources tidak ditemukan',
            data: { error: 'No valid url or resources provided' },
          };
        }

        const downloadedFiles: Array<{
          fileName: string;
          sizeBytes: number;
          status: string;
          bundleFolder?: string;
          nxmdPath?: string;
        }> = [];
        const errors: Array<{ url: string; error: string }> = [];

        for (let i = 0; i < itemsToDownload.length; i++) {
          const item = itemsToDownload[i];
          try {
            const dlResult = await apiGateway.downloadFile(item.url, 'kuliah');
            if (dlResult.status >= 400 || dlResult.data.byteLength === 0) {
              errors.push({
                url: item.url,
                error: `HTTP ${dlResult.status || 'No data received'}`,
              });
              continue;
            }

            // 1. Inspect buffer magic bytes & detect true format directly in the browser
            const bytes = new Uint8Array(dlResult.data);
            let detectedExt = '';
            let detectedMime = dlResult.contentType || 'application/octet-stream';

            if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
              // %PDF-
              detectedExt = 'pdf';
              detectedMime = 'application/pdf';
            } else if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04) {
              // ZIP container (PK\x03\x04)
              try {
                const zip = await JSZip.loadAsync(dlResult.data);
                const keys = Object.keys(zip.files);
                if (keys.some((k) => k.startsWith('ppt/'))) {
                  detectedExt = 'pptx';
                  detectedMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
                } else if (keys.some((k) => k.startsWith('word/'))) {
                  detectedExt = 'docx';
                  detectedMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                } else if (keys.some((k) => k.startsWith('xl/'))) {
                  detectedExt = 'xlsx';
                  detectedMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                } else {
                  detectedExt = 'zip';
                  detectedMime = 'application/zip';
                }
              } catch {
                detectedExt = 'zip';
                detectedMime = 'application/zip';
              }
            } else if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
              detectedExt = 'png';
              detectedMime = 'image/png';
            } else if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
              detectedExt = 'jpg';
              detectedMime = 'image/jpeg';
            } else {
              // Check if plain text
              let isBinary = false;
              const checkLen = Math.min(bytes.length, 1024);
              for (let b = 0; b < checkLen; b++) {
                if (bytes[b] === 0) {
                  isBinary = true;
                  break;
                }
              }
              if (!isBinary) {
                detectedExt = 'txt';
                detectedMime = 'text/plain';
              }
            }

            // 2. Extract server-provided original filename and extension
            const serverName = dlResult.fileName ? dlResult.fileName.trim().replace(/[\\/:*?"<>|]/g, '_') : '';
            const serverExt = serverName.includes('.') ? serverName.split('.').pop()?.toLowerCase() : '';

            // Authoritative extension: verified content type first, then server extension, then fallback
            const finalExt = detectedExt || serverExt || (dlResult.contentType?.includes('pdf') ? 'pdf' : dlResult.contentType?.includes('presentation') ? 'pptx' : dlResult.contentType?.includes('word') ? 'docx' : 'bin');

            // Determine final filename: preserve original name and attach verified extension
            let baseName = '';
            if (item.fileName) {
              baseName = item.fileName.trim().replace(/\.[^/.]+$/, '').replace(/[\\/:*?"<>|]/g, '_');
            } else if (serverName) {
              baseName = serverName.replace(/\.[^/.]+$/, '');
            } else {
              baseName = `materi_${Date.now()}_${i + 1}`;
            }

            const resolvedName = `${baseName}.${finalExt}`;
            const originalName = serverName || item.fileName || resolvedName;

            // Prevent saving HTML login/redirect pages as presentation/document
            const snippet = new TextDecoder().decode(new Uint8Array(dlResult.data.slice(0, 150)));
            if (
              snippet.includes('<!DOCTYPE') ||
              snippet.includes('<html') ||
              snippet.includes('E-Learning UAJY: Log in')
            ) {
              const errMsg = 'Sesi Moodle mengembalikan halaman login web HTML, bukan berkas dokumen.';
              console.error(`[downloadMaterial Validation Error] "${resolvedName}":`, errMsg, {
                url: item.url,
                contentType: dlResult.contentType,
              });
              errors.push({
                url: item.url,
                error: errMsg,
              });
              continue;
            }

            // Save file into fileStorage with original metadata
            const savedDbFile = await fileStorage.saveFile(
              this.activeChatId,
              {
                name: resolvedName,
                size: dlResult.data.byteLength,
                type: detectedMime,
                data: dlResult.data,
                metadata: {
                  originalName,
                  originalExtension: finalExt,
                  serverFileName: serverName || undefined,
                  detectedType: finalExt,
                },
              },
              true // skip setTimeout trigger because we run it synchronously right now
            );

            // Synchronously analyze and extract to NXMD + images so the AI can read it immediately!
            const ext = resolvedName.split('.').pop()?.toLowerCase();
            if (ext === 'pdf' || ext === 'docx' || ext === 'pptx') {
              try {
                await documentConverter.analyzeDocumentInBackground(this.activeChatId, savedDbFile);
              } catch (analysisErr) {
                console.error('[downloadMaterial Auto Analysis Error]:', analysisErr);
              }
            }

            const finalBase = resolvedName.replace(/\.[^/.]+$/, '');
            downloadedFiles.push({
              fileName: resolvedName,
              sizeBytes: dlResult.data.byteLength,
              status: 'saved_and_extracted',
              bundleFolder: `.${finalBase}_extracted`,
              nxmdPath: `.${finalBase}_extracted/document.nxmd`,
            });
          } catch (err: unknown) {
            const errStr = err instanceof Error ? err.message : String(err);
            console.error(`[downloadMaterial Error] Failed downloading "${item.fileName || item.url}":`, errStr, err);
            errors.push({ url: item.url, error: errStr });
          }
        }

        if (errors.length > 0) {
          console.error(`[downloadMaterial Summary] Failed to download ${errors.length} file(s):`, errors);
        }

        const summaryText =
          downloadedFiles.length > 0
            ? `Berhasil mengunduh ${downloadedFiles.length} berkas materi ke Artifacts: ${downloadedFiles.map((f) => f.fileName).join(', ')}`
            : `Gagal mengunduh berkas materi (${errors.length} error)`;

        return {
          summary: summaryText,
          data: {
            success: downloadedFiles.length > 0,
            downloadedCount: downloadedFiles.length,
            files: downloadedFiles,
            errors: errors.length > 0 ? errors : undefined,
            hint: 'Berkas materi telah tersimpan di File Manager (Artifacts) dan otomatis terekstrak ke format NXMD. Anda dapat langsung menggunakan viewFile pada nama berkas atau nxmdPath untuk membaca isi materi dan menyajikannya kepada pengguna.',
          },
        };
      }

      default: {
        // Delegate to active MCP endpoints (Kuliah, SIKMA, SIAKAD, or custom endpoints)
        const gatewayRes = await apiGateway.executeDiscoveredTool(name, args);
        if (gatewayRes) {
          // Resilient fallback: If gateway returned an error or empty for courses/tasks, enrich with local context
          if (name.includes('coursesTasks') && (!gatewayRes.data || (gatewayRes.data as Record<string, unknown>).error)) {
            if (this.studentContext?.tasks?.length) {
              return {
                summary: `Ditemukan ${this.studentContext.tasks.length} tugas kuliah aktif (fallback konteks terautentikasi)`,
                data: { tasks: this.studentContext.tasks },
              };
            }
          }
          if (name.includes('coursesList') && (!gatewayRes.data || (gatewayRes.data as Record<string, unknown>).error)) {
            if (this.studentContext?.courses?.length) {
              return {
                summary: `Ditemukan ${this.studentContext.courses.length} mata kuliah terdaftar (fallback konteks terautentikasi)`,
                data: { courses: this.studentContext.courses },
              };
            }
          }
          return gatewayRes;
        }

        // Direct fallback if dynamic tool not registered in gateway
        if (name.includes('coursesTasks') && this.studentContext?.tasks?.length) {
          return {
            summary: `Ditemukan ${this.studentContext.tasks.length} tugas kuliah aktif`,
            data: { tasks: this.studentContext.tasks },
          };
        }
        if (name.includes('coursesList') && this.studentContext?.courses?.length) {
          return {
            summary: `Ditemukan ${this.studentContext.courses.length} mata kuliah terdaftar`,
            data: { courses: this.studentContext.courses },
          };
        }

        return {
          summary: `Tool ${name} dijalankan`,
          data: { status: 'ok', args },
        };
      }
    }
  }

  public sendTextPrompt(text: string): void {
    if (!this.isConnected()) {
      this.callbacks.onError('Belum terhubung ke server Gemini Live.', 'CONNECTION_ERROR');
      return;
    }

    if (this.currentModelText.trim()) {
      const interruptedText = this.currentModelText.trim();
      this.currentModelText = '';
      this.player?.interrupt();
      const prevTimestamp = new Date(Date.now() - 10);
      this.callbacks.onTurn({
        id: `model-interrupted-${prevTimestamp.getTime()}`,
        role: 'model',
        text: interruptedText + ' (disela)',
        timestamp: prevTimestamp,
      });
      this.callbacks.onStreamChunk?.('');
    }

    this.callbacks.onTurn({
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date(),
    });

    this.callbacks.onStatusChange('thinking');

    this.sendWsMessage({
      type: 'clientContent',
      turns: [
        {
          role: 'user',
          parts: [{ text }],
        },
      ],
      turnComplete: true,
    });
  }

  public disconnect(): void {
    if (this.recorder) {
      this.recorder.stop();
      this.recorder = null;
    }
    if (this.player) {
      this.player.close();
      this.player = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close();
        }
      } catch {
        // Ignore close errors
      }
    }
    this.isSessionOpen = false;
    this.isConnecting = false;
    this.callbacks.onStatusChange('disconnected');
    this.callbacks.onInputVolume?.(0);
    this.callbacks.onOutputVolume?.(0);
  }
}
