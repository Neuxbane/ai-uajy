/**
 * Agentic Session-based File Manager & Browser Zip Utilities
 * Powered by IndexedDB and JSZip (client-side)
 * 
 * Supports:
 * - Real-time subscription & auto-refresh (no manual reload needed)
 * - Folders & hierarchy (create, rename, move, delete, breadcrumbs)
 * - Drag-and-drop file upload & folder moves
 * - Automatic background document analysis & bundle extraction (DocML/LaTeX/images)
 * - Agentic tools: createFile, viewFile, editFile, deleteFileByPath, moveFile, listFiles
 * - Zip Archive creation and extraction
 */

import JSZip from 'jszip';
import { chatDB, type DBFile } from './db';
import { documentConverter } from './converterService';

export interface ViewFileResult {
  path: string;
  totalLines: number;
  totalBytes: number;
  startLine: number;
  endLine: number;
  content: string;
  isTruncated: boolean;
  message?: string;
}

export interface BreadcrumbItem {
  id: string | null;
  name: string;
}

class FileStorageService {
  private listeners: Set<(chatId: string) => void> = new Set();

  constructor() {
    // Connect background converter completion & progress to notification
    documentConverter.setAnalysisCallback((chatId) => {
      this.notifyChange(chatId);
    });
    documentConverter.setProgressCallback((chatId) => {
      this.notifyChange(chatId);
    });
  }

  // --- REAL-TIME SUBSCRIPTION ---

  public subscribe(chatId: string, listener: () => void): () => void {
    const effId = chatId || 'default-session';
    const handler = (updatedChatId: string) => {
      if (!chatId || updatedChatId === effId || updatedChatId === chatId) {
        listener();
      }
    };
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  public notifyChange(chatId: string): void {
    const effId = chatId || 'default-session';
    this.listeners.forEach((listener) => {
      try {
        listener(effId);
      } catch (err) {
        console.warn('Listener error in fileStorage:', err);
      }
    });
  }

  // --- SESSION FILE CRUD & HIERARCHY ---

  public async listFiles(chatId: string, pathPrefix?: string): Promise<DBFile[]> {
    const effId = chatId || 'default-session';
    let list = await chatDB.getFilesForChat(effId);
    if (pathPrefix) {
      const pfx = pathPrefix.toLowerCase().trim();
      list = list.filter((f) => f.name.toLowerCase().startsWith(pfx));
    }
    return list;
  }

  /**
   * Get files and folders directly inside a specific folder (parentId: null for root)
   */
  public async getFolderContents(
    chatId: string,
    parentId: string | null = null,
    includeHidden = false
  ): Promise<DBFile[]> {
    const effId = chatId || 'default-session';
    const all = await chatDB.getFilesForChat(effId);
    return all.filter((f) => {
      const pId = f.parentId ?? null;
      const matchesParent = pId === parentId;
      if (!matchesParent) return false;
      if (!includeHidden && f.metadata?.hiddenFromUser) return false;
      return true;
    });
  }

  public async getFile(fileId: string): Promise<DBFile | null> {
    return await chatDB.getFile(fileId);
  }

  public async getFileByPath(chatId: string, path: string): Promise<DBFile | null> {
    const effId = chatId || 'default-session';
    const allFiles = await chatDB.getFilesForChat(effId);
    const clean = path.trim().replace(/^\.?\//, '').replace(/\/+$/, '');
    if (!clean) return null;

    // 1. Direct match on f.name or f.path
    const directMatch = allFiles.find(
      (f) =>
        f.name.toLowerCase() === clean.toLowerCase() ||
        f.path?.toLowerCase() === clean.toLowerCase() ||
        f.path?.toLowerCase() === `/${clean.toLowerCase()}`
    );
    if (directMatch) return directMatch;

    // 2. Hierarchical path traversal: split by '/'
    const segments = clean.split('/').filter(Boolean);
    if (segments.length > 1) {
      const childrenByParent = new Map<string | null, DBFile[]>();
      for (const f of allFiles) {
        const pId = f.parentId ?? null;
        const list = childrenByParent.get(pId) || [];
        list.push(f);
        childrenByParent.set(pId, list);
      }

      let currentParentId: string | null = null;
      let matchedFile: DBFile | null = null;
      let matchedAll = true;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i].toLowerCase();
        const children: DBFile[] = childrenByParent.get(currentParentId) || [];
        const next: DBFile | undefined = children.find((c: DBFile) => c.name.toLowerCase() === seg);
        if (next) {
          if (i === segments.length - 1) {
            matchedFile = next;
          } else {
            currentParentId = next.id;
          }
        } else {
          matchedAll = false;
          break;
        }
      }

      if (matchedAll && matchedFile) return matchedFile;
    }

    // 3. Fallback: match by filename with parent segment verification
    const targetName = (segments[segments.length - 1] || clean).toLowerCase();
    const parentSeg = segments.length > 1 ? segments[segments.length - 2].toLowerCase() : null;

    if (parentSeg) {
      const parentFolder = allFiles.find((f) => f.isFolder && f.name.toLowerCase() === parentSeg);
      if (parentFolder) {
        const childMatch = allFiles.find(
          (f) => f.parentId === parentFolder.id && f.name.toLowerCase() === targetName
        );
        if (childMatch) return childMatch;
      }
    }

    // 4. Fallback: any file with matching name
    const nameMatch = allFiles.find((f) => f.name.toLowerCase() === targetName);
    if (nameMatch) return nameMatch;

    // 5. Fallback: file ending with targetName
    return allFiles.find((f) => f.name.toLowerCase().endsWith(targetName)) || null;
  }

  public async saveFile(
    chatId: string,
    fileObj: {
      id?: string;
      name: string;
      size: number;
      type?: string;
      data: ArrayBuffer | Blob;
      textContent?: string;
      isFolder?: boolean;
      parentId?: string | null;
      path?: string;
      conversionStatus?: 'pending' | 'processing' | 'done' | 'error';
      convertedFolderId?: string;
      metadata?: Record<string, unknown>;
    },
    skipBackgroundAnalysis = false
  ): Promise<DBFile> {
    const effId = chatId || 'default-session';
    const parentId = fileObj.parentId ?? null;
    const cleanName = fileObj.name.trim().replace(/^\//, '');

    // Check if existing file in same parent folder with same name
    const all = await this.listFiles(effId);
    const existing = fileObj.id
      ? await this.getFile(fileObj.id)
      : all.find(
          (f) => f.name.toLowerCase() === cleanName.toLowerCase() && (f.parentId ?? null) === parentId
        );

    const id = existing ? existing.id : fileObj.id || `file-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const isFolder = !!fileObj.isFolder;
    let finalName = cleanName;
    if (!isFolder && fileObj.data) {
      const ext = cleanName.split('.').pop()?.toLowerCase();
      if (ext === 'pptx' || ext === 'docx') {
        let firstBytes: Uint8Array | null = null;
        if (fileObj.data instanceof ArrayBuffer) {
          firstBytes = new Uint8Array(fileObj.data.slice(0, 16));
        }
        if (firstBytes && firstBytes.length >= 4) {
          const isZip = firstBytes[0] === 0x50 && firstBytes[1] === 0x4B && firstBytes[2] === 0x03 && firstBytes[3] === 0x04;
          const isOle2 = firstBytes[0] === 0xD0 && firstBytes[1] === 0xCF && firstBytes[2] === 0x11 && firstBytes[3] === 0xE0;
          if (!isZip) {
            if (isOle2) {
              finalName = cleanName.replace(/\.[^/.]+$/, ext === 'pptx' ? '.ppt' : '.doc');
            } else if (firstBytes[0] === 0x25 && firstBytes[1] === 0x50 && firstBytes[2] === 0x44 && firstBytes[3] === 0x46) {
              finalName = cleanName.replace(/\.[^/.]+$/, '.pdf');
            } else {
              finalName = cleanName.replace(/\.[^/.]+$/, '.txt');
            }
          }
        }
      }
    }

    const dbFile: DBFile = {
      id,
      chatId: effId,
      name: finalName,
      size: fileObj.size,
      type: isFolder ? 'folder' : (fileObj.type || this.detectMimeType(finalName)),
      data: fileObj.data,
      textContent: fileObj.textContent,
      createdAt: existing ? existing.createdAt : Date.now(),
      isFolder,
      parentId,
      path: fileObj.path || '/',
      conversionStatus: fileObj.conversionStatus || existing?.conversionStatus,
      convertedFolderId: fileObj.convertedFolderId || existing?.convertedFolderId,
      metadata: {
        originalName: (fileObj.metadata?.originalName as string) || cleanName,
        originalExtension: (fileObj.metadata?.originalExtension as string) || finalName.split('.').pop()?.toLowerCase() || '',
        ...(existing?.metadata || {}),
        ...(fileObj.metadata || {}),
        updatedAt: Date.now(),
      },
    };

    await chatDB.saveFile(dbFile);
    this.notifyChange(effId);

    // Auto-trigger background analysis for PDF, DOCX, PPT, PPTX, XLSX
    if (!isFolder && !skipBackgroundAnalysis) {
      const ext = finalName.split('.').pop()?.toLowerCase();
      if (ext === 'pdf' || ext === 'docx' || ext === 'pptx' || ext === 'ppt' || ext === 'xlsx') {
        if (!dbFile.conversionStatus || dbFile.conversionStatus === 'pending') {
          setTimeout(() => {
            documentConverter.analyzeDocumentInBackground(effId, dbFile);
          }, 50);
        }
      }
    }

    return dbFile;
  }

  // --- FOLDER & REORGANIZATION MANAGEMENT ---

  public async createFolder(
    chatId: string,
    name: string,
    parentId: string | null = null
  ): Promise<DBFile> {
    const folderName = name.trim().replace(/^\//, '');
    return await this.saveFile(
      chatId,
      {
        name: folderName,
        size: 0,
        type: 'folder',
        data: new ArrayBuffer(0),
        isFolder: true,
        parentId,
      },
      true
    );
  }

  public async renameFile(chatId: string, fileId: string, newName: string): Promise<DBFile> {
    const file = await this.getFile(fileId);
    if (!file) throw new Error('Berkas tidak ditemukan.');

    const clean = newName.trim().replace(/^\//, '');
    file.name = clean;
    if (!file.isFolder) {
      file.type = this.detectMimeType(clean);
    }
    await chatDB.saveFile(file);
    this.notifyChange(chatId);
    return file;
  }

  public async moveFileToFolder(
    chatId: string,
    fileId: string,
    targetParentId: string | null
  ): Promise<DBFile> {
    const file = await this.getFile(fileId);
    if (!file) throw new Error('Berkas tidak ditemukan.');
    if (file.id === targetParentId) throw new Error('Tidak dapat memindahkan folder ke dalam dirinya sendiri.');

    file.parentId = targetParentId;
    await chatDB.saveFile(file);
    this.notifyChange(chatId);
    return file;
  }

  public async deleteFile(fileId: string): Promise<void> {
    const file = await this.getFile(fileId);
    if (!file) return;

    const chatId = file.chatId;

    // If it's a folder, recursively delete children
    if (file.isFolder) {
      const all = await this.listFiles(chatId);
      const deleteRecursive = async (parentId: string) => {
        const children = all.filter((f) => f.parentId === parentId);
        for (const child of children) {
          if (child.isFolder) {
            await deleteRecursive(child.id);
          }
          await chatDB.deleteFile(child.id);
        }
      };
      await deleteRecursive(fileId);
    }

    // Also delete associated converted folder if exists
    if (file.convertedFolderId) {
      try {
        await this.deleteFile(file.convertedFolderId);
      } catch {}
    }

    await chatDB.deleteFile(fileId);
    this.notifyChange(chatId);
  }

  public async getBreadcrumbs(
    chatId: string,
    currentFolderId: string | null
  ): Promise<BreadcrumbItem[]> {
    const crumbs: BreadcrumbItem[] = [{ id: null, name: 'Berkas Sesi' }];
    if (!currentFolderId) return crumbs;

    const all = await this.listFiles(chatId);
    const pathSegments: BreadcrumbItem[] = [];
    let curId: string | null = currentFolderId;

    let guard = 0;
    while (curId && guard < 20) {
      guard++;
      const f = all.find((item) => item.id === curId);
      if (!f) break;
      pathSegments.unshift({ id: f.id, name: f.name });
      curId = f.parentId ?? null;
    }

    return [...crumbs, ...pathSegments];
  }

  // --- AGENTIC FILE WORKFLOW TOOLS ---

  public async createFile(
    chatId: string,
    path: string,
    content: string,
    metadata?: Record<string, unknown>
  ): Promise<DBFile> {
    const cleanPath = path.trim().replace(/^\//, '');
    const encoded = new TextEncoder().encode(content);
    return await this.saveFile(chatId, {
      name: cleanPath,
      size: encoded.byteLength,
      type: this.detectMimeType(cleanPath),
      data: encoded.buffer,
      textContent: content,
      metadata,
    });
  }

  /**
   * Agentic Tool: viewFile
   * Reads file content with slice notation [startLine, endLine] and truncation awareness.
   * If reading a document with background analysis completed (PDF/DOCX/PPTX),
   * serves the structured DocML / LaTeX content and extracted assets summary!
   */
  public async viewFile(
    chatId: string,
    path: string,
    startLine = 1,
    endLine?: number
  ): Promise<ViewFileResult> {
    const file = await this.getFileByPath(chatId, path);
    if (!file) {
      throw new Error(`Berkas "${path}" tidak ditemukan pada sesi chat ini.`);
    }

    let text = file.textContent;

    // If file is binary doc with extracted bundle, resolve the structured DocML / LaTeX
    const ext = file.name.split('.').pop()?.toLowerCase();
    if ((ext === 'pdf' || ext === 'docx' || ext === 'pptx' || ext === 'ppt' || ext === 'xlsx') && file.convertedFolderId) {
      const folderFiles = await this.getFolderContents(chatId, file.convertedFolderId, true);
      const nxmdDoc = folderFiles.find((f) => f.name === 'document.nxmd' || f.name.endsWith('.nxmd'));
      const xmlDoc = folderFiles.find((f) => f.name === 'document.xml');

      const extractedInfo = `[Berkas Dokumen Terstruktur: ${file.name}]\n` +
        `Folder ekstraksi: "${file.metadata?.extractedFolderName || '.' + file.name + '_extracted'}" (tersembunyi)\n` +
        `Format: document.nxmd (Nexus Markdown - konfigurasi lengkap & konten replikasi)\n` +
        `Jumlah gambar terekstrak: ${file.metadata?.extractedImagesCount || 0}\n\n`;

      if (nxmdDoc?.textContent) {
        text = extractedInfo + `--- document.nxmd ---\n` + nxmdDoc.textContent;
      } else if (file.textContent) {
        text = extractedInfo + `--- document.nxmd ---\n` + file.textContent;
      } else if (xmlDoc?.textContent) {
        text = extractedInfo + `--- document.xml (DocML) ---\n` + xmlDoc.textContent;
      }
    }

    if (text === undefined) {
      const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      } catch {
        text = `[Berkas biner: ${file.name}, tipe: ${file.type}, ukuran: ${file.size} bytes. Tidak dapat ditampilkan sebagai teks mentah.]`;
      }
    }

    const lines = text.split('\n');
    const totalLines = lines.length;
    const totalBytes = new TextEncoder().encode(text).byteLength;

    const sLine = Math.max(1, startLine);
    const maxLinesToShow = 800;
    const requestedEnd = endLine !== undefined ? Math.min(totalLines, endLine) : totalLines;
    const eLine = Math.min(requestedEnd, sLine + maxLinesToShow - 1);

    const isTruncated = eLine < totalLines || totalBytes > 46080;
    const selectedLines = lines.slice(sLine - 1, eLine);

    const formattedContent = selectedLines
      .map((line, idx) => `${sLine + idx}: ${line}`)
      .join('\n');

    let message: string | undefined = undefined;
    if (isTruncated) {
      message = `Konten terpotong. Menampilkan baris ${sLine} sampai ${eLine} dari total ${totalLines} baris. Gunakan startLine=${eLine + 1} untuk melihat baris berikutnya.`;
    }

    return {
      path: file.name,
      totalLines,
      totalBytes,
      startLine: sLine,
      endLine: eLine,
      content: formattedContent,
      isTruncated,
      message,
    };
  }

  public async editFile(
    chatId: string,
    path: string,
    targetContent: string,
    replacementContent: string,
    allowMultiple = false
  ): Promise<{ path: string; modified: boolean; message: string }> {
    const file = await this.getFileByPath(chatId, path);
    if (!file) throw new Error(`Berkas "${path}" tidak ditemukan.`);

    let text = file.textContent;
    if (text === undefined) {
      const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
      text = new TextDecoder('utf-8').decode(buffer);
    }

    if (!text.includes(targetContent)) {
      throw new Error(`targetContent yang diberikan tidak ditemukan pada berkas "${path}".`);
    }

    let occurrences = 0;
    let pos = text.indexOf(targetContent);
    while (pos !== -1) {
      occurrences++;
      pos = text.indexOf(targetContent, pos + 1);
    }

    if (!allowMultiple && occurrences > 1) {
      throw new Error(
        `targetContent ditemukan ${occurrences} kali pada berkas "${path}". Tentukan targetContent yang unik atau set allowMultiple: true.`
      );
    }

    const newText = allowMultiple
      ? text.replaceAll(targetContent, replacementContent)
      : text.replace(targetContent, replacementContent);

    const encoded = new TextEncoder().encode(newText);
    file.data = encoded.buffer;
    file.textContent = newText;
    file.size = encoded.byteLength;
    if (file.metadata) file.metadata.updatedAt = Date.now();

    await chatDB.saveFile(file);
    this.notifyChange(chatId);

    return {
      path: file.name,
      modified: true,
      message: `Berhasil mengubah berkas "${file.name}". ${occurrences} perubahan diterapkan.`,
    };
  }

  public async deleteFileByPath(chatId: string, path: string): Promise<boolean> {
    const file = await this.getFileByPath(chatId, path);
    if (!file) return false;
    await this.deleteFile(file.id);
    return true;
  }

  public async moveFile(chatId: string, sourcePath: string, targetPath: string): Promise<DBFile> {
    const file = await this.getFileByPath(chatId, sourcePath);
    if (!file) throw new Error(`Berkas "${sourcePath}" tidak ditemukan.`);
    return await this.renameFile(chatId, file.id, targetPath);
  }

  public downloadFile(file: DBFile): void {
    if (typeof window === 'undefined') return;
    const blob = file.data instanceof Blob ? file.data : new Blob([file.data], { type: file.type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // --- ZIP UTILITIES ---

  public async createZipArchive(chatId: string, fileIds?: string[]): Promise<Blob> {
    const allFiles = await this.listFiles(chatId);
    const targetFiles = fileIds && fileIds.length > 0
      ? allFiles.filter((f) => fileIds.includes(f.id) && !f.isFolder)
      : allFiles.filter((f) => !f.isFolder);

    if (targetFiles.length === 0) {
      throw new Error('Tidak ada berkas yang dipilih untuk dibuatkan arsip zip.');
    }

    const zip = new JSZip();

    for (const f of targetFiles) {
      const content = f.data instanceof Blob ? await f.data.arrayBuffer() : f.data;
      zip.file(f.name, content);
    }

    return await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  }

  public downloadZip(zipBlob: Blob, archiveName = 'session_files.zip'): void {
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = archiveName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  public async extractZipToSession(
    chatId: string,
    zipFile: File | Blob,
    targetParentId: string | null = null
  ): Promise<DBFile[]> {
    const buffer = await zipFile.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const extractedFiles: DBFile[] = [];

    const fileEntries = Object.keys(zip.files).filter((relPath) => !zip.files[relPath].dir);

    for (const relPath of fileEntries) {
      const entry = zip.files[relPath];
      const dataBuffer = await entry.async('arraybuffer');
      const fileName = relPath.split('/').pop() || relPath;
      const mimeType = this.detectMimeType(fileName);

      let textContent: string | undefined = undefined;
      if (
        mimeType.startsWith('text/') ||
        fileName.endsWith('.json') ||
        fileName.endsWith('.html') ||
        fileName.endsWith('.tex') ||
        fileName.endsWith('.md') ||
        fileName.endsWith('.xml')
      ) {
        try {
          textContent = new TextDecoder('utf-8').decode(dataBuffer);
        } catch {}
      }

      const saved = await this.saveFile(chatId, {
        name: fileName,
        size: dataBuffer.byteLength,
        type: mimeType,
        data: dataBuffer,
        textContent,
        parentId: targetParentId,
      });

      extractedFiles.push(saved);
    }

    return extractedFiles;
  }

  public detectMimeType(fileName: string): string {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'html' || ext === 'htm' || ext === 'spa') return 'text/html';
    if (ext === 'json' || ext === 'quiz') return 'application/json';
    if (ext === 'xml') return 'application/xml';
    if (ext === 'url' || ext === 'link') return 'text/uri-list';
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'svg') return 'image/svg+xml';
    if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === 'pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (ext === 'tex') return 'text/x-tex';
    if (ext === 'md') return 'text/markdown';
    if (ext === 'js' || ext === 'ts' || ext === 'jsx' || ext === 'tsx') return 'text/javascript';
    if (ext === 'css') return 'text/css';
    if (ext === 'zip') return 'application/zip';
    return 'text/plain';
  }
}

export const fileStorage = new FileStorageService();
