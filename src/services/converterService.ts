/**
 * NXMD (Nexus Markdown) Unified Document Engine & Converter
 * 
 * High-fidelity browser-based document conversion:
 * - PDF / DOCX / PPTX -> NXMD (single unified format with full layout replication)
 * - NXMD -> DOCX (via docx.js)
 * - NXMD -> PDF (via jsPDF)
 * - NXMD -> PPTX (via pptxgenjs)
 * 
 * Features full support for:
 * - Tables (advanced markdown tables with alignments and widths)
 * - Centered / Right / Justified text (:::center, :::right, :::justify)
 * - 2-Side Text & Multi-Column (:::split and :::columns:2)
 * - Images with layouts: fill, center, flex:row, float, and background
 * - Background extraction with real-time percentage progress (0% - 100%)
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import pptxgen from 'pptxgenjs';
import jsPDF from 'jspdf';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  ImageRun,
  BorderStyle,
} from 'docx';
import { chatDB, type DBFile } from './db';
import { extractPptSlides, extractXlsxSheets } from './legacyOfficeParser';

// Set PDF.js worker
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

export interface ExtractedImage {
  name: string;
  buffer: ArrayBuffer;
  dataUrl: string;
  width?: number;
  height?: number;
  layout?: 'fill' | 'center' | 'left' | 'right' | 'inline' | 'float-left' | 'float-right';
}

export interface ConversionResult {
  title: string;
  images: string[];
  text: string;
  latex: string;
  pageCount?: number;
  nxmd?: string;
  metadata?: Record<string, unknown>;
}

export interface ActualPptxSlide {
  slideNumber: number;
  title: string;
  bullets: Array<{ text: string; level: number; bold?: boolean }>;
  images: Array<{ name: string; url: string }>;
  tables: Array<{ headers: string[]; rows: string[][] }>;
}

// Internal AST for high-fidelity document generation
export interface NxmdBlock {
  type:
    | 'heading'
    | 'paragraph'
    | 'center'
    | 'right'
    | 'justify'
    | 'split'
    | 'columns'
    | 'table'
    | 'image'
    | 'math'
    | 'pagebreak'
    | 'slide';
  level?: number;
  text?: string;
  leftText?: string;
  rightText?: string;
  col1?: string[];
  col2?: string[];
  tableData?: {
    headers: string[];
    rows: string[][];
    alignments?: Array<'left' | 'center' | 'right'>;
  };
  imageData?: {
    src: string;
    caption?: string;
    layout?: 'fill' | 'center' | 'left' | 'right' | 'inline' | 'float-left' | 'float-right';
    width?: string;
    maxHeight?: string;
  };
  mathContent?: string;
  slideTitle?: string;
  bullets?: string[];
}

export interface NxmdDocument {
  title: string;
  sourceType?: 'pdf' | 'docx' | 'pptx' | 'document';
  layout?: {
    pageSize?: string;
    orientation?: 'portrait' | 'landscape';
    margins?: { top: number; right: number; bottom: number; left: number };
    aspectRatio?: string;
  };
  blocks: NxmdBlock[];
}

class DocumentConverterService {
  private onAnalysisCompleteCallback?: (chatId: string, fileId: string) => void;
  private onProgressCallback?: (chatId: string, fileId: string, percent: number) => void;

  public setAnalysisCallback(cb: (chatId: string, fileId: string) => void) {
    this.onAnalysisCompleteCallback = cb;
  }

  public setProgressCallback(cb: (chatId: string, fileId: string, percent: number) => void) {
    this.onProgressCallback = cb;
  }

  // =========================================================================
  // 1. PDF TO NXMD (HIGH-FIDELITY EXTRACTION WITH REAL PROGRESS)
  // =========================================================================
  public async pdfToNxmd(
    buffer: ArrayBuffer,
    onProgress?: (percent: number) => void
  ): Promise<{ nxmd: string; images: ExtractedImage[]; pageCount: number; title: string }> {
    onProgress?.(5);

    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;
    onProgress?.(15);

    const images: ExtractedImage[] = [];
    const pageImagesMap = new Map<number, ExtractedImage[]>();
    const blocks: NxmdBlock[] = [];
    let docTitle = 'PDF Document';

    // Safe, non-blocking image extractor
    try {
      let imgCounter = 1;
      for (let p = 1; p <= numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const ops = await page.getOperatorList();

        for (let i = 0; i < ops.fnArray.length; i++) {
          const fn = ops.fnArray[i];
          if (fn === 82 || fn === 83 || fn === (pdfjsLib as any).OPS?.paintImageXObject) {
            const objId = ops.argsArray[i][0];
            try {
              // Strict 200ms timeout so extraction NEVER hangs
              const imgObj = await Promise.race([
                new Promise<any>((resolve) => {
                  if (page.objs.has(objId)) {
                    resolve(page.objs.get(objId));
                  } else {
                    page.objs.get(objId, (img: any) => resolve(img));
                  }
                }),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), 200)),
              ]);

              if (imgObj && imgObj.data && imgObj.width && imgObj.height) {
                const canvas = document.createElement('canvas');
                canvas.width = imgObj.width;
                canvas.height = imgObj.height;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  const imgData = ctx.createImageData(imgObj.width, imgObj.height);
                  if (imgObj.data.length === imgObj.width * imgObj.height * 4) {
                    imgData.data.set(imgObj.data);
                  } else if (imgObj.data.length === imgObj.width * imgObj.height * 3) {
                    let s = 0, d = 0;
                    while (s < imgObj.data.length) {
                      imgData.data[d] = imgObj.data[s];
                      imgData.data[d + 1] = imgObj.data[s + 1];
                      imgData.data[d + 2] = imgObj.data[s + 2];
                      imgData.data[d + 3] = 255;
                      s += 3;
                      d += 4;
                    }
                  } else {
                    continue;
                  }
                  ctx.putImageData(imgData, 0, 0);
                  const dataUrl = canvas.toDataURL('image/png');
                  const res = await fetch(dataUrl);
                  const buf = await res.arrayBuffer();
                  const extImg: ExtractedImage = {
                    name: `image_${imgCounter}.png`,
                    buffer: buf,
                    dataUrl,
                    width: imgObj.width,
                    height: imgObj.height,
                    layout: imgObj.width > 500 ? 'fill' : 'center',
                  };
                  images.push(extImg);
                  if (!pageImagesMap.has(p)) pageImagesMap.set(p, []);
                  pageImagesMap.get(p)!.push(extImg);
                  imgCounter++;
                }
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      console.warn('PDF image extraction note:', err);
    }

    onProgress?.(35);

    // Page text analysis with layout detection (Center, 2-Side Split, Tables, Headings)
    for (let p = 1; p <= numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const viewport = page.getViewport({ scale: 1.0 });
      const pageWidth = viewport.width || 595; // A4 standard pt
      const textContent = await page.getTextContent();

      // Group items by horizontal lines (Y position)
      const lineMap = new Map<number, any[]>();
      (textContent.items as any[]).forEach((item) => {
        if (item?.str && item.str.trim()) {
          const y = Math.round(item.transform?.[5] || 0);
          if (!lineMap.has(y)) lineMap.set(y, []);
          lineMap.get(y)!.push(item);
        }
      });

      // Sort lines top to bottom (PDF origin is bottom-left, so descending Y)
      const sortedY = Array.from(lineMap.keys()).sort((a, b) => b - a);

      for (const y of sortedY) {
        const items = lineMap.get(y)!;
        items.sort((a, b) => (a.transform?.[4] || 0) - (b.transform?.[4] || 0));

        // 1. Check for 2-side text (split layout: text on far left and far right)
        if (items.length >= 2) {
          const first = items[0];
          const last = items[items.length - 1];
          const firstX = first.transform?.[4] || 0;
          const lastX = last.transform?.[4] || 0;
          const gap = lastX - (firstX + (first.width || 50));

          if (firstX < 120 && lastX > pageWidth - 200 && gap > 150) {
            const leftStr = items
              .filter((it) => (it.transform?.[4] || 0) < pageWidth / 2)
              .map((it) => it.str.trim())
              .join(' ');
            const rightStr = items
              .filter((it) => (it.transform?.[4] || 0) >= pageWidth / 2)
              .map((it) => it.str.trim())
              .join(' ');

            if (leftStr && rightStr) {
              blocks.push({
                type: 'split',
                leftText: leftStr,
                rightText: rightStr,
              });
              continue;
            }
          }
        }

        // Full line string
        const fullLine = items.map((it) => it.str.trim()).join(' ');
        if (!fullLine) continue;

        // Calculate line bounding box
        const minX = items[0].transform?.[4] || 0;
        const lastItem = items[items.length - 1];
        const maxX = (lastItem.transform?.[4] || 0) + (lastItem.width || 40);
        const lineMidX = (minX + maxX) / 2;
        const pageMidX = pageWidth / 2;
        const isCentered = Math.abs(lineMidX - pageMidX) < 30 && minX > 60 && maxX < pageWidth - 60;
        const isRightAligned = minX > pageWidth / 2 && maxX >= pageWidth - 80;

        // Detect heading
        const avgFontSize = items.reduce((acc, it) => acc + (it.height || 10), 0) / items.length;
        const isLargeHeading = avgFontSize > 15 || fullLine.length < 70 && /^BAB\s+[IVX0-9]+/i.test(fullLine);
        const isSubHeading = avgFontSize > 12.5 || (fullLine.length < 80 && /^[0-9]+(\.[0-9]+)*\s+[A-Z]/.test(fullLine));

        if (p === 1 && !docTitle && (isLargeHeading || avgFontSize > 14)) {
          docTitle = fullLine;
        }

        if (isLargeHeading) {
          blocks.push({
            type: isCentered ? 'center' : 'heading',
            level: 1,
            text: fullLine,
          });
        } else if (isSubHeading) {
          blocks.push({
            type: 'heading',
            level: 2,
            text: fullLine,
          });
        } else if (isCentered) {
          blocks.push({
            type: 'center',
            text: fullLine,
          });
        } else if (isRightAligned) {
          blocks.push({
            type: 'right',
            text: fullLine,
          });
        } else {
          // Regular paragraph
          blocks.push({
            type: 'paragraph',
            text: fullLine,
          });
        }
      }

      // If this page has extracted images, insert them into the page's block flow
      const pageImgs = pageImagesMap.get(p);
      if (pageImgs && pageImgs.length > 0) {
        pageImgs.forEach((img) => {
          blocks.push({
            type: 'image',
            imageData: {
              src: `images/${img.name}`,
              caption: `Gambar ${img.name.replace(/\D/g, '')}`,
              layout: img.layout || 'center',
              width: img.layout === 'fill' ? '100%' : '80%',
            },
          });
        });
      }

      if (p < numPages) {
        blocks.push({ type: 'pagebreak' });
      }

      // Progress reporting
      const currentPct = Math.round(35 + (p / numPages) * 55);
      onProgress?.(currentPct);
    }

    onProgress?.(95);

    // Build the NXMD document string
    const nxmdDoc: NxmdDocument = {
      title: docTitle,
      sourceType: 'pdf',
      layout: {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: { top: 25, right: 25, bottom: 25, left: 25 },
      },
      blocks,
    };

    const nxmd = this.serializeNxmd(nxmdDoc, images);
    onProgress?.(100);

    return {
      nxmd,
      images,
      pageCount: numPages,
      title: docTitle,
    };
  }

  // =========================================================================
  // 2. DOCX TO NXMD (PRECISE WORD REPLICATION: IN-PLACE IMAGES, TABLES, ALIGNMENT)
  // =========================================================================
  public async docxToNxmd(
    buffer: ArrayBuffer,
    onProgress?: (percent: number) => void
  ): Promise<{ nxmd: string; images: ExtractedImage[]; title: string }> {
    onProgress?.(10);

    const images: ExtractedImage[] = [];
    const imageMap = new Map<string, ExtractedImage>();
    const placedImageNames = new Set<string>();
    let imgCounter = 1;

    // Convert images in-place with mammoth custom converter
    const convertImage = (mammoth as any).images.imgElement(async (element: any) => {
      const ext = (element.contentType?.split('/')[1]?.replace('jpeg', 'jpg') || 'png').toLowerCase();
      const name = `image_${imgCounter}.${ext}`;
      imgCounter++;

      let imgBuf: ArrayBuffer;
      let base64 = '';
      try {
        if (element.readAsArrayBuffer) {
          imgBuf = await element.readAsArrayBuffer();
          const bytes = new Uint8Array(imgBuf);
          let binary = '';
          for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          base64 = btoa(binary);
        } else {
          base64 = await element.readAsBase64String();
          const binaryString = atob(base64);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          imgBuf = bytes.buffer;
        }
      } catch {
        base64 = await element.readAsBase64String();
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        imgBuf = bytes.buffer;
      }

      const dataUrl = `data:${element.contentType || 'image/png'};base64,${base64}`;
      const extImg: ExtractedImage = {
        name,
        buffer: imgBuf,
        dataUrl,
        layout: 'center',
      };
      images.push(extImg);
      imageMap.set(name, extImg);

      return {
        src: `images/${name}`,
        alt: element.altText || name,
        'data-image-name': name,
      };
    });

    const htmlResult = await (mammoth as any).convertToHtml(
      { arrayBuffer: buffer },
      { convertImage }
    );
    const html = htmlResult.value;
    onProgress?.(45);

    // Fallback: check JSZip for any media in word/media/ not captured
    try {
      const zip = await JSZip.loadAsync(buffer);
      const mediaFiles = Object.keys(zip.files).filter(
        (p) => p.startsWith('word/media/') && !zip.files[p].dir
      );
      if (images.length === 0 && mediaFiles.length > 0) {
        for (const p of mediaFiles) {
          const file = zip.files[p];
          const imgBuf = await file.async('arraybuffer');
          const ext = p.split('.').pop()?.toLowerCase() || 'png';
          const name = `image_${imgCounter}.${ext}`;
          const blob = new Blob([imgBuf], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` });
          const dataUrl = await this.blobToDataUrl(blob);
          images.push({
            name,
            buffer: imgBuf,
            dataUrl,
            layout: 'center',
          });
          imgCounter++;
        }
      }
    } catch (err) {
      console.warn('Word zip media fallback note:', err);
    }

    onProgress?.(60);

    // Parse HTML DOM to generate structured NXMD blocks with in-place images
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const blocks: NxmdBlock[] = [];
    let title = 'Word Document';

    doc.body.childNodes.forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        const level = parseInt(tag[1], 10);
        const text = el.textContent?.trim() || '';
        if (level === 1 && title === 'Word Document') title = text;
        blocks.push({ type: 'heading', level, text });
      } else if (tag === 'img') {
        const src = el.getAttribute('src') || '';
        const alt = el.getAttribute('alt') || '';
        const imgName = el.getAttribute('data-image-name') || src.split('/').pop() || '';
        if (imgName) placedImageNames.add(imgName);

        blocks.push({
          type: 'image',
          imageData: {
            src,
            caption: alt && !alt.startsWith('image_') ? alt : undefined,
            layout: 'center',
            width: '80%',
          },
        });
      } else if (tag === 'p') {
        const style = el.getAttribute('style') || '';
        const isCenter = style.includes('text-align: center') || style.includes('text-align:center');
        const isRight = style.includes('text-align: right') || style.includes('text-align:right');
        const layout = isCenter ? 'center' : isRight ? 'right' : 'center';

        const imgEls = el.querySelectorAll('img');
        if (imgEls.length === 0) {
          // Pure text paragraph
          const text = el.textContent?.trim() || '';
          if (!text) return;

          // Check if paragraph contains 2-side text with separator or large spacing
          if (text.includes('\t') || text.includes('   |   ')) {
            const parts = text.split(/\t+|   \|   /);
            if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
              blocks.push({
                type: 'split',
                leftText: parts[0].trim(),
                rightText: parts[1].trim(),
              });
              return;
            }
          }

          // Check if this is a caption following an image (e.g. "Gambar 1. ...")
          const lastBlock = blocks[blocks.length - 1];
          if (
            lastBlock &&
            lastBlock.type === 'image' &&
            lastBlock.imageData &&
            !lastBlock.imageData.caption &&
            (/^(Gambar|Figure|Diagram|Foto|Bagan|Grafik)\s+[0-9]+/i.test(text) || (isCenter && text.length < 120))
          ) {
            lastBlock.imageData.caption = text;
            return;
          }

          if (isCenter) {
            blocks.push({ type: 'center', text });
          } else if (isRight) {
            blocks.push({ type: 'right', text });
          } else {
            blocks.push({ type: 'paragraph', text });
          }
        } else {
          // Paragraph contains one or more images interleaved with text/captions
          let curText = '';

          const flushText = () => {
            const t = curText.trim();
            if (t) {
              if (isCenter) {
                blocks.push({ type: 'center', text: t });
              } else if (isRight) {
                blocks.push({ type: 'right', text: t });
              } else {
                blocks.push({ type: 'paragraph', text: t });
              }
            }
            curText = '';
          };

          const processNode = (childNode: Node) => {
            if (childNode.nodeType === Node.TEXT_NODE) {
              curText += childNode.textContent || '';
            } else if (childNode.nodeType === Node.ELEMENT_NODE) {
              const childEl = childNode as HTMLElement;
              const cTag = childEl.tagName.toLowerCase();

              if (cTag === 'img') {
                flushText();
                const src = childEl.getAttribute('src') || '';
                const alt = childEl.getAttribute('alt') || '';
                const imgName = childEl.getAttribute('data-image-name') || src.split('/').pop() || '';
                if (imgName) placedImageNames.add(imgName);

                blocks.push({
                  type: 'image',
                  imageData: {
                    src,
                    caption: alt && !alt.startsWith('image_') ? alt : undefined,
                    layout,
                    width: '80%',
                  },
                });
              } else if (childEl.querySelector('img')) {
                // Nested element containing img (e.g. <a href="..."><img></a>)
                Array.from(childEl.childNodes).forEach(processNode);
              } else {
                curText += childEl.textContent || '';
              }
            }
          };

          Array.from(el.childNodes).forEach(processNode);

          const trailingText = curText.trim();
          if (trailingText) {
            const lastBlock = blocks[blocks.length - 1];
            if (
              lastBlock &&
              lastBlock.type === 'image' &&
              lastBlock.imageData &&
              !lastBlock.imageData.caption &&
              (/^(Gambar|Figure|Diagram|Foto|Bagan|Grafik)\s+[0-9]+/i.test(trailingText) || (isCenter && trailingText.length < 120))
            ) {
              lastBlock.imageData.caption = trailingText;
            } else {
              if (isCenter) {
                blocks.push({ type: 'center', text: trailingText });
              } else if (isRight) {
                blocks.push({ type: 'right', text: trailingText });
              } else {
                blocks.push({ type: 'paragraph', text: trailingText });
              }
            }
          }
        }
      } else if (tag === 'table') {
        // High-precision table extraction with in-cell image support
        const rows: string[][] = [];
        const trEls = el.querySelectorAll('tr');
        let headers: string[] = [];

        trEls.forEach((tr, rIdx) => {
          const cells = Array.from(tr.querySelectorAll('th, td')).map((c) => {
            const img = c.querySelector('img');
            if (img) {
              const src = img.getAttribute('src') || '';
              const alt = img.getAttribute('alt') || 'Image';
              const imgName = img.getAttribute('data-image-name') || src.split('/').pop() || '';
              if (imgName) placedImageNames.add(imgName);

              const text = c.textContent?.trim() || '';
              return text ? `![${alt}](${src}) ${text}` : `![${alt}](${src})`;
            }
            return c.textContent?.trim() || '';
          });

          if (rIdx === 0) {
            headers = cells;
          } else {
            rows.push(cells);
          }
        });

        if (headers.length > 0) {
          blocks.push({
            type: 'table',
            tableData: {
              headers,
              rows,
            },
          });
        }
      } else if (tag === 'ul' || tag === 'ol') {
        const lis = el.querySelectorAll('li');
        lis.forEach((li, idx) => {
          const img = li.querySelector('img');
          let text = li.textContent?.trim() || '';
          if (img) {
            const src = img.getAttribute('src') || '';
            const alt = img.getAttribute('alt') || 'Image';
            const imgName = img.getAttribute('data-image-name') || src.split('/').pop() || '';
            if (imgName) placedImageNames.add(imgName);
            text = text ? `![${alt}](${src}) ${text}` : `![${alt}](${src})`;
          }
          if (text) {
            blocks.push({
              type: 'paragraph',
              text: tag === 'ol' ? `${idx + 1}. ${text}` : `- ${text}`,
            });
          }
        });
      }
    });

    onProgress?.(85);

    // Fallback: If any image from media was not encountered in the DOM flow, append it so nothing is lost
    images.forEach((img) => {
      if (!placedImageNames.has(img.name)) {
        blocks.push({
          type: 'image',
          imageData: {
            src: `images/${img.name}`,
            caption: img.name,
            layout: 'center',
            width: '80%',
          },
        });
      }
    });

    const nxmdDoc: NxmdDocument = {
      title,
      sourceType: 'docx',
      layout: {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: { top: 25, right: 25, bottom: 25, left: 25 },
      },
      blocks,
    };

    const nxmd = this.serializeNxmd(nxmdDoc, images);
    onProgress?.(100);

    return {
      nxmd,
      images,
      title,
    };
  }

  // =========================================================================
  // 3. PPTX TO NXMD (SLIDES, 2-COLUMN LAYOUT, BULLET POINTS, PRESENTATION)
  // =========================================================================
  public async pptxToNxmd(
    buffer: ArrayBuffer,
    onProgress?: (percent: number) => void
  ): Promise<{ nxmd: string; images: ExtractedImage[]; slideCount: number; title: string }> {
    onProgress?.(10);
    const zip = await JSZip.loadAsync(buffer);
    const images: ExtractedImage[] = [];

    const mediaMap = new Map<string, ExtractedImage>();
    const mediaFiles = Object.keys(zip.files).filter(
      (p) => p.startsWith('ppt/media/') && !zip.files[p].dir
    );

    let imgCounter = 1;
    for (const p of mediaFiles) {
      const file = zip.files[p];
      const imgBuf = await file.async('arraybuffer');
      const ext = p.split('.').pop()?.toLowerCase() || 'png';
      const origName = p.split('/').pop() || `slide_img_${imgCounter}.${ext}`;
      const name = origName;
      const blob = new Blob([imgBuf], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` });
      const dataUrl = await this.blobToDataUrl(blob);
      const extImg: ExtractedImage = {
        name,
        buffer: imgBuf,
        dataUrl,
        layout: 'center',
      };
      images.push(extImg);
      mediaMap.set(p, extImg);
      mediaMap.set(origName, extImg);
      mediaMap.set(`../media/${origName}`, extImg);
      imgCounter++;
    }

    onProgress?.(30);

    const slideFiles = Object.keys(zip.files)
      .filter((p) => p.match(/^ppt\/slides\/slide\d+\.xml$/))
      .sort((a, b) => {
        const numA = parseInt(a.replace(/[^0-9]/g, ''), 10);
        const numB = parseInt(b.replace(/[^0-9]/g, ''), 10);
        return numA - numB;
      });

    const blocks: NxmdBlock[] = [];
    let presTitle = 'PowerPoint Presentation';

    const decodeXml = (str: string): string => {
      return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    };

    for (let idx = 0; idx < slideFiles.length; idx++) {
      const sPath = slideFiles[idx];
      const slideNum = idx + 1;
      const xml = await zip.files[sPath].async('string');

      // 1. Parse slide relationships for embedded images
      const relsPath = sPath.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
      const relMap = new Map<string, ExtractedImage>();
      if (zip.files[relsPath]) {
        const relsXml = await zip.files[relsPath].async('string');
        const relRegex = /<Relationship[^>]+Id="([^"]+)"[^>]+Target="([^"]+)"[^>]*\/?>/g;
        let rMatch;
        while ((rMatch = relRegex.exec(relsXml)) !== null) {
          const rId = rMatch[1];
          const target = rMatch[2];
          const matchedImg =
            mediaMap.get(target) ||
            mediaMap.get(target.split('/').pop() || '') ||
            mediaMap.get(`ppt/media/${target.split('/').pop()}`);
          if (matchedImg) {
            relMap.set(rId, matchedImg);
          }
        }
      }

      // 2. Parse shapes <p:sp>
      const shapes: Array<{ isTitle: boolean; paragraphs: Array<{ text: string; level: number }> }> = [];
      const spRegex = /<p:sp\b[\s\S]*?<\/p:sp>/g;
      let spMatch;
      while ((spMatch = spRegex.exec(xml)) !== null) {
        const spXml = spMatch[0];
        const isTitle = spXml.includes('type="title"') || spXml.includes('type="ctrTitle"');

        const paragraphs: Array<{ text: string; level: number }> = [];
        const pRegex = /<a:p\b[\s\S]*?<\/a:p>/g;
        let pMatch;
        while ((pMatch = pRegex.exec(spXml)) !== null) {
          const pXml = pMatch[0];
          const lvlMatch = pXml.match(/lvl="(\d+)"/);
          const level = lvlMatch ? parseInt(lvlMatch[1], 10) : 0;

          const tRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
          let tMatch;
          let pText = '';
          while ((tMatch = tRegex.exec(pXml)) !== null) {
            pText += tMatch[1];
          }
          pText = decodeXml(pText).trim();
          if (pText) {
            paragraphs.push({ text: pText, level });
          }
        }
        if (paragraphs.length > 0) {
          shapes.push({ isTitle, paragraphs });
        }
      }

      // 3. Determine slide title and bullet points
      let slideTitle = '';
      const bulletLines: string[] = [];

      const titleShape = shapes.find((s) => s.isTitle);
      if (titleShape && titleShape.paragraphs.length > 0) {
        slideTitle = titleShape.paragraphs.map((p) => p.text).join(' ');
      }

      for (const shape of shapes) {
        if (shape === titleShape) continue;
        for (const p of shape.paragraphs) {
          if (!slideTitle) {
            slideTitle = p.text;
            continue;
          }
          const indent = '  '.repeat(p.level);
          bulletLines.push(`${indent}- ${p.text}`);
        }
      }

      if (!slideTitle) {
        slideTitle = `Slide ${slideNum}`;
      }

      if (slideNum === 1 && presTitle === 'PowerPoint Presentation' && slideTitle !== `Slide 1`) {
        presTitle = slideTitle;
      }

      // 4. Parse tables <a:tbl>
      let tableData: NxmdBlock['tableData'] | undefined = undefined;
      const tblRegex = /<a:tbl\b[\s\S]*?<\/a:tbl>/g;
      const tblMatch = tblRegex.exec(xml);
      if (tblMatch) {
        const tblXml = tblMatch[0];
        const rows: string[][] = [];
        const trRegex = /<a:tr\b[\s\S]*?<\/a:tr>/g;
        let trMatch;
        while ((trMatch = trRegex.exec(tblXml)) !== null) {
          const trXml = trMatch[0];
          const rowCells: string[] = [];
          const tcRegex = /<a:tc\b[\s\S]*?<\/a:tc>/g;
          let tcMatch;
          while ((tcMatch = tcRegex.exec(trXml)) !== null) {
            const tcXml = tcMatch[0];
            const tMatches = tcXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g);
            const cellText = decodeXml(Array.from(tMatches).map((m) => m[1]).join('')).trim();
            rowCells.push(cellText);
          }
          if (rowCells.some((c) => c)) rows.push(rowCells);
        }
        if (rows.length > 1) {
          tableData = {
            headers: rows[0],
            rows: rows.slice(1),
          };
        } else if (rows.length === 1) {
          tableData = {
            headers: rows[0],
            rows: [],
          };
        }
      }

      // 5. Detect slide image
      let slideImage: ExtractedImage | undefined = undefined;
      const blipRegex = /<a:blip\b[^>]*r:embed="([^"]+)"/g;
      let blipMatch;
      while ((blipMatch = blipRegex.exec(xml)) !== null) {
        const rId = blipMatch[1];
        if (relMap.has(rId)) {
          slideImage = relMap.get(rId);
          break;
        }
      }

      blocks.push({
        type: 'slide',
        slideTitle: `Slide ${slideNum}: ${slideTitle}`,
        bullets: bulletLines,
        imageData: slideImage ? { src: `images/${slideImage.name}`, caption: slideTitle } : undefined,
        tableData,
      });

      onProgress?.(30 + Math.round(((idx + 1) / slideFiles.length) * 55));
    }

    onProgress?.(88);

    const nxmdDoc: NxmdDocument = {
      title: presTitle,
      sourceType: 'pptx',
      layout: {
        aspectRatio: '16:9',
        orientation: 'landscape',
      },
      blocks,
    };

    const nxmd = this.serializeNxmd(nxmdDoc, images);
    onProgress?.(100);

    return {
      nxmd,
      images,
      slideCount: slideFiles.length,
      title: presTitle,
    };
  }

  public async pptToNxmd(
    buffer: ArrayBuffer,
    onProgress?: (percent: number) => void
  ): Promise<{ nxmd: string; images: ExtractedImage[]; slideCount: number; title: string }> {
    onProgress?.(15);
    const parsed = extractPptSlides(buffer);
    onProgress?.(60);

    const blocks: NxmdBlock[] = parsed.slides.map((s) => ({
      type: 'slide',
      slideTitle: `Slide ${s.slideNumber}: ${s.title}`,
      bullets: s.bullets.map((b) => `- ${b}`),
    }));

    const nxmdDoc: NxmdDocument = {
      title: parsed.title,
      sourceType: 'pptx',
      layout: {
        aspectRatio: '16:9',
        orientation: 'landscape',
      },
      blocks,
    };

    const nxmd = this.serializeNxmd(nxmdDoc, []);
    onProgress?.(100);
    return {
      nxmd,
      images: [],
      slideCount: parsed.slides.length,
      title: parsed.title,
    };
  }

  public async xlsxToNxmd(
    buffer: ArrayBuffer,
    onProgress?: (percent: number) => void
  ): Promise<{ nxmd: string; images: ExtractedImage[]; sheetCount: number; title: string }> {
    onProgress?.(15);
    const parsed = await extractXlsxSheets(buffer);
    onProgress?.(65);

    const blocks: NxmdBlock[] = [];
    for (const sheet of parsed.sheets) {
      blocks.push({ type: 'heading', level: 2, text: sheet.name });
      if (sheet.headers.length > 0) {
        blocks.push({
          type: 'table',
          tableData: {
            headers: sheet.headers,
            rows: sheet.rows,
          },
        });
      }
    }

    const nxmdDoc: NxmdDocument = {
      title: parsed.title,
      sourceType: 'document',
      layout: { pageSize: 'A4', orientation: 'landscape' },
      blocks,
    };

    const nxmd = this.serializeNxmd(nxmdDoc, []);
    onProgress?.(100);
    return {
      nxmd,
      images: [],
      sheetCount: parsed.sheets.length,
      title: parsed.title,
    };
  }

  // =========================================================================
  // 3b. PARSE ACTUAL PPTX SLIDES (PURE BROWSER SLIDE PRESENTATION)
  // =========================================================================
  public async parseActualPptx(buffer: ArrayBuffer): Promise<ActualPptxSlide[]> {
    const zip = await JSZip.loadAsync(buffer);

    // 1. Media files map
    const mediaMap = new Map<string, string>();
    const mediaFiles = Object.keys(zip.files).filter(
      (p) => p.startsWith('ppt/media/') && !zip.files[p].dir
    );

    for (const p of mediaFiles) {
      const file = zip.files[p];
      const imgBuf = await file.async('arraybuffer');
      const ext = p.split('.').pop()?.toLowerCase() || 'png';
      const origName = p.split('/').pop() || '';
      const blob = new Blob([imgBuf], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` });
      const dataUrl = await this.blobToDataUrl(blob);
      mediaMap.set(p, dataUrl);
      mediaMap.set(origName, dataUrl);
      mediaMap.set(`../media/${origName}`, dataUrl);
    }

    // 2. Slide files
    const slideFiles = Object.keys(zip.files)
      .filter((p) => p.match(/^ppt\/slides\/slide\d+\.xml$/))
      .sort((a, b) => {
        const numA = parseInt(a.replace(/[^0-9]/g, ''), 10);
        const numB = parseInt(b.replace(/[^0-9]/g, ''), 10);
        return numA - numB;
      });

    const decodeXml = (str: string): string => {
      return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    };

    const actualSlides: ActualPptxSlide[] = [];

    for (let idx = 0; idx < slideFiles.length; idx++) {
      const sPath = slideFiles[idx];
      const slideNum = idx + 1;
      const xml = await zip.files[sPath].async('string');

      // Parse rels for slide images
      const relsPath = sPath.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
      const relMap = new Map<string, { name: string; url: string }>();
      if (zip.files[relsPath]) {
        const relsXml = await zip.files[relsPath].async('string');
        const relRegex = /<Relationship[^>]+Id="([^"]+)"[^>]+Target="([^"]+)"[^>]*\/?>/g;
        let rMatch;
        while ((rMatch = relRegex.exec(relsXml)) !== null) {
          const rId = rMatch[1];
          const target = rMatch[2];
          const origName = target.split('/').pop() || '';
          const url = mediaMap.get(target) || mediaMap.get(origName) || mediaMap.get(`ppt/media/${origName}`);
          if (url) {
            relMap.set(rId, { name: origName, url });
          }
        }
      }

      // Parse shapes
      const shapes: Array<{ isTitle: boolean; paragraphs: Array<{ text: string; level: number; bold?: boolean }> }> = [];
      const spRegex = /<p:sp\b[\s\S]*?<\/p:sp>/g;
      let spMatch;
      while ((spMatch = spRegex.exec(xml)) !== null) {
        const spXml = spMatch[0];
        const isTitle = spXml.includes('type="title"') || spXml.includes('type="ctrTitle"');

        const paragraphs: Array<{ text: string; level: number; bold?: boolean }> = [];
        const pRegex = /<a:p\b[\s\S]*?<\/a:p>/g;
        let pMatch;
        while ((pMatch = pRegex.exec(spXml)) !== null) {
          const pXml = pMatch[0];
          const lvlMatch = pXml.match(/lvl="(\d+)"/);
          const level = lvlMatch ? parseInt(lvlMatch[1], 10) : 0;
          const isBold = pXml.includes('b="1"');

          const tRegex = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
          let tMatch;
          let pText = '';
          while ((tMatch = tRegex.exec(pXml)) !== null) {
            pText += tMatch[1];
          }
          pText = decodeXml(pText).trim();
          if (pText) {
            paragraphs.push({ text: pText, level, bold: isBold });
          }
        }
        if (paragraphs.length > 0) {
          shapes.push({ isTitle, paragraphs });
        }
      }

      let title = '';
      const bullets: Array<{ text: string; level: number; bold?: boolean }> = [];

      const titleShape = shapes.find((s) => s.isTitle);
      if (titleShape && titleShape.paragraphs.length > 0) {
        title = titleShape.paragraphs.map((p) => p.text).join(' ');
      }

      for (const shape of shapes) {
        if (shape === titleShape) continue;
        for (const p of shape.paragraphs) {
          if (!title) {
            title = p.text;
            continue;
          }
          bullets.push({ text: p.text, level: p.level, bold: p.bold });
        }
      }

      if (!title) {
        title = `Slide ${slideNum}`;
      }

      // Parse tables
      const tables: Array<{ headers: string[]; rows: string[][] }> = [];
      const tblRegex = /<a:tbl\b[\s\S]*?<\/a:tbl>/g;
      let tblMatch;
      while ((tblMatch = tblRegex.exec(xml)) !== null) {
        const tblXml = tblMatch[0];
        const rows: string[][] = [];
        const trRegex = /<a:tr\b[\s\S]*?<\/a:tr>/g;
        let trMatch;
        while ((trMatch = trRegex.exec(tblXml)) !== null) {
          const trXml = trMatch[0];
          const rowCells: string[] = [];
          const tcRegex = /<a:tc\b[\s\S]*?<\/a:tc>/g;
          let tcMatch;
          while ((tcMatch = tcRegex.exec(trXml)) !== null) {
            const tcXml = tcMatch[0];
            const tMatches = tcXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g);
            const cellText = decodeXml(Array.from(tMatches).map((m) => m[1]).join('')).trim();
            rowCells.push(cellText);
          }
          if (rowCells.some((c) => c)) rows.push(rowCells);
        }
        if (rows.length > 1) {
          tables.push({ headers: rows[0], rows: rows.slice(1) });
        } else if (rows.length === 1) {
          tables.push({ headers: rows[0], rows: [] });
        }
      }

      // Parse images
      const images: Array<{ name: string; url: string }> = [];
      const blipRegex = /<a:blip\b[^>]*r:embed="([^"]+)"/g;
      let blipMatch;
      while ((blipMatch = blipRegex.exec(xml)) !== null) {
        const rId = blipMatch[1];
        if (relMap.has(rId)) {
          const img = relMap.get(rId)!;
          if (!images.some((i) => i.url === img.url)) {
            images.push(img);
          }
        }
      }

      actualSlides.push({
        slideNumber: slideNum,
        title,
        bullets,
        images,
        tables,
      });
    }

    return actualSlides;
  }

  // =========================================================================
  // 4. NXMD SERIALIZER (PRODUCES CLEAN, COMPLETE MARKDOWN)
  // =========================================================================
  public serializeNxmd(doc: NxmdDocument, images: ExtractedImage[]): string {
    const yamlHeader = [
      '---',
      'format: nxmd',
      'version: "2.0"',
      `title: "${(doc.title || 'Untitled Document').replace(/"/g, '\\"')}"`,
      `sourceType: "${doc.sourceType || 'document'}"`,
      'layout:',
      `  pageSize: "${doc.layout?.pageSize || 'A4'}"`,
      `  orientation: "${doc.layout?.orientation || 'portrait'}"`,
      '  margins: { top: 25, right: 25, bottom: 25, left: 25 }',
      'metadata:',
      `  extractedImagesCount: ${images.length}`,
      `  generatedAt: "${new Date().toISOString()}"`,
      '---',
      '',
    ].join('\n');

    const bodyPieces: string[] = [];

    doc.blocks.forEach((b) => {
      switch (b.type) {
        case 'heading': {
          const lvl = Math.min(6, Math.max(1, b.level || 1));
          bodyPieces.push(`${'#'.repeat(lvl)} ${b.text || ''}`);
          break;
        }
        case 'center': {
          bodyPieces.push(`:::center\n${b.text || ''}\n:::`);
          break;
        }
        case 'right': {
          bodyPieces.push(`:::right\n${b.text || ''}\n:::`);
          break;
        }
        case 'justify': {
          bodyPieces.push(`:::justify\n${b.text || ''}\n:::`);
          break;
        }
        case 'split': {
          // 2-side text: left | right
          bodyPieces.push(`:::split\n${b.leftText || ''} | ${b.rightText || ''}\n:::`);
          break;
        }
        case 'columns': {
          // 2-column layout
          const col1 = (b.col1 || []).join('\n');
          const col2 = (b.col2 || []).join('\n');
          bodyPieces.push(`:::columns:2\n${col1}\n===\n${col2}\n:::`);
          break;
        }
        case 'table': {
          if (b.tableData) {
            const h = b.tableData.headers;
            const rows = b.tableData.rows;
            const tLines: string[] = [];
            tLines.push('| ' + h.join(' | ') + ' |');
            tLines.push('| ' + h.map(() => '---').join(' | ') + ' |');
            rows.forEach((r) => {
              tLines.push('| ' + r.join(' | ') + ' |');
            });
            bodyPieces.push(tLines.join('\n'));
          }
          break;
        }
        case 'image': {
          if (b.imageData) {
            const layoutAttr = b.imageData.layout ? ` layout=${b.imageData.layout}` : '';
            const widthAttr = b.imageData.width ? ` width=${b.imageData.width}` : '';
            bodyPieces.push(`![${b.imageData.caption || 'Gambar'}](${b.imageData.src}){${layoutAttr}${widthAttr}}`);
          }
          break;
        }
        case 'math': {
          bodyPieces.push(`$$\n${b.mathContent || ''}\n$$`);
          break;
        }
        case 'pagebreak': {
          bodyPieces.push('<!-- pagebreak -->');
          break;
        }
        case 'slide': {
          bodyPieces.push(`<!-- slide: ${b.slideTitle || 'Slide'} -->`);
          if (b.slideTitle) bodyPieces.push(`## ${b.slideTitle}`);
          if (b.imageData?.src) {
            bodyPieces.push(`![${b.imageData.caption || 'Gambar Slide'}](${b.imageData.src})`);
          }
          if (b.tableData && b.tableData.rows.length > 0) {
            const h = b.tableData.headers.length > 0 ? b.tableData.headers : b.tableData.rows[0];
            const rows = b.tableData.headers.length > 0 ? b.tableData.rows : b.tableData.rows.slice(1);
            const headerRow = `| ${h.join(' | ')} |`;
            const sepRow = `| ${h.map(() => '---').join(' | ')} |`;
            const bodyRows = rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
            bodyPieces.push([headerRow, sepRow, bodyRows].filter(Boolean).join('\n'));
          }
          if (b.bullets && b.bullets.length > 0) {
            bodyPieces.push(
              b.bullets
                .map((item) => {
                  const trimmed = item.trim();
                  return trimmed.startsWith('-') || trimmed.startsWith('*') ? item : `- ${item}`;
                })
                .join('\n')
            );
          }
          break;
        }
        case 'paragraph':
        default: {
          if (b.text) bodyPieces.push(b.text);
          break;
        }
      }
    });

    return yamlHeader + bodyPieces.join('\n\n');
  }

  // =========================================================================
  // 5. NXMD PARSER (PARSES EXTENDED DIRECTIVES & STRUCTURE)
  // =========================================================================
  public parseNxmd(nxmdText: string): NxmdDocument {
    let body = nxmdText;
    let title = 'Document';
    let sourceType: NxmdDocument['sourceType'] = 'document';

    // Parse Frontmatter
    const fmMatch = nxmdText.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (fmMatch) {
      body = nxmdText.slice(fmMatch[0].length);
      const titleMatch = fmMatch[1].match(/title:\s*"?([^"\n]+)"?/);
      if (titleMatch) title = titleMatch[1].trim();
      const sourceMatch = fmMatch[1].match(/sourceType:\s*"?([^"\n]+)"?/);
      if (sourceMatch) sourceType = sourceMatch[1].trim() as any;
    }

    const blocks: NxmdBlock[] = [];
    const lines = body.split('\n');

    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();

      if (!line) {
        i++;
        continue;
      }

      // 1. Pagebreak
      if (/<!--\s*pagebreak\s*-->/i.test(line)) {
        blocks.push({ type: 'pagebreak' });
        i++;
        continue;
      }

      // 2. Slide tag
      const slideMatch = line.match(/<!--\s*slide:?\s*([^>]*)-->/i);
      if (slideMatch) {
        blocks.push({
          type: 'slide',
          slideTitle: slideMatch[1]?.trim() || 'Slide',
        });
        i++;
        continue;
      }

      // 3. Directives: :::center, :::right, :::justify
      const directiveMatch = line.match(/^:::(center|right|justify)/i);
      if (directiveMatch) {
        const dirType = directiveMatch[1].toLowerCase() as 'center' | 'right' | 'justify';
        const innerLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(':::')) {
          innerLines.push(lines[i].trim());
          i++;
        }
        if (i < lines.length && lines[i].trim().startsWith(':::')) i++;
        blocks.push({
          type: dirType,
          text: innerLines.join('\n'),
        });
        continue;
      }

      // 4. Split 2-side text: :::split
      if (line.startsWith(':::split')) {
        i++;
        const innerLines: string[] = [];
        while (i < lines.length && !lines[i].trim().startsWith(':::')) {
          innerLines.push(lines[i].trim());
          i++;
        }
        if (i < lines.length && lines[i].trim().startsWith(':::')) i++;

        const splitText = innerLines.join(' ');
        const parts = splitText.split('|');
        blocks.push({
          type: 'split',
          leftText: parts[0]?.trim() || '',
          rightText: parts[1]?.trim() || '',
        });
        continue;
      }

      // 5. Multi-column: :::columns:2
      if (line.startsWith(':::columns')) {
        i++;
        const col1: string[] = [];
        const col2: string[] = [];
        let inCol2 = false;

        while (i < lines.length && !lines[i].trim().startsWith(':::')) {
          const l = lines[i];
          if (l.trim() === '===') {
            inCol2 = true;
          } else {
            if (inCol2) col2.push(l);
            else col1.push(l);
          }
          i++;
        }
        if (i < lines.length && lines[i].trim().startsWith(':::')) i++;

        blocks.push({
          type: 'columns',
          col1,
          col2,
        });
        continue;
      }

      // 6. Markdown Table
      if (line.startsWith('|') && line.endsWith('|')) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }

        if (tableLines.length >= 2) {
          const headers = tableLines[0]
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim());
          const rows: string[][] = [];

          for (let r = 1; r < tableLines.length; r++) {
            if (tableLines[r].match(/^\|[\s\-:|]+\|$/)) continue; // skip separator
            const rowCells = tableLines[r]
              .slice(1, -1)
              .split('|')
              .map((c) => c.trim());
            rows.push(rowCells);
          }

          blocks.push({
            type: 'table',
            tableData: { headers, rows },
          });
        }
        continue;
      }

      // 7. Math Display $$
      if (line.startsWith('$$')) {
        i++;
        const mathLines: string[] = [];
        while (i < lines.length && !lines[i].trim().startsWith('$$')) {
          mathLines.push(lines[i]);
          i++;
        }
        if (i < lines.length && lines[i].trim().startsWith('$$')) i++;
        blocks.push({
          type: 'math',
          mathContent: mathLines.join('\n'),
        });
        continue;
      }

      // 8. Image with attributes: ![alt](src){attrs}
      const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)(?:\{([^}]*)\})?/);
      if (imgMatch) {
        const caption = imgMatch[1];
        const src = imgMatch[2];
        const attrs = imgMatch[3] || '';
        let layout: 'fill' | 'center' | 'inline' | 'float-left' | 'float-right' = 'center';
        if (attrs.includes('layout=fill')) layout = 'fill';
        else if (attrs.includes('float=left') || attrs.includes('layout=float-left')) layout = 'float-left';
        else if (attrs.includes('float=right') || attrs.includes('layout=float-right')) layout = 'float-right';

        const widthMatch = attrs.match(/width=([^\s}]+)/);
        blocks.push({
          type: 'image',
          imageData: {
            src,
            caption,
            layout,
            width: widthMatch ? widthMatch[1] : undefined,
          },
        });
        i++;
        continue;
      }

      // 9. Heading
      const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        blocks.push({
          type: 'heading',
          level: headingMatch[1].length,
          text: headingMatch[2],
        });
        i++;
        continue;
      }

      // 10. Default Paragraph
      blocks.push({
        type: 'paragraph',
        text: line,
      });
      i++;
    }

    return {
      title,
      sourceType,
      blocks,
    };
  }

  // =========================================================================
  // 6. NXMD REPLICATION ENGINES (DOCX, PDF, PPTX)
  // =========================================================================
  public async nxmdToDocx(
    nxmdText: string,
    imageBuffers?: Map<string, ArrayBuffer>
  ): Promise<Blob> {
    const doc = this.parseNxmd(nxmdText);
    const docChildren: (Paragraph | Table)[] = [];

    // Title
    docChildren.push(
      new Paragraph({
        text: doc.title,
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.CENTER,
      })
    );

    for (const b of doc.blocks) {
      if (b.type === 'heading') {
        docChildren.push(
          new Paragraph({
            text: b.text || '',
            heading:
              b.level === 1
                ? HeadingLevel.HEADING_1
                : b.level === 2
                ? HeadingLevel.HEADING_2
                : HeadingLevel.HEADING_3,
            spacing: { before: 200, after: 100 },
          })
        );
      } else if (b.type === 'center') {
        docChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: b.text || '', bold: true })],
            spacing: { before: 100, after: 100 },
          })
        );
      } else if (b.type === 'right') {
        docChildren.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ text: b.text || '' })],
          })
        );
      } else if (b.type === 'split') {
        // High-precision 2-side text via borderless 2-column table
        const splitTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'auto' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: [new Paragraph({ text: b.leftText || '', alignment: AlignmentType.LEFT })],
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: [new Paragraph({ text: b.rightText || '', alignment: AlignmentType.RIGHT })],
                }),
              ],
            }),
          ],
        });
        docChildren.push(splitTable);
      } else if (b.type === 'columns') {
        // Multi-column section in Word via borderless table
        const colTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'auto' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: (b.col1 || []).map((t) => new Paragraph({ text: t })),
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: (b.col2 || []).map((t) => new Paragraph({ text: t })),
                }),
              ],
            }),
          ],
        });
        docChildren.push(colTable);
      } else if (b.type === 'table' && b.tableData) {
        // Formatted Word Table with borders and headers
        const headerCells = b.tableData.headers.map(
          (h) =>
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })],
              shading: { fill: 'F1F5F9' },
            })
        );
        const dataRows = b.tableData.rows.map(
          (row) =>
            new TableRow({
              children: row.map((cell) => new TableCell({ children: [new Paragraph({ text: cell })] })),
            })
        );

        docChildren.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [new TableRow({ children: headerCells, tableHeader: true }), ...dataRows],
          })
        );
      } else if (b.type === 'image' && b.imageData && imageBuffers) {
        const imgName = b.imageData.src.split('/').pop() || '';
        const buf = imageBuffers.get(imgName) || imageBuffers.get(b.imageData.src);
        if (buf) {
          const width = b.imageData.layout === 'fill' ? 550 : 400;
          docChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: buf,
                  transformation: { width, height: Math.round(width * 0.6) },
                  type: 'png',
                }),
              ],
            })
          );
        }
      } else if (b.type === 'paragraph' && b.text) {
        docChildren.push(
          new Paragraph({
            text: b.text,
            alignment: AlignmentType.JUSTIFIED,
            spacing: { line: 276 },
          })
        );
      }
    }

    const wordDoc = new Document({
      sections: [{ properties: {}, children: docChildren }],
    });

    return await Packer.toBlob(wordDoc);
  }

  public async nxmdToPdf(nxmdText: string): Promise<Blob> {
    const doc = this.parseNxmd(nxmdText);
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 50;
    const contentWidth = pageWidth - margin * 2;
    let y = 60;

    // Document Title
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.setTextColor(24, 91, 168);
    pdf.text(doc.title, pageWidth / 2, y, { align: 'center' });
    y += 35;

    for (const b of doc.blocks) {
      if (y > 760 || b.type === 'pagebreak') {
        pdf.addPage();
        y = 60;
        if (b.type === 'pagebreak') continue;
      }

      if (b.type === 'heading') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(b.level === 1 ? 14 : 12);
        pdf.setTextColor(24, 91, 168);
        pdf.text(b.text || '', margin, y);
        y += 20;
      } else if (b.type === 'center') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(11);
        pdf.setTextColor(30, 41, 59);
        pdf.text(b.text || '', pageWidth / 2, y, { align: 'center' });
        y += 18;
      } else if (b.type === 'right') {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10);
        pdf.setTextColor(71, 85, 105);
        pdf.text(b.text || '', pageWidth - margin, y, { align: 'right' });
        y += 16;
      } else if (b.type === 'split') {
        // High-precision 2-side text
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10);
        pdf.setTextColor(51, 65, 85);
        pdf.text(b.leftText || '', margin, y, { align: 'left' });
        pdf.text(b.rightText || '', pageWidth - margin, y, { align: 'right' });
        y += 18;
      } else if (b.type === 'columns') {
        // 2-column layout in PDF
        const colWidth = (contentWidth - 20) / 2;
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(51, 65, 85);

        const leftLines = pdf.splitTextToSize((b.col1 || []).join('\n'), colWidth);
        const rightLines = pdf.splitTextToSize((b.col2 || []).join('\n'), colWidth);
        const maxLines = Math.max(leftLines.length, rightLines.length);

        pdf.text(leftLines, margin, y);
        pdf.text(rightLines, margin + colWidth + 20, y);
        y += maxLines * 13 + 12;
      } else if (b.type === 'table' && b.tableData) {
        // Clean PDF Table
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(15, 23, 42);

        const numCols = b.tableData.headers.length || 1;
        const colW = contentWidth / numCols;

        // Header
        pdf.setFillColor(241, 245, 249);
        pdf.rect(margin, y - 10, contentWidth, 18, 'F');
        b.tableData.headers.forEach((h, cIdx) => {
          pdf.text(h, margin + cIdx * colW + 4, y + 2);
        });
        y += 20;

        // Data rows
        pdf.setFont('helvetica', 'normal');
        b.tableData.rows.forEach((row) => {
          row.forEach((cell, cIdx) => {
            pdf.text(cell, margin + cIdx * colW + 4, y);
          });
          pdf.setDrawColor(226, 232, 240);
          pdf.line(margin, y + 4, margin + contentWidth, y + 4);
          y += 16;
        });
        y += 10;
      } else if (b.type === 'paragraph' && b.text) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10);
        pdf.setTextColor(51, 65, 85);
        const lines = pdf.splitTextToSize(b.text, contentWidth);
        pdf.text(lines, margin, y);
        y += lines.length * 14 + 6;
      }
    }

    return pdf.output('blob');
  }

  public async nxmdToPptx(nxmdText: string): Promise<Blob> {
    const doc = this.parseNxmd(nxmdText);
    const pres = new pptxgen();
    pres.layout = 'LAYOUT_16x9';

    // Title Slide
    const titleSlide = pres.addSlide();
    titleSlide.background = { color: '185BA8' };
    titleSlide.addText(doc.title, {
      x: 0.5,
      y: 2.2,
      w: 9.0,
      h: 1.5,
      fontSize: 32,
      color: 'FFFFFF',
      bold: true,
      align: 'center',
    });

    let currentSlide = pres.addSlide();
    currentSlide.background = { color: 'F8FAFC' };
    let slideBullets: string[] = [];

    for (const b of doc.blocks) {
      if (b.type === 'slide') {
        if (slideBullets.length > 0) {
          currentSlide.addText(slideBullets.map((t) => ({ text: t, options: { bullet: true } })), {
            x: 0.8,
            y: 1.5,
            w: 8.4,
            h: 4.5,
            fontSize: 14,
            color: '334155',
          });
        }
        currentSlide = pres.addSlide();
        currentSlide.background = { color: 'F8FAFC' };
        currentSlide.addText(b.slideTitle || 'Slide', {
          x: 0.8,
          y: 0.6,
          w: 8.4,
          h: 0.8,
          fontSize: 22,
          bold: true,
          color: '185BA8',
        });
        slideBullets = [];
      } else if (b.type === 'heading') {
        currentSlide.addText(b.text || '', {
          x: 0.8,
          y: 0.6,
          w: 8.4,
          h: 0.8,
          fontSize: 20,
          bold: true,
          color: '185BA8',
        });
      } else if (b.type === 'paragraph' && b.text) {
        slideBullets.push(b.text);
      }
    }

    if (slideBullets.length > 0) {
      currentSlide.addText(slideBullets.map((t) => ({ text: t, options: { bullet: true } })), {
        x: 0.8,
        y: 1.5,
        w: 8.4,
        h: 4.5,
        fontSize: 14,
        color: '334155',
      });
    }

    return (await pres.write({ outputType: 'blob' })) as Blob;
  }

  // =========================================================================
  // 7. BACKGROUND AUTOMATED DOCUMENT EXTRACTION PIPELINE
  // =========================================================================
  public async analyzeDocumentInBackground(chatId: string, file: DBFile): Promise<void> {
    if (!chatId || !file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx' && ext !== 'pptx' && ext !== 'ppt' && ext !== 'xlsx') return;

    try {
      // 1. Initial status: processing 0%
      file.conversionStatus = 'processing';
      file.conversionProgress = 0;
      await chatDB.saveFile(file);
      this.onProgressCallback?.(chatId, file.id, 0);

      const buffer = file.data instanceof Blob ? await file.data.arrayBuffer() : file.data;
      const baseName = file.name.replace(/\.[^/.]+$/, '');
      const bundleFolderName = `.${baseName}_extracted`;

      let nxmd = '';
      let images: ExtractedImage[] = [];

      const reportProgress = async (pct: number) => {
        file.conversionProgress = pct;
        await chatDB.saveFile(file);
        this.onProgressCallback?.(chatId, file.id, pct);
      };

      if (ext === 'pdf') {
        const res = await this.pdfToNxmd(buffer, reportProgress);
        nxmd = res.nxmd;
        images = res.images;
      } else if (ext === 'docx') {
        const res = await this.docxToNxmd(buffer, reportProgress);
        nxmd = res.nxmd;
        images = res.images;
      } else if (ext === 'pptx') {
        const res = await this.pptxToNxmd(buffer, reportProgress);
        nxmd = res.nxmd;
        images = res.images;
      } else if (ext === 'ppt') {
        const res = await this.pptToNxmd(buffer, reportProgress);
        nxmd = res.nxmd;
        images = res.images;
      } else if (ext === 'xlsx') {
        const res = await this.xlsxToNxmd(buffer, reportProgress);
        nxmd = res.nxmd;
        images = res.images;
      }

      // 2. Create the hidden extracted folder in IndexedDB
      const folderId = `folder-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const folderFile: DBFile = {
        id: folderId,
        chatId,
        name: bundleFolderName,
        size: 0,
        type: 'folder',
        data: new ArrayBuffer(0),
        createdAt: Date.now(),
        isFolder: true,
        parentId: file.parentId || null,
        metadata: {
          isHidden: true,
          isExtractedBundle: true,
          sourceFileId: file.id,
          sourceFileName: file.name,
        },
      };
      await chatDB.saveFile(folderFile);

      // 3. Save single unified document.nxmd
      const nxmdEncoded = new TextEncoder().encode(nxmd);
      await chatDB.saveFile({
        id: `file-${Date.now()}-nxmd`,
        chatId,
        name: 'document.nxmd',
        size: nxmdEncoded.byteLength,
        type: 'text/markdown',
        data: nxmdEncoded.buffer,
        textContent: nxmd,
        createdAt: Date.now(),
        parentId: folderId,
        metadata: {
          isNxmd: true,
          sourceFileId: file.id,
          sourceFileName: file.name,
        },
      });

      // 4. Save extracted embedded images into an "images" subfolder (if any)
      if (images.length > 0) {
        const imgFolderId = `folder-${Date.now()}-images`;
        await chatDB.saveFile({
          id: imgFolderId,
          chatId,
          name: 'images',
          size: 0,
          type: 'folder',
          data: new ArrayBuffer(0),
          createdAt: Date.now(),
          isFolder: true,
          parentId: folderId,
          metadata: {
            isHidden: true,
          },
        });

        for (const img of images) {
          await chatDB.saveFile({
            id: `file-${Date.now()}-${img.name}`,
            chatId,
            name: img.name,
            size: img.buffer.byteLength,
            type: 'image/png',
            data: img.buffer,
            createdAt: Date.now(),
            parentId: imgFolderId,
          });
        }
      }

      // 5. Update source file to 100% done
      file.conversionStatus = 'done';
      file.conversionProgress = 100;
      file.convertedFolderId = folderId;
      file.textContent = nxmd;
      file.metadata = {
        ...(file.metadata || {}),
        extractedFolderName: bundleFolderName,
        extractedImagesCount: images.length,
        hasNxmd: true,
      };
      await chatDB.saveFile(file);

      // Notify UI
      this.onAnalysisCompleteCallback?.(chatId, file.id);
    } catch (err) {
      console.warn('Background extraction error:', err);
      file.conversionStatus = 'error';
      file.conversionProgress = 0;
      await chatDB.saveFile(file);
      this.onAnalysisCompleteCallback?.(chatId, file.id);
    }
  }

  // =========================================================================
  // 8. COMPATIBILITY ALIASES FOR AI TOOLS & EXISTING WORKFLOWS
  // =========================================================================
  public async pdfToDocml(buffer: ArrayBuffer) {
    const res = await this.pdfToNxmd(buffer);
    return {
      docml: { title: res.title, pages: [] },
      nxmd: res.nxmd,
      xml: res.nxmd,
      latex: res.nxmd,
      markdown: res.nxmd,
      images: res.images,
    };
  }

  public async docxToDocml(buffer: ArrayBuffer) {
    const res = await this.docxToNxmd(buffer);
    return {
      docml: { title: res.title, pages: [] },
      nxmd: res.nxmd,
      xml: res.nxmd,
      latex: res.nxmd,
      markdown: res.nxmd,
      html: '',
      images: res.images,
    };
  }

  public async pptxToDocml(buffer: ArrayBuffer) {
    const res = await this.pptxToNxmd(buffer);
    return {
      docml: { title: res.title, pages: [] },
      nxmd: res.nxmd,
      xml: res.nxmd,
      latex: res.nxmd,
      markdown: res.nxmd,
      images: res.images,
    };
  }

  public escapeLatex(text: string): string {
    return text
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}');
  }

  public nxmdToLatex(nxmdText: string): string {
    const doc = this.parseNxmd(nxmdText);
    const lines: string[] = [
      '\\documentclass{article}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage{amsmath,amssymb}',
      '\\usepackage{graphicx}',
      '\\usepackage{booktabs}',
      `\\title{${this.escapeLatex(doc.title || 'Document')}}`,
      '\\begin{document}',
      '\\maketitle',
      '',
    ];

    const renderTable = (headers: string[], rows: string[][]) => {
      const colCount = Math.max(1, headers.length);
      const spec = Array(colCount).fill('l').join(' ');
      lines.push(`\\begin{tabular}{${spec}}`);
      lines.push('\\toprule');
      lines.push(headers.map((h) => `\\textbf{${this.escapeLatex(h)}}`).join(' & ') + ' \\\\');
      lines.push('\\midrule');
      for (const row of rows) {
        const padded = Array.from({ length: colCount }, (_, idx) => this.escapeLatex(row[idx] ?? ''));
        lines.push(padded.join(' & ') + ' \\\\');
      }
      lines.push('\\bottomrule');
      lines.push('\\end{tabular}');
      lines.push('');
    };

    for (const b of doc.blocks) {
      switch (b.type) {
        case 'heading': {
          const lvl = b.level || 1;
          const cmd = lvl <= 1 ? 'section*' : lvl === 2 ? 'subsection*' : 'subsubsection*';
          lines.push(`\\${cmd}{${this.escapeLatex(b.text || '')}}`);
          lines.push('');
          break;
        }
        case 'slide': {
          if (b.slideTitle) {
            lines.push(`\\section*{${this.escapeLatex(b.slideTitle)}}`);
          }
          if (b.bullets && b.bullets.length > 0) {
            lines.push('\\begin{itemize}');
            for (const item of b.bullets) {
              const cleanItem = item.replace(/^\s*[-*]\s*/, '');
              lines.push(`  \\item ${this.escapeLatex(cleanItem)}`);
            }
            lines.push('\\end{itemize}');
          }
          if (b.tableData) {
            renderTable(b.tableData.headers, b.tableData.rows);
          }
          if (b.imageData?.src) {
            lines.push(`% Image: ${b.imageData.src}`);
          }
          lines.push('');
          break;
        }
        case 'table': {
          if (b.tableData) {
            renderTable(b.tableData.headers, b.tableData.rows);
          }
          break;
        }
        case 'math': {
          lines.push('\\[');
          lines.push(b.mathContent || '');
          lines.push('\\]');
          lines.push('');
          break;
        }
        case 'center':
          lines.push(`\\begin{center}\n${this.escapeLatex(b.text || '')}\n\\end{center}\n`);
          break;
        case 'right':
          lines.push(`\\begin{flushright}\n${this.escapeLatex(b.text || '')}\n\\end{flushright}\n`);
          break;
        case 'split':
          lines.push(`${this.escapeLatex(b.leftText || '')} \\hfill ${this.escapeLatex(b.rightText || '')}\n`);
          break;
        case 'columns':
          lines.push((b.col1 || []).map((c) => this.escapeLatex(c)).join('\n\n'));
          lines.push('');
          lines.push((b.col2 || []).map((c) => this.escapeLatex(c)).join('\n\n'));
          lines.push('');
          break;
        case 'pagebreak':
          lines.push('\\newpage\n');
          break;
        case 'image':
          if (b.imageData?.src) {
            lines.push(`% Image: ${b.imageData.src} (${b.imageData.caption || ''})\n`);
          }
          break;
        case 'paragraph':
        case 'justify':
        default:
          if (b.text) {
            lines.push(this.escapeLatex(b.text));
            lines.push('');
          }
          break;
      }
    }

    lines.push('\\end{document}');
    return lines.join('\n');
  }

  public async pptToDocml(buffer: ArrayBuffer) {
    const res = await this.pptToNxmd(buffer);
    return {
      docml: { title: res.title, pages: [] },
      nxmd: res.nxmd,
      xml: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      markdown: res.nxmd,
      images: res.images,
    };
  }

  public async xlsxToDocml(buffer: ArrayBuffer) {
    const res = await this.xlsxToNxmd(buffer);
    return {
      docml: { title: res.title, pages: [] },
      nxmd: res.nxmd,
      xml: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      markdown: res.nxmd,
      images: res.images,
    };
  }

  public async pdfToImagesAndLatex(buffer: ArrayBuffer): Promise<ConversionResult> {
    const res = await this.pdfToNxmd(buffer);
    return {
      title: res.title,
      images: res.images.map((i) => i.dataUrl),
      text: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      nxmd: res.nxmd,
      pageCount: res.pageCount,
    };
  }

  public async docxToImagesAndLatex(buffer: ArrayBuffer): Promise<ConversionResult> {
    const res = await this.docxToNxmd(buffer);
    return {
      title: res.title,
      images: res.images.map((i) => i.dataUrl),
      text: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      nxmd: res.nxmd,
    };
  }

  public async pptxToImagesAndLatex(buffer: ArrayBuffer): Promise<ConversionResult> {
    const res = await this.pptxToNxmd(buffer);
    return {
      title: res.title,
      images: res.images.map((i) => i.dataUrl),
      text: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      nxmd: res.nxmd,
      pageCount: res.slideCount,
    };
  }

  public async pptToImagesAndLatex(buffer: ArrayBuffer): Promise<ConversionResult> {
    const res = await this.pptToNxmd(buffer);
    return {
      title: res.title,
      images: [],
      text: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      nxmd: res.nxmd,
      pageCount: res.slideCount,
    };
  }

  public async xlsxToImagesAndLatex(buffer: ArrayBuffer): Promise<ConversionResult> {
    const res = await this.xlsxToNxmd(buffer);
    return {
      title: res.title,
      images: [],
      text: res.nxmd,
      latex: this.nxmdToLatex(res.nxmd),
      nxmd: res.nxmd,
      pageCount: res.sheetCount,
    };
  }

  public async latexToDocx(raw: string, _filename?: string): Promise<Blob> {
    return await this.nxmdToDocx(raw);
  }

  public async latexToPdf(raw: string, _filename?: string): Promise<Blob> {
    return await this.nxmdToPdf(raw);
  }

  public async latexToPptx(raw: string, _filename?: string): Promise<Blob> {
    return await this.nxmdToPptx(raw);
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
}

export const documentConverter = new DocumentConverterService();
