import { canvasToPdfBlob } from './documentPdfExport';

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

export function rowsToDelimited(rows: string[][], delimiter = ','): string {
  const esc = (v: string) => {
    const needsQuote = v.includes(delimiter) || /["\r\n]/.test(v);
    return needsQuote ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return rows.map((r) => r.map((c) => esc(c ?? '')).join(delimiter)).join('\n');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function jsonToXml(value: unknown, rootName = 'root', indentLevel = 0): string {
  const pad = '  '.repeat(indentLevel);
  const tag = rootName.replace(/[^a-zA-Z0-9_:-]/g, '_') || 'item';

  if (value === null || value === undefined) {
    return `${pad}<${tag} />`;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return `${pad}<${tag} />`;
    const inner = value.map((item) => jsonToXml(item, 'item', indentLevel + 1)).join('\n');
    return `${pad}<${tag}>\n${inner}\n${pad}</${tag}>`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return `${pad}<${tag} />`;
    const inner = entries.map(([k, v]) => jsonToXml(v, k, indentLevel + 1)).join('\n');
    return `${pad}<${tag}>\n${inner}\n${pad}</${tag}>`;
  }
  return `${pad}<${tag}>${escapeXml(String(value))}</${tag}>`;
}

function xmlNodeToJs(node: Element): unknown {
  const result: Record<string, unknown> = {};
  if (node.attributes.length > 0) {
    const attrs: Record<string, string> = {};
    for (let i = 0; i < node.attributes.length; i++) {
      const a = node.attributes[i];
      attrs[a.name] = a.value;
    }
    result['@attributes'] = attrs;
  }

  const children = Array.from(node.children);
  if (children.length === 0) {
    const text = (node.textContent || '').trim();
    if (Object.keys(result).length === 0) return text;
    if (text) result['#text'] = text;
    return result;
  }

  for (const child of children) {
    const key = child.nodeName;
    const val = xmlNodeToJs(child);
    if (key in result) {
      const existing = result[key];
      if (Array.isArray(existing)) {
        existing.push(val);
      } else {
        result[key] = [existing, val];
      }
    } else {
      result[key] = val;
    }
  }
  return result;
}

export function xmlToJson(xmlStr: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error(`Invalid XML: ${(parseErr.textContent || 'Syntax error').slice(0, 160)}`);
  }
  const root = doc.documentElement;
  return JSON.stringify({ [root.nodeName]: xmlNodeToJs(root) }, null, 2);
}

export function formatXmlString(xmlStr: string, minify = false): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error(`Invalid XML: ${(parseErr.textContent || 'Syntax error').slice(0, 160)}`);
  }
  const cleaned = xmlStr.replace(/>\s+</g, '><').trim();
  if (minify) return cleaned;

  const tokens = cleaned.split(/(<[^>]+>)/g).filter((t) => t.trim() !== '');
  let indent = 0;
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok.startsWith('</')) {
      indent = Math.max(0, indent - 1);
      out.push(`${'  '.repeat(indent)}${tok}`);
    } else if (tok.startsWith('<?') || tok.startsWith('<!')) {
      out.push(`${'  '.repeat(indent)}${tok}`);
    } else if (tok.startsWith('<')) {
      out.push(`${'  '.repeat(indent)}${tok}`);
      if (!tok.endsWith('/>')) indent++;
    } else {
      out.push(`${'  '.repeat(indent)}${tok.trim()}`);
    }
  }
  return out.join('\n');
}

export function formatHtmlString(html: string): string {
  const tokens = html
    .replace(/>\s+</g, '><')
    .trim()
    .split(/(<[^>]+>)/g)
    .filter((t) => t.trim() !== '');
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  let indent = 0;
  const lines: string[] = [];
  for (const tok of tokens) {
    if (tok.startsWith('</')) {
      indent = Math.max(0, indent - 1);
      lines.push(`${'  '.repeat(indent)}${tok}`);
    } else if (tok.startsWith('<')) {
      const tagMatch = tok.match(/^<([a-zA-Z0-9-]+)/);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
      const selfClosing = tok.endsWith('/>') || tok.startsWith('<!') || voidTags.has(tagName);
      lines.push(`${'  '.repeat(indent)}${tok}`);
      if (!selfClosing) indent++;
    } else {
      lines.push(`${'  '.repeat(indent)}${tok.trim()}`);
    }
  }
  return lines.join('\n');
}

export interface FileSignatureResult {
  detectedFormat: string;
  expectedExtensions: string[];
  mimeHint: string;
  extensionMatches: boolean;
  magicHex: string;
}

export function detectFileSignature(bytes: Uint8Array, filename: string): FileSignatureResult {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  const magicHex = Array.from(bytes.slice(0, 12))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');

  const matchSig = (arr: number[], offset = 0) =>
    bytes.length >= offset + arr.length && arr.every((v, i) => bytes[offset + i] === v);

  if (matchSig([0x25, 0x50, 0x44, 0x46])) {
    return {
      detectedFormat: 'PDF Document',
      expectedExtensions: ['pdf'],
      mimeHint: 'application/pdf',
      extensionMatches: ext === 'pdf',
      magicHex,
    };
  }
  if (matchSig([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return {
      detectedFormat: 'PNG Image',
      expectedExtensions: ['png'],
      mimeHint: 'image/png',
      extensionMatches: ext === 'png',
      magicHex,
    };
  }
  if (matchSig([0xff, 0xd8, 0xff])) {
    return {
      detectedFormat: 'JPEG Image',
      expectedExtensions: ['jpg', 'jpeg'],
      mimeHint: 'image/jpeg',
      extensionMatches: ext === 'jpg' || ext === 'jpeg',
      magicHex,
    };
  }
  if (matchSig([0x52, 0x49, 0x46, 0x46]) && matchSig([0x57, 0x45, 0x42, 0x50], 8)) {
    return {
      detectedFormat: 'WEBP Image',
      expectedExtensions: ['webp'],
      mimeHint: 'image/webp',
      extensionMatches: ext === 'webp',
      magicHex,
    };
  }
  if (matchSig([0x47, 0x49, 0x46, 0x38])) {
    return {
      detectedFormat: 'GIF Image',
      expectedExtensions: ['gif'],
      mimeHint: 'image/gif',
      extensionMatches: ext === 'gif',
      magicHex,
    };
  }
  if (matchSig([0x50, 0x4b, 0x03, 0x04])) {
    return {
      detectedFormat: 'ZIP Archive / Office OpenXML (DOCX / XLSX / PPTX)',
      expectedExtensions: ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'jar'],
      mimeHint: 'application/zip',
      extensionMatches: ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'jar'].includes(ext),
      magicHex,
    };
  }
  if (matchSig([0x49, 0x44, 0x33]) || matchSig([0xff, 0xfb])) {
    return {
      detectedFormat: 'MP3 Audio',
      expectedExtensions: ['mp3'],
      mimeHint: 'audio/mpeg',
      extensionMatches: ext === 'mp3',
      magicHex,
    };
  }
  if (matchSig([0x00, 0x00, 0x00], 0) && matchSig([0x66, 0x74, 0x79, 0x70], 4)) {
    return {
      detectedFormat: 'MP4 / ISO Base Media Video',
      expectedExtensions: ['mp4', 'm4a', 'mov'],
      mimeHint: 'video/mp4',
      extensionMatches: ['mp4', 'm4a', 'mov'].includes(ext),
      magicHex,
    };
  }

  // Check if valid UTF-8 text
  try {
    const sample = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(0, 4096)).trim();
    const isSvg = /<svg[\s>]/i.test(sample);
    const isHtml = /<!doctype html|<html[\s>]/i.test(sample);
    const isXml = sample.startsWith('<?xml');
    const isJson = (sample.startsWith('{') || sample.startsWith('[')) && ext === 'json';
    const fmt = isSvg
      ? 'SVG Vector Markup'
      : isHtml
      ? 'HTML Document'
      : isXml
      ? 'XML Document'
      : isJson
      ? 'JSON Data'
      : 'UTF-8 Plain / Structured Text';
    const textExts = ['txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'svg', 'css', 'js', 'ts', 'log'];
    return {
      detectedFormat: fmt,
      expectedExtensions: textExts,
      mimeHint: isSvg ? 'image/svg+xml' : isHtml ? 'text/html' : 'text/plain',
      extensionMatches: textExts.includes(ext) || !ext,
      magicHex,
    };
  } catch {
    return {
      detectedFormat: 'Unknown / Custom Binary Format',
      expectedExtensions: [],
      mimeHint: 'application/octet-stream',
      extensionMatches: true,
      magicHex,
    };
  }
}

/**
 * Render DOMPurify-sanitized HTML markup onto multi-page canvases safely (zero live DOM script execution).
 */
export async function renderSanitizedHtmlToPdfBlob(
  sanitizedHtml: string,
  pageSize: 'a4' | 'letter' = 'a4',
): Promise<Blob> {
  const canvases = renderSanitizedHtmlToCanvases(sanitizedHtml, pageSize);
  const wMm = pageSize === 'a4' ? 210 : 215.9;
  const hMm = pageSize === 'a4' ? 297 : 279.4;
  return canvasToPdfBlob(canvases, wMm, hMm);
}

export function renderSanitizedHtmlToCanvases(
  sanitizedHtml: string,
  pageSize: 'a4' | 'letter' = 'a4',
): HTMLCanvasElement[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${sanitizedHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild || doc.body;

  const wMm = pageSize === 'a4' ? 210 : 215.9;
  const hMm = pageSize === 'a4' ? 297 : 279.4;
  const scale = 3.7795275591 * 2; // 192 DPI
  const pageW = Math.round(wMm * scale);
  const pageH = Math.round(hMm * scale);
  const margin = 16 * scale;
  const contentW = pageW - margin * 2;

  const canvases: HTMLCanvasElement[] = [];
  const createPage = () => {
    const c = document.createElement('canvas');
    c.width = pageW;
    c.height = pageH;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, pageW, pageH);
    canvases.push(c);
    return g;
  };

  let ctx = createPage();
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - margin) {
      ctx = createPage();
      y = margin;
    }
  };

  const drawTextLines = (text: string, fontSizePx: number, bold = false, color = '#0f172a', indent = 0) => {
    ctx.font = `${bold ? '700' : '400'} ${fontSizePx}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
    ctx.fillStyle = color;
    const lh = fontSizePx * 1.48;
    const maxW = Math.max(80, contentW - indent);
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    let line = '';
    for (const word of cleaned.split(' ')) {
      const cand = line ? `${line} ${word}` : word;
      if (ctx.measureText(cand).width > maxW && line) {
        ensureSpace(lh);
        ctx.fillText(line, margin + indent, y + fontSizePx);
        y += lh;
        line = word;
      } else {
        line = cand;
      }
    }
    if (line) {
      ensureSpace(lh);
      ctx.fillText(line, margin + indent, y + fontSizePx);
      y += lh;
    }
  };

  const walk = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'h1') {
      y += 12;
      drawTextLines(el.textContent || '', 40, true, '#0f172a');
      y += 10;
    } else if (tag === 'h2') {
      y += 10;
      drawTextLines(el.textContent || '', 32, true, '#1e293b');
      y += 8;
    } else if (tag === 'h3' || tag === 'h4') {
      y += 8;
      drawTextLines(el.textContent || '', 26, true, '#1e293b');
      y += 6;
    } else if (tag === 'li') {
      drawTextLines(`• ${el.textContent || ''}`, 23, false, '#1e293b', 20);
    } else if (tag === 'hr') {
      ensureSpace(18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(margin, y + 6, contentW, 2);
      y += 18;
    } else if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      for (const tr of rows) {
        const cells = Array.from(tr.querySelectorAll('th,td')).map((c) => (c.textContent || '').trim());
        const isHeader = Boolean(tr.querySelector('th'));
        ensureSpace(36);
        ctx.fillStyle = isHeader ? '#f1f5f9' : '#ffffff';
        ctx.fillRect(margin, y, contentW, 34);
        ctx.strokeStyle = '#cbd5e1';
        ctx.strokeRect(margin, y, contentW, 34);
        const colW = contentW / Math.max(1, cells.length);
        ctx.fillStyle = '#0f172a';
        ctx.font = `${isHeader ? '700' : '400'} 19px "Plus Jakarta Sans", sans-serif`;
        cells.forEach((cellText, idx) => {
          ctx.fillText(cellText, margin + idx * colW + 8, y + 23, colW - 14);
        });
        y += 34;
      }
      y += 12;
    } else if (tag === 'pre' || tag === 'blockquote') {
      const raw = (el.textContent || '').trim();
      for (const line of raw.split(/\r?\n/)) {
        drawTextLines(line, 21, false, '#334155', 22);
      }
      y += 8;
    } else if (tag === 'p') {
      drawTextLines(el.textContent || '', 23, false, '#1e293b');
      y += 10;
    } else {
      const childEls = Array.from(el.children);
      if (childEls.length > 0) {
        childEls.forEach(walk);
      } else {
        drawTextLines(el.textContent || '', 23, false, '#1e293b');
      }
    }
  };

  if (root.children.length > 0) {
    Array.from(root.children).forEach(walk);
  } else {
    drawTextLines(root.textContent || '', 23, false, '#1e293b');
  }

  return canvases;
}

/**
 * Trace raster PNG pixels into compact run-length horizontal SVG <path> elements.
 * Automatically downscales oversized images cleanly to keep SVG fast & lightweight.
 */
export function traceCanvasToSvg(canvas: HTMLCanvasElement): { svg: string; width: number; height: number; downscaled: boolean } {
  const maxDim = 180;
  let workCanvas = canvas;
  let downscaled = false;
  if (canvas.width > maxDim || canvas.height > maxDim) {
    downscaled = true;
    const sc = Math.min(maxDim / canvas.width, maxDim / canvas.height);
    const w = Math.max(1, Math.round(canvas.width * sc));
    const h = Math.max(1, Math.round(canvas.height * sc));
    workCanvas = document.createElement('canvas');
    workCanvas.width = w;
    workCanvas.height = h;
    const wCtx = workCanvas.getContext('2d')!;
    wCtx.imageSmoothingEnabled = false;
    wCtx.drawImage(canvas, 0, 0, w, h);
  }

  const w = workCanvas.width;
  const h = workCanvas.height;
  const ctx = workCanvas.getContext('2d')!;
  const data = ctx.getImageData(0, 0, w, h).data;

  // Group horizontal same-color runs per quantized hex color
  const pathsByColor = new Map<string, string[]>();
  const quantize = (r: number, g: number, b: number) => {
    const q = (v: number) => Math.min(255, Math.round(v / 16) * 16);
    const hex = (v: number) => q(v).toString(16).padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  };

  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 32) {
        x++;
        continue;
      }
      const col = quantize(data[idx], data[idx + 1], data[idx + 2]);
      let runEnd = x + 1;
      while (runEnd < w) {
        const nIdx = (y * w + runEnd) * 4;
        if (data[nIdx + 3] < 32) break;
        const nCol = quantize(data[nIdx], data[nIdx + 1], data[nIdx + 2]);
        if (nCol !== col) break;
        runEnd++;
      }
      const len = runEnd - x;
      const seg = `M${x},${y}h${len}v1h-${len}z`;
      const arr = pathsByColor.get(col);
      if (arr) arr.push(seg);
      else pathsByColor.set(col, [seg]);
      x = runEnd;
    }
  }

  const pathElements = Array.from(pathsByColor.entries())
    .map(([fill, segs]) => `  <path fill="${fill}" d="${segs.join('')}" />`)
    .join('\n');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges">\n${pathElements}\n</svg>`;
  return { svg, width: w, height: h, downscaled };
}
