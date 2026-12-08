import JSZip from 'jszip';

export interface ParsedPptSlide {
  slideNumber: number;
  title: string;
  bullets: string[];
}

export interface ParsedPptDocument {
  title: string;
  slides: ParsedPptSlide[];
}

export interface ParsedXlsxSheet {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface ParsedXlsxDocument {
  title: string;
  sheets: ParsedXlsxSheet[];
}

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;
const NOSTREAM = 0xffffffff;

/**
 * Checks whether an ArrayBuffer starts with the OLE2 Compound File Binary Format signature.
 */
export function isOle2Buffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 8) return false;
  const bytes = new Uint8Array(buffer, 0, 8);
  return OLE2_MAGIC.every((b, idx) => bytes[idx] === b);
}

/**
 * Minimal browser-side OLE2 Compound File Binary Format (CFBF) reader.
 * Extracts named streams (e.g., "PowerPoint Document") from legacy .ppt/.xls/.doc files.
 */
export function parseOle2Streams(buffer: ArrayBuffer): Map<string, Uint8Array> {
  if (!isOle2Buffer(buffer) || buffer.byteLength < 512) {
    throw new Error('Berkas bukan format OLE2 Compound Document (.ppt) yang valid.');
  }

  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const sectorShift = view.getUint16(0x1e, true);
  const miniSectorShift = view.getUint16(0x20, true);
  const sectorSize = 1 << sectorShift;
  const miniSectorSize = 1 << miniSectorShift;

  if (sectorSize < 512 || sectorSize > 65536 || miniSectorSize < 16 || miniSectorSize > sectorSize) {
    throw new Error('Header sektor OLE2 tidak valid.');
  }

  const firstDirSector = view.getUint32(0x30, true);
  const miniStreamCutoff = view.getUint32(0x38, true);
  const firstMiniFatSector = view.getUint32(0x3c, true);
  const numMiniFatSectors = view.getUint32(0x40, true);
  const firstDifatSector = view.getUint32(0x44, true);
  const numDifatSectors = view.getUint32(0x48, true);

  const sectorOffset = (secId: number): number => 512 + secId * sectorSize;

  // 1. Collect FAT sector IDs from header DIFAT (109 entries at offset 0x4C) + DIFAT chain
  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i++) {
    const sid = view.getUint32(0x4c + i * 4, true);
    if (sid !== FREESECT && sid !== ENDOFCHAIN) {
      fatSectorIds.push(sid);
    }
  }

  let difatSid = firstDifatSector;
  let difatGuard = 0;
  const entriesPerDifat = sectorSize / 4 - 1;
  while (
    difatSid !== ENDOFCHAIN &&
    difatSid !== FREESECT &&
    difatGuard < numDifatSectors + 8
  ) {
    const off = sectorOffset(difatSid);
    if (off + sectorSize > buffer.byteLength) break;
    for (let i = 0; i < entriesPerDifat; i++) {
      const sid = view.getUint32(off + i * 4, true);
      if (sid !== FREESECT && sid !== ENDOFCHAIN) {
        fatSectorIds.push(sid);
      }
    }
    difatSid = view.getUint32(off + entriesPerDifat * 4, true);
    difatGuard++;
  }

  // 2. Build FAT table
  const fatEntriesPerSector = sectorSize / 4;
  const fat: number[] = [];
  for (const fatSid of fatSectorIds) {
    const off = sectorOffset(fatSid);
    if (off + sectorSize > buffer.byteLength) continue;
    for (let i = 0; i < fatEntriesPerSector; i++) {
      fat.push(view.getUint32(off + i * 4, true));
    }
  }

  const readSectorChain = (startSid: number, maxLen?: number): Uint8Array => {
    if (startSid === ENDOFCHAIN || startSid === FREESECT) return new Uint8Array(0);
    const chunks: Uint8Array[] = [];
    const visited = new Set<number>();
    let sid = startSid;
    let total = 0;

    while (sid !== ENDOFCHAIN && sid !== FREESECT && sid < fat.length && !visited.has(sid)) {
      visited.add(sid);
      const off = sectorOffset(sid);
      if (off + sectorSize > buffer.byteLength) break;
      chunks.push(bytes.subarray(off, off + sectorSize));
      total += sectorSize;
      if (maxLen !== undefined && total >= maxLen) break;
      sid = fat[sid];
    }

    const out = new Uint8Array(maxLen !== undefined ? Math.min(total, maxLen) : total);
    let pos = 0;
    for (const c of chunks) {
      const copyLen = Math.min(c.length, out.length - pos);
      if (copyLen <= 0) break;
      out.set(c.subarray(0, copyLen), pos);
      pos += copyLen;
    }
    return out;
  };

  // 3. Read Directory stream
  const dirBytes = readSectorChain(firstDirSector);
  const dirView = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const numDirEntries = Math.floor(dirBytes.length / 128);

  interface DirEntry {
    name: string;
    objType: number;
    startSector: number;
    size: number;
  }

  const entries: DirEntry[] = [];
  for (let i = 0; i < numDirEntries; i++) {
    const base = i * 128;
    const nameLen = dirView.getUint16(base + 0x40, true);
    const objType = dirBytes[base + 0x42];
    const startSector = dirView.getUint32(base + 0x74, true);
    const sizeLow = dirView.getUint32(base + 0x78, true);

    let name = '';
    if (nameLen >= 2 && nameLen <= 64) {
      for (let j = 0; j < nameLen - 2; j += 2) {
        const ch = dirView.getUint16(base + j, true);
        if (ch === 0) break;
        name += String.fromCharCode(ch);
      }
    }
    entries.push({ name, objType, startSector, size: sizeLow });
  }

  // 4. Read MiniFAT and Root Entry MiniStream if needed
  const rootEntry = entries[0];
  let miniStream: Uint8Array = new Uint8Array(0);
  if (rootEntry && rootEntry.objType === 5 && rootEntry.startSector !== ENDOFCHAIN) {
    miniStream = readSectorChain(rootEntry.startSector, rootEntry.size);
  }

  const miniFat: number[] = [];
  if (firstMiniFatSector !== ENDOFCHAIN && firstMiniFatSector !== FREESECT && numMiniFatSectors > 0) {
    const miniFatBytes = readSectorChain(firstMiniFatSector, numMiniFatSectors * sectorSize);
    const mfView = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength);
    for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) {
      miniFat.push(mfView.getUint32(i, true));
    }
  }

  const readMiniChain = (startSid: number, size: number): Uint8Array => {
    const out = new Uint8Array(size);
    const visited = new Set<number>();
    let sid = startSid;
    let pos = 0;
    while (sid !== ENDOFCHAIN && sid !== FREESECT && sid !== NOSTREAM && sid < miniFat.length && !visited.has(sid) && pos < size) {
      visited.add(sid);
      const off = sid * miniSectorSize;
      if (off + miniSectorSize > miniStream.length) break;
      const copyLen = Math.min(miniSectorSize, size - pos);
      out.set(miniStream.subarray(off, off + copyLen), pos);
      pos += copyLen;
      sid = miniFat[sid];
    }
    return out;
  };

  const streams = new Map<string, Uint8Array>();
  for (const entry of entries) {
    // objType === 2 means Stream Object
    if (entry.objType !== 2 || !entry.name || entry.size === 0) continue;
    const data =
      entry.size < miniStreamCutoff && miniStream.length > 0 && miniFat.length > 0
        ? readMiniChain(entry.startSector, entry.size)
        : readSectorChain(entry.startSector, entry.size);
    streams.set(entry.name, data);
  }

  return streams;
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u000b/g, '\n')
    .replace(/[\u0000-\u0008\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\uFFFD/g, '');
}

function decodeUtf16Le(bytes: Uint8Array): string {
  const decoder = new TextDecoder('utf-16le');
  return cleanText(decoder.decode(bytes));
}

function decodeLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return cleanText(out);
}

// MS-PPT Record Types
const RT_SLIDE = 0x03ee;
const RT_SLIDE_PERSIST_ATOM = 0x03f3;
const RT_TEXT_HEADER_ATOM = 0x0f9f;
const RT_TEXT_CHARS_ATOM = 0x0fa0;
const RT_TEXT_BYTES_ATOM = 0x0fa8;
const RT_SLIDE_LIST_WITH_TEXT = 0x0ff0;

/**
 * Extracts slides, titles, and bullet points from a legacy binary .ppt (OLE2 MS-PPT) file.
 */
export function extractPptSlides(buffer: ArrayBuffer): ParsedPptDocument {
  const streams = parseOle2Streams(buffer);
  const pptStream = streams.get('PowerPoint Document');
  if (!pptStream || pptStream.length < 8) {
    throw new Error('Stream "PowerPoint Document" tidak ditemukan di dalam berkas .ppt.');
  }

  const view = new DataView(pptStream.buffer, pptStream.byteOffset, pptStream.byteLength);

  interface RawTextBlock {
    textType: number; // 0=Title, 1=Body, 2=Notes, 4=Other, 5=CenterBody, 6=CenterTitle
    lines: string[];
  }

  const slideBuckets: RawTextBlock[][] = [];
  let foundSlideList = false;

  const parseSlideListWithText = (start: number, end: number) => {
    let offset = start;
    let currentSlide: RawTextBlock[] | null = null;
    let currentTextType = 4;

    while (offset + 8 <= end) {
      const verInst = view.getUint16(offset, true);
      const recVer = verInst & 0x0f;
      const recType = view.getUint16(offset + 2, true);
      const recLen = view.getUint32(offset + 4, true);
      const payloadStart = offset + 8;
      const payloadEnd = Math.min(end, payloadStart + recLen);

      if (recType === RT_SLIDE_PERSIST_ATOM) {
        currentSlide = [];
        slideBuckets.push(currentSlide);
      } else if (recType === RT_TEXT_HEADER_ATOM && payloadEnd - payloadStart >= 4) {
        currentTextType = view.getUint32(payloadStart, true);
      } else if (recType === RT_TEXT_CHARS_ATOM || recType === RT_TEXT_BYTES_ATOM) {
        const rawBytes = pptStream.subarray(payloadStart, payloadEnd);
        const text = recType === RT_TEXT_CHARS_ATOM ? decodeUtf16Le(rawBytes) : decodeLatin1(rawBytes);
        const lines = text
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length > 0) {
          if (!currentSlide) {
            currentSlide = [];
            slideBuckets.push(currentSlide);
          }
          currentSlide.push({ textType: currentTextType, lines });
        }
      } else if (recVer === 0x0f && payloadEnd > payloadStart) {
        // Recurse into sub-containers inside SlideListWithText if any
        parseSlideListWithText(payloadStart, payloadEnd);
      }

      if (payloadEnd <= offset) break;
      offset = payloadEnd;
    }
  };

  const fallbackSlideBlocks: RawTextBlock[][] = [];

  const walkRecords = (start: number, end: number, insideSlide = false, currentBucket?: RawTextBlock[]) => {
    let offset = start;
    let activeTextType = 4;

    while (offset + 8 <= end) {
      const verInst = view.getUint16(offset, true);
      const recVer = verInst & 0x0f;
      const recInstance = verInst >> 4;
      const recType = view.getUint16(offset + 2, true);
      const recLen = view.getUint32(offset + 4, true);
      const payloadStart = offset + 8;
      const payloadEnd = Math.min(end, payloadStart + recLen);

      if (recType === RT_SLIDE_LIST_WITH_TEXT && recInstance === 0) {
        foundSlideList = true;
        parseSlideListWithText(payloadStart, payloadEnd);
      } else if (recType === RT_SLIDE && recVer === 0x0f) {
        const bucket: RawTextBlock[] = [];
        fallbackSlideBlocks.push(bucket);
        walkRecords(payloadStart, payloadEnd, true, bucket);
      } else if (insideSlide && currentBucket) {
        if (recType === RT_TEXT_HEADER_ATOM && payloadEnd - payloadStart >= 4) {
          activeTextType = view.getUint32(payloadStart, true);
        } else if (recType === RT_TEXT_CHARS_ATOM || recType === RT_TEXT_BYTES_ATOM) {
          const rawBytes = pptStream.subarray(payloadStart, payloadEnd);
          const text = recType === RT_TEXT_CHARS_ATOM ? decodeUtf16Le(rawBytes) : decodeLatin1(rawBytes);
          const lines = text
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          if (lines.length > 0) {
            currentBucket.push({ textType: activeTextType, lines });
          }
        } else if (recVer === 0x0f && payloadEnd > payloadStart) {
          walkRecords(payloadStart, payloadEnd, true, currentBucket);
        }
      } else if (recVer === 0x0f && payloadEnd > payloadStart) {
        walkRecords(payloadStart, payloadEnd, false);
      }

      if (payloadEnd <= offset) break;
      offset = payloadEnd;
    }
  };

  walkRecords(0, pptStream.length);

  const buckets = foundSlideList && slideBuckets.length > 0 ? slideBuckets : fallbackSlideBlocks;
  const slides: ParsedPptSlide[] = [];

  buckets.forEach((blocks, idx) => {
    if (blocks.length === 0) return;

    // Prefer Title (0) or CenterTitle (6) for slide title
    let slideTitle = '';
    const bullets: string[] = [];

    const titleIdx = blocks.findIndex((b) => b.textType === 0 || b.textType === 6);
    if (titleIdx >= 0) {
      slideTitle = blocks[titleIdx].lines.join(' ');
    }

    blocks.forEach((b, bIdx) => {
      if (bIdx === titleIdx) return;
      for (const line of b.lines) {
        if (!slideTitle) {
          slideTitle = line;
        } else {
          bullets.push(line);
        }
      }
    });

    if (!slideTitle && bullets.length === 0) return;
    slides.push({
      slideNumber: slides.length + 1,
      title: slideTitle || `Slide ${idx + 1}`,
      bullets,
    });
  });

  if (slides.length === 0) {
    throw new Error('Tidak ada teks slide yang dapat diekstrak dari berkas .ppt ini.');
  }

  return {
    title: slides[0]?.title || 'PowerPoint Presentation',
    slides,
  };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/**
 * Extracts sheets and tabular data from an OOXML .xlsx file locally in the browser using JSZip.
 */
export async function extractXlsxSheets(buffer: ArrayBuffer): Promise<ParsedXlsxDocument> {
  const zip = await JSZip.loadAsync(buffer);

  // 1. Parse sharedStrings.xml
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    const siMatches = ssXml.matchAll(/<si\b[\s\S]*?<\/si>/g);
    for (const si of siMatches) {
      const tMatches = si[0].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g);
      const val = Array.from(tMatches)
        .map((m) => decodeXmlEntities(m[1]))
        .join('');
      sharedStrings.push(val);
    }
  }

  // 2. Parse workbook.xml & workbook.xml.rels for sheet names and paths
  const sheetTargets: Array<{ name: string; path: string }> = [];
  const wbFile = zip.file('xl/workbook.xml');
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');

  const relMap = new Map<string, string>();
  if (relsFile) {
    const relsXml = await relsFile.async('string');
    const relMatches = relsXml.matchAll(/<Relationship[^>]+Id="([^"]+)"[^>]+Target="([^"]+)"[^>]*\/?>/g);
    for (const m of relMatches) {
      const target = m[2].startsWith('/') ? m[2].slice(1) : `xl/${m[2].replace(/^\.\//, '')}`;
      relMap.set(m[1], target);
    }
  }

  if (wbFile) {
    const wbXml = await wbFile.async('string');
    const sheetMatches = wbXml.matchAll(/<sheet\b([^>]+)\/?>/g);
    for (const m of sheetMatches) {
      const attrs = m[1];
      const nameMatch = attrs.match(/name="([^"]+)"/);
      const ridMatch = attrs.match(/r:id="([^"]+)"/);
      const name = nameMatch ? decodeXmlEntities(nameMatch[1]) : `Sheet ${sheetTargets.length + 1}`;
      const target = ridMatch ? relMap.get(ridMatch[1]) : undefined;
      if (target && zip.file(target)) {
        sheetTargets.push({ name, path: target });
      }
    }
  }

  if (sheetTargets.length === 0) {
    const fallbackPaths = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
      .sort();
    fallbackPaths.forEach((p, i) => sheetTargets.push({ name: `Sheet ${i + 1}`, path: p }));
  }

  const sheets: ParsedXlsxSheet[] = [];

  for (const sheet of sheetTargets) {
    const file = zip.file(sheet.path);
    if (!file) continue;
    const xml = await file.async('string');
    const rawRows: string[][] = [];
    let maxCols = 0;

    const rowMatches = xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g);
    for (const rm of rowMatches) {
      const rowCells: string[] = [];
      const cellMatches = rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g);
      for (const cm of cellMatches) {
        const attrs = cm[1];
        const inner = cm[2];
        const refMatch = attrs.match(/r="([A-Z]+)\d+"/i);
        const typeMatch = attrs.match(/t="([^"]+)"/);
        const cellType = typeMatch ? typeMatch[1] : '';

        let val = '';
        if (cellType === 'inlineStr') {
          const tMatches = inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g);
          val = Array.from(tMatches)
            .map((m) => decodeXmlEntities(m[1]))
            .join('');
        } else {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          if (vMatch) {
            const rawVal = decodeXmlEntities(vMatch[1]);
            if (cellType === 's') {
              const sIdx = parseInt(rawVal, 10);
              val = sharedStrings[sIdx] ?? rawVal;
            } else if (cellType === 'b') {
              val = rawVal === '1' ? 'TRUE' : 'FALSE';
            } else {
              val = rawVal;
            }
          }
        }

        const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : rowCells.length;
        while (rowCells.length <= colIdx) rowCells.push('');
        rowCells[colIdx] = val.trim();
        if (rowCells.length > maxCols) maxCols = rowCells.length;
      }

      if (rowCells.some((c) => c !== '')) {
        rawRows.push(rowCells);
      }
    }

    if (rawRows.length === 0) continue;
    const normalized = rawRows.map((r) => {
      const copy = [...r];
      while (copy.length < maxCols) copy.push('');
      return copy;
    });

    sheets.push({
      name: sheet.name,
      headers: normalized[0] || [],
      rows: normalized.slice(1),
    });
  }

  return {
    title: sheets[0]?.name || 'Excel Workbook',
    sheets,
  };
}
