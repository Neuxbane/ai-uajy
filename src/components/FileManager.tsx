import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  FileArchive,
  Image as ImageIcon,
  FileCode,
  Download,
  Trash2,
  Upload,
  Archive,
  FolderOpen,
  FolderPlus,
  Folder,
  ChevronRight,
  Edit2,
  Check,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { fileStorage, type BreadcrumbItem } from '../services/fileStorageService';
import type { DBFile } from '../services/db';

interface FileManagerProps {
  chatId: string | null;
  onOpenFile?: (file: DBFile) => void;
}

export const FileManager: React.FC<FileManagerProps> = ({
  chatId,
  onOpenFile,
}) => {
  // Fallback so files can ALWAYS be uploaded even if activeChatId is null
  const effectiveChatId = chatId || 'default-session';

  const [files, setFiles] = useState<DBFile[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
    { id: null, name: 'Berkas Sesi' },
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [processingMsg, setProcessingMsg] = useState<string>('');

  // Folder creation state
  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');

  // Inline rename state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');

  // Drag and drop state
  const [isDragOverDropzone, setIsDragOverDropzone] = useState<boolean>(false);
  const [draggedFileId, setDraggedFileId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const dragCounterRef = useRef<number>(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Load files in the current folder
  const loadFiles = async () => {
    try {
      const folderContents = await fileStorage.getFolderContents(effectiveChatId, currentFolderId);
      setFiles(folderContents);

      const crumbs = await fileStorage.getBreadcrumbs(effectiveChatId, currentFolderId);
      setBreadcrumbs(crumbs);
    } catch (err) {
      console.warn('Error loading files:', err);
    }
  };

  // Real-time subscription to file storage changes (no manual refresh needed)
  useEffect(() => {
    loadFiles();

    const unsubscribe = fileStorage.subscribe(effectiveChatId, () => {
      loadFiles();
    });

    return unsubscribe;
  }, [effectiveChatId, currentFolderId]);

  // Focus input when creating folder
  useEffect(() => {
    if (isCreatingFolder) {
      setTimeout(() => folderInputRef.current?.focus(), 50);
    }
  }, [isCreatingFolder]);

  // Handle regular file upload into current folder
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploaded = e.target.files;
    if (!uploaded || uploaded.length === 0) return;

    setIsLoading(true);
    setProcessingMsg('Mengunggah berkas...');
    try {
      for (let i = 0; i < uploaded.length; i++) {
        const file = uploaded[i];
        const buffer = await file.arrayBuffer();
        let textContent: string | undefined = undefined;

        if (
          file.type.startsWith('text/') ||
          file.name.endsWith('.tex') ||
          file.name.endsWith('.md') ||
          file.name.endsWith('.json') ||
          file.name.endsWith('.xml')
        ) {
          try {
            textContent = new TextDecoder('utf-8').decode(buffer);
          } catch {}
        }

        await fileStorage.saveFile(effectiveChatId, {
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          data: buffer,
          textContent,
          parentId: currentFolderId,
        });
      }
      await loadFiles();
    } catch (err) {
      console.warn('Upload error:', err);
      alert('Gagal mengunggah berkas: ' + String(err));
    } finally {
      setIsLoading(false);
      setProcessingMsg('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Drag and drop event handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDragOverDropzone(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOverDropzone) {
      setIsDragOverDropzone(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragOverDropzone(false);
    }
  };

  // Drag and Drop files from OS/Desktop or internal move
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragOverDropzone(false);

    // Check if dragging internal file onto a folder
    if (draggedFileId && dragOverFolderId) {
      try {
        await fileStorage.moveFileToFolder(effectiveChatId, draggedFileId, dragOverFolderId);
        await loadFiles();
      } catch (err) {
        alert(String(err));
      }
      setDraggedFileId(null);
      setDragOverFolderId(null);
      return;
    }

    // External files dropped from OS
    const droppedFiles = e.dataTransfer.files;
    if (droppedFiles && droppedFiles.length > 0) {
      setIsLoading(true);
      setProcessingMsg('Mengunggah berkas yang dijatuhkan...');
      try {
        for (let i = 0; i < droppedFiles.length; i++) {
          const file = droppedFiles[i];
          const buffer = await file.arrayBuffer();
          let textContent: string | undefined = undefined;

          if (
            file.type.startsWith('text/') ||
            file.name.endsWith('.tex') ||
            file.name.endsWith('.md') ||
            file.name.endsWith('.xml')
          ) {
            try {
              textContent = new TextDecoder('utf-8').decode(buffer);
            } catch {}
          }

          await fileStorage.saveFile(effectiveChatId, {
            name: file.name,
            size: file.size,
            type: file.type || 'application/octet-stream',
            data: buffer,
            textContent,
            parentId: currentFolderId,
          });
        }
        await loadFiles();
      } catch (err) {
        console.warn('Drop upload error:', err);
        alert('Gagal mengunggah berkas via drag-and-drop: ' + String(err));
      } finally {
        setIsLoading(false);
        setProcessingMsg('');
      }
    }
  };

  // Create new folder
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) {
      setIsCreatingFolder(false);
      setNewFolderName('');
      return;
    }
    try {
      await fileStorage.createFolder(effectiveChatId, newFolderName.trim(), currentFolderId);
      setIsCreatingFolder(false);
      setNewFolderName('');
      await loadFiles();
    } catch (err) {
      alert('Gagal membuat folder: ' + String(err));
    }
  };

  // Submit Rename
  const handleRenameSubmit = async (fileId: string) => {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      await fileStorage.renameFile(effectiveChatId, fileId, renameValue.trim());
      setRenamingId(null);
      await loadFiles();
    } catch (err) {
      alert('Gagal mengubah nama: ' + String(err));
    }
  };

  // Delete file or folder
  const handleDeleteFile = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Hapus item ini dari sesi chat?')) return;
    await fileStorage.deleteFile(id);
    await loadFiles();
  };

  // Handle Zip Extraction into current folder
  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setProcessingMsg('Mengekstrak arsip zip...');
    try {
      await fileStorage.extractZipToSession(effectiveChatId, file, currentFolderId);
      await loadFiles();
    } catch (err) {
      alert('Gagal mengekstrak zip: ' + String(err));
    } finally {
      setIsLoading(false);
      setProcessingMsg('');
      if (zipInputRef.current) zipInputRef.current.value = '';
    }
  };

  // Download all session files as ZIP
  const handleDownloadZip = async () => {
    setIsLoading(true);
    setProcessingMsg('Mengompresi berkas sesi...');
    try {
      const zipBlob = await fileStorage.createZipArchive(effectiveChatId);
      fileStorage.downloadZip(zipBlob, `uajy_workspace_${Date.now()}.zip`);
    } catch (err) {
      alert('Gagal membuat zip: ' + String(err));
    } finally {
      setIsLoading(false);
      setProcessingMsg('');
    }
  };

  // Format size utility
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // Icon selector
  const getFileIcon = (fileName: string, isFolder?: boolean) => {
    if (isFolder) return <Folder className="w-5 h-5 text-amber-500 fill-amber-100" />;
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return <FileText className="w-5 h-5 text-red-500" />;
    if (ext === 'docx' || ext === 'doc') return <FileText className="w-5 h-5 text-blue-600" />;
    if (ext === 'pptx' || ext === 'ppt') return <FileText className="w-5 h-5 text-orange-500" />;
    if (ext === 'zip' || ext === 'rar' || ext === '7z') return <FileArchive className="w-5 h-5 text-amber-600" />;
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext || ''))
      return <ImageIcon className="w-5 h-5 text-emerald-500" />;
    if (['html', 'htm', 'js', 'ts', 'jsx', 'tsx', 'css', 'json', 'xml'].includes(ext || ''))
      return <FileCode className="w-5 h-5 text-indigo-500" />;
    return <FileText className="w-5 h-5 text-slate-500" />;
  };

  const [showHiddenFiles, setShowHiddenFiles] = useState<boolean>(false);

  // Helper to determine if a file/folder is hidden
  const isItemHidden = (f: DBFile) =>
    f.name.startsWith('.') ||
    Boolean(f.metadata?.isHidden) ||
    Boolean(f.metadata?.isExtractedBundle) ||
    Boolean(f.isFolder && f.name.endsWith('_extracted'));

  // Separate folders and files respecting hidden files toggle
  const hiddenCount = files.filter(isItemHidden).length;
  const visibleFiles = showHiddenFiles ? files : files.filter((f) => !isItemHidden(f));
  const foldersList = visibleFiles.filter((f) => f.isFolder);
  const filesList = visibleFiles.filter((f) => !f.isFolder);

  return (
    <div
      className={`h-full flex flex-col bg-slate-50 relative ${
        isDragOverDropzone ? 'ring-4 ring-blue-500 ring-inset bg-blue-50/70' : ''
      }`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag & Drop Visual Overlay */}
      {isDragOverDropzone && (
        <div className="absolute inset-0 z-30 bg-blue-500/15 backdrop-blur-[2px] border-2 border-dashed border-blue-600 flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-14 h-14 text-blue-600 animate-bounce mb-3" />
          <p className="text-base font-bold text-blue-900">Lepaskan berkas di sini untuk mengunggah</p>
          <p className="text-xs text-blue-700 mt-1">Berkas akan langsung disimpan dan diekstrak otomatis</p>
        </div>
      )}

      {/* Top Action Toolbar */}
      <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 overflow-x-auto max-w-md">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.id || 'root'}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(crumb.id)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isLast
                      ? 'bg-blue-50 text-blue-700 font-bold'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  {idx === 0 ? <FolderOpen className="w-3.5 h-3.5 text-[#185ba8]" /> : null}
                  <span>{crumb.name}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Toolbar Buttons */}
        <div className="flex items-center gap-2">
          {/* Add Folder */}
          <button
            type="button"
            onClick={() => setIsCreatingFolder(true)}
            title="Tambah Folder Baru"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-slate-600" />
            Tambah Folder
          </button>

          {/* Upload Regular Files */}
          <input
            type="file"
            ref={fileInputRef}
            multiple
            onClick={(e) => {
              (e.target as HTMLInputElement).value = '';
            }}
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Unggah Berkas ke Folder Ini"
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#185ba8] hover:bg-[#134885] active:scale-95 text-white text-xs font-semibold rounded-xl transition-all cursor-pointer shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Unggah Berkas
          </button>

          {/* Unzip Archive */}
          <input
            type="file"
            ref={zipInputRef}
            accept=".zip"
            onClick={(e) => {
              (e.target as HTMLInputElement).value = '';
            }}
            onChange={handleZipUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => zipInputRef.current?.click()}
            title="Ekstrak ZIP ke dalam sesi"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            Unzip Arsip
          </button>

          {/* Download Zip */}
          <button
            type="button"
            onClick={handleDownloadZip}
            title="Unduh semua berkas sesi dalam satu ZIP"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download ZIP
          </button>

          {/* Toggle Hidden Files */}
          <button
            type="button"
            onClick={() => setShowHiddenFiles(!showHiddenFiles)}
            title={
              showHiddenFiles
                ? 'Sembunyikan berkas & folder tersembunyi'
                : `Tampilkan berkas & folder tersembunyi (${hiddenCount} berkas tersembunyi)`
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer border ${
              showHiddenFiles
                ? 'bg-blue-50 text-[#185ba8] border-blue-300 shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
            }`}
          >
            {showHiddenFiles ? (
              <Eye className="w-3.5 h-3.5 text-blue-600" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{showHiddenFiles ? 'Hidden On' : 'Hidden Off'}</span>
            {hiddenCount > 0 && !showHiddenFiles && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-600 font-mono">
                {hiddenCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Inline New Folder Input */}
      {isCreatingFolder && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex items-center gap-2 animate-in fade-in">
          <FolderPlus className="w-4 h-4 text-amber-600 shrink-0" />
          <input
            ref={folderInputRef}
            type="text"
            placeholder="Nama folder baru..."
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateFolder();
              if (e.key === 'Escape') {
                setIsCreatingFolder(false);
                setNewFolderName('');
              }
            }}
            className="flex-1 max-w-xs px-2.5 py-1 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
          />
          <button
            type="button"
            onClick={handleCreateFolder}
            className="p-1 text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
            title="Simpan Folder"
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingFolder(false);
              setNewFolderName('');
            }}
            className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            title="Batal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Loading & Status Banner */}
      {(isLoading || processingMsg) && (
        <div className="bg-blue-50 border-b border-blue-200 px-6 py-2.5 flex items-center gap-2 text-xs font-medium text-blue-700 animate-in fade-in">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>{processingMsg || 'Memproses berkas...'}</span>
        </div>
      )}

      {/* Main Files & Folders List Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {files.length === 0 && !isCreatingFolder ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/20 rounded-2xl text-slate-400 text-center p-6 cursor-pointer transition-colors"
          >
            <FolderOpen className="w-12 h-12 stroke-1 text-slate-300 mb-2" />
            <p className="text-xs font-bold text-slate-700">Folder ini masih kosong</p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
              Seret dan lepaskan berkas ke sini, atau <strong>klik area ini</strong> untuk memilih berkas dari perangkat Anda.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {/* 1. Folders Section */}
            {foldersList.map((folder) => {
              const isRenaming = renamingId === folder.id;
              const isDropTarget = dragOverFolderId === folder.id;

              return (
                <div
                  key={folder.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverFolderId(folder.id);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragOverFolderId === folder.id) setDragOverFolderId(null);
                  }}
                  className={`bg-white border rounded-xl p-3 flex items-center justify-between gap-4 transition-all ${
                    isDropTarget
                      ? 'border-blue-500 ring-2 ring-blue-300 bg-blue-50'
                      : 'border-slate-200 hover:border-amber-300 hover:shadow-xs'
                  }`}
                >
                  <div
                    className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    onClick={() => {
                      if (!isRenaming) setCurrentFolderId(folder.id);
                    }}
                  >
                    <div className="p-2 bg-amber-50 rounded-xl shrink-0">
                      <Folder className="w-5 h-5 text-amber-500 fill-amber-200" />
                    </div>

                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameSubmit(folder.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            autoFocus
                            className="px-2 py-0.5 text-xs border border-blue-400 rounded-md focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameSubmit(folder.id)}
                            className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-bold text-slate-800 truncate hover:text-amber-700">
                              {folder.name}
                            </h4>
                            {isItemHidden(folder) && (
                              <span className="text-[9px] bg-slate-100 text-slate-500 border border-slate-200 px-1.5 py-0.2 rounded font-medium flex items-center gap-1">
                                <EyeOff className="w-2.5 h-2.5" />
                                Tersembunyi
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {folder.metadata?.isExtractedBundle
                              ? `Ekstraksi (${folder.metadata?.sourceFileName || 'Sistem'})`
                              : 'Folder'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Folder Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(folder.id);
                        setRenameValue(folder.name);
                      }}
                      title="Ubah Nama Folder"
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteFile(folder.id, e)}
                      title="Hapus Folder"
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* 2. Files Section */}
            {filesList.map((file) => {
              const isRenaming = renamingId === file.id;
              const isProcessing = file.conversionStatus === 'processing';
              const isDone = file.conversionStatus === 'done';
              const isError = file.conversionStatus === 'error';

              return (
                <div
                  key={file.id}
                  draggable={true}
                  onDragStart={() => setDraggedFileId(file.id)}
                  onDragEnd={() => setDraggedFileId(null)}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-4 hover:border-blue-300 hover:shadow-xs transition-all"
                >
                  {/* File Left Info */}
                  <div
                    className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    onClick={() => {
                      if (!isRenaming) onOpenFile?.(file);
                    }}
                  >
                    <div className="p-2.5 bg-slate-50 rounded-xl shrink-0">
                      {getFileIcon(file.name)}
                    </div>

                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameSubmit(file.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            autoFocus
                            className="px-2 py-0.5 text-xs border border-blue-400 rounded-md focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameSubmit(file.id)}
                            className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-slate-900 truncate hover:text-[#185ba8] transition-colors">
                              {file.name}
                            </h4>

                            {isItemHidden(file) && (
                              <span className="text-[9px] bg-slate-100 text-slate-500 border border-slate-200 px-1.5 py-0.2 rounded font-medium flex items-center gap-1">
                                <EyeOff className="w-2.5 h-2.5" />
                                Tersembunyi
                              </span>
                            )}

                            {/* Background Analysis Status Indicator */}
                            {isProcessing && (
                              <div
                                title="Sedang mengekstrak struktur dokumen di latar belakang..."
                                className="flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-semibold shrink-0"
                              >
                                <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                                <span className="font-mono">(Extracting... {file.conversionProgress ?? 0}%)</span>
                              </div>
                            )}

                            {isDone && (
                              <div
                                title="Analisis struktur & gambar selesai (DocML / LaTeX siap dibaca AI)"
                                className="flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md text-[10px] font-semibold shrink-0"
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Terstruktur</span>
                              </div>
                            )}

                            {isError && (
                              <div
                                title="Terjadi kendala saat ekstraksi berkas"
                                className="flex items-center gap-1 px-1.5 py-0.5 bg-red-50 text-red-600 border border-red-200 rounded-md text-[10px] font-semibold shrink-0"
                              >
                                <AlertCircle className="w-3 h-3 text-red-500" />
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                            <span>{formatFileSize(file.size)}</span>
                            <span>•</span>
                            <span>{new Date(file.createdAt).toLocaleTimeString()}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* File Action Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Rename */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(file.id);
                        setRenameValue(file.name);
                      }}
                      title="Ubah Nama"
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    {/* Download */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileStorage.downloadFile(file);
                      }}
                      title="Unduh Berkas"
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={(e) => handleDeleteFile(file.id, e)}
                      title="Hapus Berkas"
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default FileManager;
