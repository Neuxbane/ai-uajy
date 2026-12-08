import React, { useState, useEffect, useRef } from 'react';
import {
  FolderOpen,
  Code,
  Download,
  RotateCw,
  Terminal,
  Maximize2,
  Minimize2,
  X,
  FileCode,
  FileText,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Save,
} from 'lucide-react';
import mammoth from 'mammoth';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import FileManager from './FileManager';
import QuizRunner, { type QuizData } from './QuizRunner';
import { fileStorage } from '../services/fileStorageService';
import { documentConverter } from '../services/converterService';
import type { DBFile } from '../services/db';

export type ArtifactTab = 'files' | 'view';

interface ArtifactsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeChatId: string | null;
  activeTab?: ArtifactTab;
  onTabChange?: (tab: ArtifactTab) => void;
  openedFile?: DBFile | null;
  onFileSelect?: (file: DBFile | null) => void;
  initialBrowserUrl?: string;
}

export const ArtifactsPanel: React.FC<ArtifactsPanelProps> = ({
  isOpen,
  onClose,
  activeChatId,
  openedFile,
  onFileSelect,
  initialBrowserUrl = 'https://kuliah.uajy.ac.id/my/',
}) => {
  // Tabs management: 'files' is the base file manager, or specific file ID
  const [activeTabId, setActiveTabId] = useState<string>('files');
  const [openTabs, setOpenTabs] = useState<DBFile[]>([]);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Panel width for side-by-side push layout (persisted in localStorage)
  const [panelWidth, setPanelWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('artifacts_panel_width');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 380 && val <= 1800) return val;
      }
    } catch {}
    if (typeof window !== 'undefined') {
      return Math.max(500, Math.min(840, Math.round(window.innerWidth * 0.48)));
    }
    return 640;
  });

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    return typeof window !== 'undefined' ? window.innerWidth < 768 : false;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
      setPanelWidth((prev) => Math.min(prev, Math.max(380, window.innerWidth - 320)));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isResizingRef = useRef<boolean>(false);

  const startResizing = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      const newWidth = window.innerWidth - moveEvent.clientX;
      const minW = 380;
      const maxW = Math.max(minW, window.innerWidth - 320);
      const clamped = Math.max(minW, Math.min(maxW, newWidth));
      setPanelWidth(clamped);
    };

    const handleMouseUp = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      try {
        localStorage.setItem('artifacts_panel_width', String(panelWidth));
      } catch {}
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Active file being viewed
  const activeFile = openTabs.find((f) => f.id === activeTabId) || null;

  // SPA Runner state
  const [showCodeView, setShowCodeView] = useState<boolean>(false);
  const [editableCode, setEditableCode] = useState<string>('');
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);
  const [isSavedCode, setIsSavedCode] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // PDF Viewer state
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfSubView, setPdfSubView] = useState<'visual' | 'docml' | 'images'>('visual');

  // DOCX Viewer state
  const [docxHtml, setDocxHtml] = useState<string>('');
  const [docxSubView, setDocxSubView] = useState<'word' | 'docml' | 'text'>('word');

  // PPTX Viewer state (Actual browser-rendered presentation)
  const [pptxSlides, setPptxSlides] = useState<
    Array<{
      title: string;
      bullets: Array<{ text: string; level: number; bold?: boolean }>;
      images?: Array<{ name: string; url: string }>;
      tables?: Array<{ headers: string[]; rows: string[][] }>;
    }>
  >([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
  const [pptxSubView, setPptxSubView] = useState<'slides' | 'docml'>('slides');
  const [isSlideFullscreen, setIsSlideFullscreen] = useState<boolean>(false);

  // Image Viewer state
  const [imageZoom, setImageZoom] = useState<number>(100);
  const [imageDataUrl, setImageDataUrl] = useState<string>('');

  // Structured bundle content (DocML / LaTeX / extracted images)
  const [extractedDocml, setExtractedDocml] = useState<string>('');
  const [extractedImages, setExtractedImages] = useState<string[]>([]);

  // Browser state if viewing .url file
  const [browserUrl, setBrowserUrl] = useState<string>(initialBrowserUrl);

  // Responsive SPA preview width: 'full' | 'tablet' | 'mobile'
  const [spaViewport, setSpaViewport] = useState<'full' | 'tablet' | 'mobile'>('full');

  // Listen to open file requests from parent
  useEffect(() => {
    if (openedFile) {
      handleOpenFile(openedFile);
    }
  }, [openedFile]);

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  // Handle opening a file in a new or existing tab
  const handleOpenFile = async (file: DBFile) => {
    // Add to open tabs if not present
    setOpenTabs((prev) => {
      const exists = prev.some((f) => f.id === file.id);
      return exists ? prev : [...prev, file];
    });

    setActiveTabId(file.id);
    onFileSelect?.(file);
    setShowCodeView(false);
    setIsSavedCode(false);

    const ext = file.name.split('.').pop()?.toLowerCase();

    // 1. Text & Code extraction
    let text = file.textContent;
    if (text === undefined) {
      const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
      try {
        text = new TextDecoder('utf-8').decode(buffer);
      } catch {
        text = '';
      }
    }
    setEditableCode(text || '');
    setConsoleLogs([]);

    // 2. Load extracted bundle DocML if available
    setExtractedDocml('');
    setExtractedImages([]);
    if (file.convertedFolderId && activeChatId) {
      try {
        const bundleFiles = await fileStorage.getFolderContents(activeChatId, file.convertedFolderId, true);
        const nxmd = bundleFiles.find((f) => f.name === 'document.nxmd' || f.name.endsWith('.nxmd'));
        const xml = bundleFiles.find((f) => f.name === 'document.xml');
        const tex = bundleFiles.find((f) => f.name === 'document.tex');
        if (nxmd?.textContent) {
          setExtractedDocml(nxmd.textContent);
          text = nxmd.textContent;
        } else if (file.textContent) {
          setExtractedDocml(file.textContent);
          text = file.textContent;
        } else if (xml?.textContent) {
          setExtractedDocml(xml.textContent);
        } else if (tex?.textContent) {
          setExtractedDocml(tex.textContent);
        }

        // Check images subfolder
        const imgFolder = bundleFiles.find((f) => f.name === 'images' && f.isFolder);
        if (imgFolder) {
          const imgs = await fileStorage.getFolderContents(activeChatId, imgFolder.id, true);
          const urls = imgs.map((img) => {
            const blob = img.data instanceof Blob ? img.data : new Blob([img.data], { type: img.type });
            return URL.createObjectURL(blob);
          });
          setExtractedImages(urls);
        }
      } catch (err) {
        console.warn('Error loading bundle:', err);
      }
    }

    // 3. Format-specific setups
    if (ext === 'pdf') {
      const blob = file.data instanceof Blob ? file.data : new Blob([file.data], { type: 'application/pdf' });
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
      const url = URL.createObjectURL(blob);
      setPdfBlobUrl(url);
      setPdfSubView('visual');
    } else if (ext === 'docx' || ext === 'doc') {
      try {
        const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
        const res = await mammoth.convertToHtml(
          { arrayBuffer: buffer },
          { convertImage: (mammoth as any).images.dataUri }
        );
        setDocxHtml(res.value);
      } catch {
        setDocxHtml('<p class="text-red-500">Gagal mengurai dokumen Word.</p>');
      }
      setDocxSubView('word');
    } else if (ext === 'pptx' || ext === 'ppt') {
      setCurrentSlideIndex(0);
      setPptxSubView('slides');

      // 1. Inspect buffer: verify whether this is an actual PPTX zip
      const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
      const bytes = new Uint8Array(buffer);
      const isZip =
        bytes.length >= 4 &&
        bytes[0] === 0x50 &&
        bytes[1] === 0x4B &&
        bytes[2] === 0x03 &&
        bytes[3] === 0x04;

      if (!isZip) {
        // If not a ZIP archive, auto-detect if plain text (e.g. requirements.txt)
        let isText = true;
        const checkLen = Math.min(bytes.length, 1024);
        for (let i = 0; i < checkLen; i++) {
          if (bytes[i] === 0) {
            isText = false;
            break;
          }
        }
        if (isText) {
          setShowCodeView(true);
          const decoded = new TextDecoder('utf-8').decode(bytes);
          setEditableCode(decoded);
          return;
        }
      }

      // 2. Parse the ACTUAL PPTX SLIDES directly from the file buffer in the browser!
      try {
        const actualSlides = await documentConverter.parseActualPptx(buffer);
        if (actualSlides.length > 0) {
          setPptxSlides(actualSlides);
          return;
        }
      } catch (err) {
        console.warn('Could not parse actual PPTX slides in browser, falling back:', err);
      }

      // Fallback placeholder
      setPptxSlides([
        {
          title: file.name,
          bullets: [{ text: 'Presentasi berhasil dianalisis di latar belakang.', level: 0 }],
        },
      ]);
    } else if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext || '')) {
      const blob = file.data instanceof Blob ? file.data : new Blob([file.data], { type: file.type });
      const reader = new FileReader();
      reader.onload = () => setImageDataUrl(reader.result as string);
      reader.readAsDataURL(blob);
      setImageZoom(100);
    } else if (ext === 'url' || ext === 'link') {
      const u = (text || '').trim();
      if (u.startsWith('http')) setBrowserUrl(u);
    }
  };

  // Close tab
  const handleCloseTab = (fileId: string) => {
    const nextTabs = openTabs.filter((f) => f.id !== fileId);
    setOpenTabs(nextTabs);
    if (activeTabId === fileId) {
      if (nextTabs.length > 0) {
        handleOpenFile(nextTabs[nextTabs.length - 1]);
      } else {
        setActiveTabId('files');
        onFileSelect?.(null);
      }
    }
  };

  // Listen to frame logs for SPA runner
  useEffect(() => {
    const handleFrameMessage = (e: MessageEvent) => {
      if (e.data?.type === 'CANVAS_CONSOLE_LOG') {
        setConsoleLogs((prev) => [...prev.slice(-49), e.data.log]);
      }
    };
    window.addEventListener('message', handleFrameMessage);
    return () => window.removeEventListener('message', handleFrameMessage);
  }, []);

  // Save edited code to fileStorage
  const handleSaveCode = async () => {
    if (!activeFile || !activeChatId) return;
    try {
      const encoded = new TextEncoder().encode(editableCode);
      activeFile.data = encoded.buffer;
      activeFile.textContent = editableCode;
      activeFile.size = encoded.byteLength;
      await fileStorage.saveFile(activeChatId, activeFile, true);
      setIsSavedCode(true);
      setTimeout(() => setIsSavedCode(false), 2000);
    } catch (err) {
      alert('Gagal menyimpan perubahan: ' + String(err));
    }
  };

  // Sanitize SPA code
  const getSanitizedSrcDoc = (rawCode: string) => {
    if (!rawCode || rawCode.trim().length === 0) {
      return `
        <!DOCTYPE html>
        <html>
          <head><script src="https://cdn.tailwindcss.com"></script></head>
          <body class="h-screen flex items-center justify-center bg-slate-900 text-white font-sans p-6 text-center">
            <p class="text-xs text-slate-400">Berkas HTML kosong.</p>
          </body>
        </html>
      `;
    }

    const consoleCaptureScript = `
      <script>
        (function() {
          const sendLog = (type, args) => {
            try {
              const msg = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
              window.parent.postMessage({ type: 'CANVAS_CONSOLE_LOG', log: '[' + type.toUpperCase() + '] ' + msg }, '*');
            } catch(e) {}
          };
          console.log = (...args) => sendLog('log', args);
          console.warn = (...args) => sendLog('warn', args);
          console.error = (...args) => sendLog('error', args);
        })();
      </script>
    `;

    if (rawCode.includes('<!DOCTYPE') || rawCode.includes('<html')) {
      return rawCode.replace('<head>', `<head>${consoleCaptureScript}<script src="https://cdn.tailwindcss.com"></script>`);
    }

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <script src="https://cdn.tailwindcss.com"></script>
          ${consoleCaptureScript}
        </head>
        <body class="bg-slate-50 text-slate-900 font-sans p-4">
          ${rawCode}
        </body>
      </html>
    `;
  };

  // Render KaTeX Math safely
  const renderMathContent = (content: string) => {
    const parts = content.split(/(\$\$[\s\S]*?\$\$|\$.*?\$)/g);
    return (
      <div className="space-y-2 leading-relaxed text-sm text-slate-800">
        {parts.map((part, idx) => {
          if (part.startsWith('$$') && part.endsWith('$$')) {
            const math = part.slice(2, -2);
            try {
              const html = katex.renderToString(math, { displayMode: true, throwOnError: false });
              return <div key={idx} dangerouslySetInnerHTML={{ __html: html }} className="my-3 overflow-x-auto" />;
            } catch {
              return <pre key={idx} className="text-red-500 font-mono text-xs">{part}</pre>;
            }
          } else if (part.startsWith('$') && part.endsWith('$')) {
            const math = part.slice(1, -1);
            try {
              const html = katex.renderToString(math, { displayMode: false, throwOnError: false });
              return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
            } catch {
              return <span key={idx} className="text-red-500 font-mono text-xs">{part}</span>;
            }
          }
          return <span key={idx} className="whitespace-pre-wrap">{part}</span>;
        })}
      </div>
    );
  };

  // File Icon
  const getTabIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return <FileText className="w-3.5 h-3.5 text-red-500" />;
    if (ext === 'docx' || ext === 'doc') return <FileText className="w-3.5 h-3.5 text-blue-600" />;
    if (ext === 'pptx' || ext === 'ppt') return <FileText className="w-3.5 h-3.5 text-orange-500" />;
    if (ext === 'html' || ext === 'htm') return <FileCode className="w-3.5 h-3.5 text-emerald-500" />;
    if (ext === 'json') return <FileCode className="w-3.5 h-3.5 text-amber-500" />;
    if (['png', 'jpg', 'jpeg'].includes(ext || '')) return <ImageIcon className="w-3.5 h-3.5 text-purple-500" />;
    return <FileText className="w-3.5 h-3.5 text-slate-500" />;
  };

  if (!isOpen) return null;

  // Active file type detection
  const fileExt = activeFile?.name.split('.').pop()?.toLowerCase() || '';
  const isPdf = fileExt === 'pdf';
  const isDocx = fileExt === 'docx' || fileExt === 'doc';
  const isPptx = fileExt === 'pptx' || fileExt === 'ppt';
  const isSpa = fileExt === 'html' || fileExt === 'htm';
  const isQuiz = fileExt === 'json' && activeFile?.name.includes('quiz');
  const isUrl = fileExt === 'url' || fileExt === 'link';
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(fileExt);
  const isCodeOrDoc = !isPdf && !isDocx && !isPptx && !isSpa && !isQuiz && !isUrl && !isImage;

  // Parse quiz if quiz file
  let quizData: QuizData | null = null;
  if (isQuiz && activeFile?.textContent) {
    try {
      quizData = JSON.parse(activeFile.textContent) as QuizData;
    } catch {}
  }

  return (
    <div
      data-tour="artifacts-panel"
      style={
        !isFullscreen
          ? {
              width: isMobile ? '100%' : `${panelWidth}px`,
              maxWidth: isMobile ? '100%' : '85vw',
            }
          : undefined
      }
      className={`bg-white border-l border-slate-200 flex flex-col transition-all duration-150 ${
        isFullscreen
          ? 'fixed inset-0 z-50 shadow-2xl'
          : isMobile
          ? 'fixed inset-x-0 top-14 bottom-0 z-30 shadow-2xl'
          : 'relative h-full shrink-0 z-20 shadow-md'
      }`}
    >
      {/* Draggable Resizer Bar on the Left Edge (Desktop) */}
      {!isFullscreen && !isMobile && (
        <div
          onMouseDown={startResizing}
          title="Geser untuk mengatur lebar panel"
          className="absolute -left-1.5 top-0 bottom-0 w-3 hover:w-4 cursor-col-resize z-50 flex items-center justify-center group select-none"
        >
          <div className="w-1 h-12 bg-slate-300 group-hover:bg-[#185ba8] rounded-full transition-colors shadow-xs" />
        </div>
      )}
      {/* Top Header */}
      <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-blue-400" />
          <h2 className="text-xs font-bold text-slate-100">Artifacts Workspace</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={onClose}
            title="Tutup Panel"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Dynamic Tabs Bar (File Manager Tab + Open File Tabs) */}
      <div className="bg-slate-100 border-b border-slate-200 px-3 pt-2 flex items-center gap-1.5 overflow-x-auto">
        {/* Base File Manager Tab */}
        <button
          onClick={() => setActiveTabId('files')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer ${
            activeTabId === 'files'
              ? 'bg-white text-[#185ba8] shadow-xs border-t-2 border-t-[#185ba8]'
              : 'text-slate-600 hover:bg-slate-200'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Berkas & Folder
        </button>

        {/* Dynamically Opened File Tabs */}
        {openTabs.map((tabFile) => {
          const isActive = activeTabId === tabFile.id;
          return (
            <div
              key={tabFile.id}
              onClick={() => handleOpenFile(tabFile)}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-t-xl cursor-pointer transition-all border-t-2 ${
                isActive
                  ? 'bg-white text-[#185ba8] border-t-[#185ba8] shadow-xs'
                  : 'bg-slate-200/70 text-slate-600 border-t-transparent hover:bg-slate-200'
              }`}
            >
              {getTabIcon(tabFile.name)}
              <span className="truncate max-w-[140px]">{tabFile.name}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseTab(tabFile.id);
                }}
                className="p-0.5 hover:bg-slate-300 hover:text-slate-900 rounded-full transition-colors cursor-pointer"
                title="Tutup Berkas"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {/* Quick Download if viewing a file */}
        {activeFile && activeTabId !== 'files' && (
          <div className="ml-auto flex items-center gap-1 pb-1">
            <button
              onClick={() => fileStorage.downloadFile(activeFile)}
              title="Unduh Berkas Ini"
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* ============================================================== */}
        {/* 1. FILE MANAGER VIEW (Active when activeTabId === 'files') */}
        {/* ============================================================== */}
        {activeTabId === 'files' && (
          <div className="h-full flex flex-col">
            <FileManager chatId={activeChatId} onOpenFile={handleOpenFile} />
          </div>
        )}

        {/* ============================================================== */}
        {/* 2. DYNAMIC FORMAT-AWARE RUNNERS & VIEWERS */}
        {/* ============================================================== */}
        {activeFile && activeTabId !== 'files' && (
          <div className="h-full flex flex-col overflow-hidden bg-slate-100">
            {/* ------------------------------------------------------------ */}
            {/* A. PDF VIEWER */}
            {/* ------------------------------------------------------------ */}
            {isPdf && (
              <div className="h-full flex flex-col bg-slate-900">
                {/* Sub navigation bar */}
                <div className="bg-slate-800 border-b border-slate-700 px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-200">{activeFile.name}</span>
                    <span className="text-[10px] bg-red-900/60 text-red-300 px-2 py-0.5 rounded font-semibold border border-red-700/50">
                      PDF Document
                    </span>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg">
                    <button
                      onClick={() => setPdfSubView('visual')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        pdfSubView === 'visual' ? 'bg-[#185ba8] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Dokumen PDF
                    </button>
                    {extractedDocml && (
                      <button
                        onClick={() => setPdfSubView('docml')}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          pdfSubView === 'docml' ? 'bg-[#185ba8] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Struktur NXMD
                      </button>
                    )}
                    {extractedImages.length > 0 && (
                      <button
                        onClick={() => setPdfSubView('images')}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          pdfSubView === 'images' ? 'bg-[#185ba8] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Gambar Dokumen ({extractedImages.length})
                      </button>
                    )}
                  </div>
                </div>

                {/* PDF Sub View Render */}
                <div className="flex-1 overflow-hidden">
                  {pdfSubView === 'visual' && pdfBlobUrl && (
                    <iframe src={pdfBlobUrl} className="w-full h-full border-0" title={activeFile.name} />
                  )}

                  {pdfSubView === 'docml' && (
                    <div className="h-full overflow-y-auto p-6 bg-slate-900 text-slate-200 font-mono text-xs leading-relaxed">
                      <pre className="whitespace-pre-wrap">{extractedDocml}</pre>
                    </div>
                  )}

                  {pdfSubView === 'images' && (
                    <div className="h-full overflow-y-auto p-6 grid grid-cols-2 gap-4">
                      {extractedImages.map((src, i) => (
                        <div key={i} className="bg-slate-800 p-3 rounded-xl border border-slate-700">
                          <img src={src} alt={`Gambar ${i + 1}`} className="w-full rounded shadow object-contain max-h-60" />
                          <div className="flex justify-between items-center mt-2 text-xs text-slate-300">
                            <span>Gambar {i + 1}</span>
                            <a href={src} download={`image_${i + 1}.png`} className="text-blue-400 hover:underline">
                              Unduh
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* B. WORD / DOCX VIEWER */}
            {/* ------------------------------------------------------------ */}
            {isDocx && (
              <div className="h-full flex flex-col bg-slate-200/70">
                <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">{activeFile.name}</span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-semibold">
                      Word Document
                    </span>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                    <button
                      onClick={() => setDocxSubView('word')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        docxSubView === 'word' ? 'bg-[#185ba8] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Tampilan Dokumen
                    </button>
                    {extractedDocml && (
                      <button
                        onClick={() => setDocxSubView('docml')}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          docxSubView === 'docml' ? 'bg-[#185ba8] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Struktur NXMD
                      </button>
                    )}
                    <button
                      onClick={() => setDocxSubView('text')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        docxSubView === 'text' ? 'bg-[#185ba8] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Teks Mentah
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  {docxSubView === 'word' && (
                    <div className="max-w-3xl mx-auto bg-white p-12 rounded-xl shadow-lg border border-slate-200 min-h-[900px]">
                      <div
                        className="prose prose-slate max-w-none text-slate-800 leading-relaxed font-serif"
                        dangerouslySetInnerHTML={{ __html: docxHtml }}
                      />
                    </div>
                  )}

                  {docxSubView === 'docml' && (
                    <div className="max-w-4xl mx-auto bg-slate-900 text-slate-200 p-6 rounded-xl font-mono text-xs leading-relaxed overflow-x-auto">
                      <pre className="whitespace-pre-wrap">{extractedDocml}</pre>
                    </div>
                  )}

                  {docxSubView === 'text' && (
                    <div className="max-w-3xl mx-auto bg-white p-8 rounded-xl shadow border border-slate-200 font-mono text-xs whitespace-pre-wrap">
                      {activeFile.textContent || 'Tidak ada teks.'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* C. PPTX PRESENTATION VIEWER */}
            {/* ------------------------------------------------------------ */}
            {isPptx && (
              <div className="h-full flex flex-col bg-slate-900 text-white">
                <div className="bg-slate-800 border-b border-slate-700 px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-200">{activeFile.name}</span>
                    <span className="text-[10px] bg-orange-900/60 text-orange-300 px-2 py-0.5 rounded font-semibold border border-orange-700/50">
                      Slide Deck
                    </span>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg">
                    <button
                      onClick={() => setPptxSubView('slides')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        pptxSubView === 'slides' ? 'bg-[#185ba8] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Presentasi Slide
                    </button>
                    {extractedDocml && (
                      <button
                        onClick={() => setPptxSubView('docml')}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          pptxSubView === 'docml' ? 'bg-[#185ba8] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Struktur NXMD
                      </button>
                    )}
                  </div>
                </div>

                {pptxSubView === 'slides' ? (
                  <div className={`flex-1 flex flex-col justify-between p-6 ${isSlideFullscreen ? 'fixed inset-0 z-50 bg-slate-950 p-8' : ''}`}>
                    {/* Main Slide Card */}
                    <div className="flex-1 flex items-center justify-center">
                      {pptxSlides.length > 0 && (
                        <div className="w-full max-w-4xl aspect-video bg-gradient-to-br from-slate-900 via-slate-850 to-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-8 flex flex-col justify-between relative overflow-hidden select-none">
                          {/* Slide Header */}
                          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 uppercase tracking-wider">
                                Slide {currentSlideIndex + 1} of {pptxSlides.length}
                              </span>
                              <span className="text-xs text-slate-400 font-medium truncate max-w-xs">
                                {activeFile.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-medium text-slate-500">
                                Universitas Atma Jaya Yogyakarta
                              </span>
                              <button
                                onClick={() => setIsSlideFullscreen(!isSlideFullscreen)}
                                className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer ml-1"
                                title={isSlideFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                              >
                                {isSlideFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>

                          {/* Slide Title */}
                          <div className="pt-3">
                            <h2 className="text-2xl font-extrabold text-white tracking-tight leading-snug">
                              {pptxSlides[currentSlideIndex].title}
                            </h2>
                          </div>

                          {/* Slide Content Area */}
                          <div className="my-auto flex gap-6 overflow-hidden flex-1 items-center py-3">
                            {/* Bullets List */}
                            <div className="flex-1 space-y-2 text-sm overflow-y-auto max-h-56 pr-2">
                              {pptxSlides[currentSlideIndex].bullets.map((b, i) => (
                                <div
                                  key={i}
                                  className="flex items-start gap-2.5"
                                  style={{ paddingLeft: `${(b.level || 0) * 16}px` }}
                                >
                                  <span className={`mt-0.5 shrink-0 ${b.level === 0 ? 'text-blue-400 font-bold' : 'text-slate-500 text-xs'}`}>
                                    {b.level === 0 ? '•' : '–'}
                                  </span>
                                  <span className={`${b.level === 0 ? 'text-slate-100 font-medium' : 'text-slate-300 text-xs'} ${b.bold ? 'font-bold' : ''} leading-relaxed`}>
                                    {b.text}
                                  </span>
                                </div>
                              ))}

                              {/* Tables if any */}
                              {pptxSlides[currentSlideIndex].tables?.map((tbl, tIdx) => (
                                <div key={tIdx} className="my-2 overflow-x-auto rounded-lg border border-slate-700">
                                  <table className="min-w-full text-xs text-left text-slate-300">
                                    {tbl.headers.length > 0 && (
                                      <thead className="bg-slate-800 text-slate-200 font-semibold">
                                        <tr>
                                          {tbl.headers.map((h, hIdx) => (
                                            <th key={hIdx} className="px-3 py-1.5 border-b border-slate-700">{h}</th>
                                          ))}
                                        </tr>
                                      </thead>
                                    )}
                                    <tbody>
                                      {tbl.rows.map((row, rIdx) => (
                                        <tr key={rIdx} className="border-b border-slate-800 hover:bg-slate-800/50">
                                          {row.map((cell, cIdx) => (
                                            <td key={cIdx} className="px-3 py-1.5">{cell}</td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ))}
                            </div>

                            {/* Images */}
                            {pptxSlides[currentSlideIndex].images && pptxSlides[currentSlideIndex].images.length > 0 && (
                              <div className="w-2/5 flex flex-col gap-2 items-center justify-center bg-slate-950/60 rounded-xl p-3 border border-slate-800/80">
                                {pptxSlides[currentSlideIndex].images.map((img, iIdx) => (
                                  <img
                                    key={iIdx}
                                    src={img.url}
                                    alt={img.name}
                                    className="max-h-48 max-w-full object-contain rounded-lg shadow-md cursor-pointer hover:scale-105 transition-transform"
                                    onClick={() => window.open(img.url, '_blank')}
                                    title="Klik untuk membuka gambar ukuran penuh"
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Slide Footer */}
                          <div className="border-t border-slate-800/80 pt-3 flex items-center justify-between text-xs text-slate-500">
                            <span>Presentasi Kuliah</span>
                            <span className="font-semibold text-slate-400">{currentSlideIndex + 1}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Navigation Controls & Thumbnails */}
                    <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                      <button
                        onClick={() => setCurrentSlideIndex((prev) => Math.max(0, prev - 1))}
                        disabled={currentSlideIndex === 0}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" /> Slide Sebelumnya
                      </button>

                      <div className="flex items-center gap-2 overflow-x-auto max-w-md py-1">
                        {pptxSlides.map((_, idx) => (
                          <button
                            key={idx}
                            onClick={() => setCurrentSlideIndex(idx)}
                            className={`w-7 h-5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                              currentSlideIndex === idx
                                ? 'bg-blue-600 text-white scale-110'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        ))}
                      </div>

                      <button
                        onClick={() => setCurrentSlideIndex((prev) => Math.min(pptxSlides.length - 1, prev + 1))}
                        disabled={currentSlideIndex >= pptxSlides.length - 1}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        Slide Berikutnya <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-6 bg-slate-950 font-mono text-xs">
                    <pre className="whitespace-pre-wrap">{extractedDocml}</pre>
                  </div>
                )}
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* D. LIVE SANDBOXED SPA RUNNER (HTML) */}
            {/* ------------------------------------------------------------ */}
            {isSpa && (
              <div className="h-full flex flex-col bg-slate-100 overflow-hidden">
                <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">{activeFile.name}</span>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-semibold">
                      Live SPA Sandbox
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Responsive Preview Toggles */}
                    <div className="hidden sm:flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                      <button
                        onClick={() => setSpaViewport('full')}
                        className={`px-2 py-0.5 rounded ${spaViewport === 'full' ? 'bg-white shadow-xs text-slate-800' : 'text-slate-500'}`}
                      >
                        Desktop
                      </button>
                      <button
                        onClick={() => setSpaViewport('tablet')}
                        className={`px-2 py-0.5 rounded ${spaViewport === 'tablet' ? 'bg-white shadow-xs text-slate-800' : 'text-slate-500'}`}
                      >
                        Tablet
                      </button>
                      <button
                        onClick={() => setSpaViewport('mobile')}
                        className={`px-2 py-0.5 rounded ${spaViewport === 'mobile' ? 'bg-white shadow-xs text-slate-800' : 'text-slate-500'}`}
                      >
                        Mobile
                      </button>
                    </div>

                    <button
                      onClick={() => setShowCodeView(!showCodeView)}
                      className={`flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        showCodeView ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Code className="w-3.5 h-3.5" />
                      {showCodeView ? 'Lihat UI' : 'Kode HTML'}
                    </button>

                    <button
                      onClick={() => {
                        if (iframeRef.current) {
                          iframeRef.current.srcdoc = getSanitizedSrcDoc(editableCode);
                        }
                      }}
                      title="Muat Ulang Sandbox"
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex overflow-hidden">
                  {showCodeView ? (
                    <div className="flex-1 flex flex-col bg-slate-900 text-white">
                      <div className="px-4 py-2 bg-slate-800/80 border-b border-slate-700 flex justify-between items-center text-xs">
                        <span className="font-mono text-slate-300">Editor HTML & Tailwind</span>
                        <button
                          onClick={handleSaveCode}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {isSavedCode ? 'Tersimpan!' : 'Simpan'}
                        </button>
                      </div>
                      <textarea
                        value={editableCode}
                        onChange={(e) => setEditableCode(e.target.value)}
                        className="flex-1 w-full p-4 font-mono text-xs bg-slate-900 text-slate-100 resize-none focus:outline-none leading-relaxed"
                        spellCheck={false}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 flex justify-center bg-slate-200/50 p-3 overflow-hidden">
                      <div
                        className={`h-full bg-white rounded-xl shadow-lg border border-slate-300 overflow-hidden transition-all duration-300 ${
                          spaViewport === 'mobile' ? 'w-[375px]' : spaViewport === 'tablet' ? 'w-[768px]' : 'w-full'
                        }`}
                      >
                        <iframe
                          ref={iframeRef}
                          title="SPA Runner"
                          srcDoc={getSanitizedSrcDoc(editableCode)}
                          sandbox="allow-scripts allow-modals allow-forms allow-popups"
                          className="w-full h-full border-0"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Console Drawer */}
                {consoleLogs.length > 0 && (
                  <div className="border-t border-slate-800 bg-slate-950 text-slate-300 font-mono text-[11px] max-h-36 overflow-y-auto p-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 font-bold mb-1.5">
                      <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Console Output ({consoleLogs.length})</span>
                    </div>
                    {consoleLogs.map((log, i) => (
                      <div key={i} className="py-0.5 border-b border-slate-900 font-mono">
                        {log}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* E. QUIZ RUNNER */}
            {/* ------------------------------------------------------------ */}
            {isQuiz && quizData && (
              <div className="h-full flex flex-col">
                <QuizRunner quiz={quizData} />
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* F. WEB BROWSER / URL VIEWER */}
            {/* ------------------------------------------------------------ */}
            {isUrl && (
              <div className="h-full flex flex-col bg-white">
                <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-3">
                  <div className="flex-1 flex items-center bg-white border border-slate-300 rounded-lg px-3 py-1 text-xs font-mono text-slate-700">
                    <span className="truncate">{browserUrl}</span>
                  </div>
                  <a
                    href={browserUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 px-3 py-1 bg-[#185ba8] text-white text-xs font-bold rounded-lg cursor-pointer hover:bg-[#134885] transition-colors shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Buka di Tab Baru
                  </a>
                </div>
                <iframe src={browserUrl} className="flex-1 w-full border-0" title="Browser View" />
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* G. IMAGE VIEWER */}
            {/* ------------------------------------------------------------ */}
            {isImage && (
              <div className="h-full flex flex-col bg-slate-950 text-white">
                <div className="bg-slate-900 border-b border-slate-800 px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">{activeFile.name}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setImageZoom((prev) => Math.max(25, prev - 25))}
                      className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-mono text-slate-400">{imageZoom}%</span>
                    <button
                      onClick={() => setImageZoom((prev) => Math.min(300, prev + 25))}
                      className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto flex items-center justify-center p-8">
                  {imageDataUrl && (
                    <img
                      src={imageDataUrl}
                      alt={activeFile.name}
                      style={{ width: `${imageZoom}%`, maxWidth: 'none' }}
                      className="rounded-lg shadow-2xl transition-all object-contain"
                    />
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------ */}
            {/* H. CODE, MARKDOWN, LATEX & TEXT VIEWER */}
            {/* ------------------------------------------------------------ */}
            {isCodeOrDoc && (
              <div className="h-full flex flex-col bg-slate-50">
                <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">{activeFile.name}</span>
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono font-semibold">
                      {fileExt.toUpperCase() || 'TEXT'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowCodeView(!showCodeView)}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      {showCodeView ? 'Lihat Teks Terformat' : 'Edit Kode'}
                    </button>
                    {showCodeView && (
                      <button
                        onClick={handleSaveCode}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {isSavedCode ? 'Tersimpan!' : 'Simpan'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  {showCodeView ? (
                    <textarea
                      value={editableCode}
                      onChange={(e) => setEditableCode(e.target.value)}
                      className="w-full h-full p-4 bg-slate-900 text-slate-100 font-mono text-xs rounded-xl border border-slate-700 resize-none focus:outline-none leading-relaxed"
                      spellCheck={false}
                    />
                  ) : (
                    <div className="max-w-3xl mx-auto bg-white p-8 rounded-xl shadow-sm border border-slate-200 min-h-[500px]">
                      {renderMathContent(editableCode)}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ArtifactsPanel;
