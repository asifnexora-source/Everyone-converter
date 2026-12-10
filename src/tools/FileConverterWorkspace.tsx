import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, Download, Info, Loader2, RotateCcw, ShieldCheck } from 'lucide-react';
import { FileDropZone } from '../components/FileDropZone';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode } from '../context/WorkspaceModeContext';
import { downloadBlob, isWinAnsiSafe } from '../utils/documentPdfExport';
import {
  detectFileSignature,
  FileSignatureResult,
  formatHtmlString,
  formatXmlString,
  jsonToXml,
  parseCsvRows,
  renderSanitizedHtmlToCanvases,
  renderSanitizedHtmlToPdfBlob,
  rowsToDelimited,
  traceCanvasToSvg,
  xmlToJson,
} from '../utils/fileConversionHelpers';

interface FileConverterWorkspaceProps {
  slug: string;
}

function formatBytesHuman(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function computeSha256(buf: ArrayBuffer): Promise<string> {
  if (!crypto?.subtle) return 'Unavailable in non-secure context';
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const FileConverterWorkspace: React.FC<FileConverterWorkspaceProps> = ({ slug }) => {
  const { t, recordToolUsage } = useApp();
  const { mode: workspaceMode } = useWorkspaceMode();
  const [files, setFiles] = useState<File[]>([]);
  const [textInput, setTextInput] = useState('');
  const [textOutput, setTextOutput] = useState('');
  const [sanitizedPreviewHtml, setSanitizedPreviewHtml] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [formatterMode, setFormatterMode] = useState<'beautify' | 'minify'>('beautify');
  const [htmlImageFmt, setHtmlImageFmt] = useState<'png' | 'jpg'>('png');

  // Output blobs
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [binaryBlob, setBinaryBlob] = useState<{ blob: Blob; filename: string; label: string } | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Page & SVG options
  const [pdfPageSize, setPdfPageSize] = useState<'a4' | 'letter'>('a4');
  const [pdfFontSize, setPdfFontSize] = useState(11);
  const [svgScale, setSvgScale] = useState(2);
  const [jpgBgColor, setJpgBgColor] = useState('#ffffff');

  // ZIP options
  const [zipFilename, setZipFilename] = useState('bundle');
  const [zipLevel, setZipLevel] = useState(6);
  const [extractedEntries, setExtractedEntries] = useState<
    Array<{ name: string; unsafePath: boolean; size: number; getBlob: () => Promise<Blob> }>
  >([]);

  // Spreadsheet options
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [workbookRef, setWorkbookRef] = useState<unknown>(null);

  // Text-file options
  const [lineEnding, setLineEnding] = useState<'lf' | 'crlf'>('lf');
  const [includeBom, setIncludeBom] = useState(false);
  const [textOutExt, setTextOutExt] = useState<'txt' | 'md' | 'csv' | 'tsv'>('txt');

  // File Inspection results
  const [fileInspectRows, setFileInspectRows] = useState<
    Array<{
      name: string;
      size: number;
      type: string;
      lastModified: string;
      sha256?: string;
      sig?: FileSignatureResult;
    }>
  >([]);

  useEffect(() => {
    return () => {
      if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    };
  }, [previewImageUrl]);

  useEffect(() => {
    setFiles([]);
    setTextOutput('');
    setSanitizedPreviewHtml('');
    setError(null);
    setNotice(null);
    setPdfBlob(null);
    setBinaryBlob(null);
    setPreviewImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setExtractedEntries([]);
    setSheetNames([]);
    setSelectedSheet('');
    setWorkbookRef(null);
    setFileInspectRows([]);

    if (slug === 'csv-to-json' || slug === 'csv-to-xlsx') {
      setTextInput('name,role,city\nAmina,Designer,Dhaka\nRohan,Engineer,Chattogram');
    } else if (slug === 'json-to-csv' || slug === 'json-to-xml') {
      setTextInput('[\n  { "name": "Amina", "role": "Designer", "city": "Dhaka" },\n  { "name": "Rohan", "role": "Engineer", "city": "Chattogram" }\n]');
    } else if (slug === 'xml-to-json' || slug === 'xml-formatter') {
      setTextInput('<catalog><product id="101"><name>Notebook</name><price>12.50</price></product></catalog>');
    } else if (slug === 'json-formatter') {
      setTextInput('{"platform":"Everything Converter","privacy":"browser-local","phase":3}');
    } else if (slug === 'html-formatter' || slug === 'html-to-pdf' || slug === 'html-to-image') {
      setTextInput('<h1>Everything Converter</h1>\n<p>Sanitized HTML rendered cleanly without executing embedded scripts.</p>');
    } else if (slug === 'markdown-to-html' || slug === 'markdown-to-pdf') {
      setTextInput('# Release Summary\n\nEverything Converter runs **100% in your browser**.\n\n- Zero server file uploads\n- Sanitized preview\n- Instant download');
    } else if (slug === 'svg-to-png' || slug === 'svg-to-jpg') {
      setTextInput('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240"><rect width="120" height="120" rx="20" fill="#2563eb"/><circle cx="60" cy="60" r="32" fill="#ffffff"/></svg>');
    } else if (slug === 'txt-to-pdf' || slug === 'txt-to-docx' || slug === 'text-file-converter') {
      setTextInput('Everything Converter Document\n\nPaste or upload plain text to convert it cleanly inside your browser.');
    } else if (slug === 'base64-encoder' || slug === 'url-encoder') {
      setTextInput('Everything Converter · বাংলা টেক্সট & Symbols');
    } else if (slug === 'base64-decoder') {
      setTextInput('RXZlcnl0aGluZyBDb252ZXJ0ZXI=');
    } else if (slug === 'url-decoder') {
      setTextInput('Everything%20Converter%20%C2%B7%20%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE');
    } else {
      setTextInput('');
    }
  }, [slug]);

  const handleFileUpload = async (next: File[]) => {
    setFiles(next);
    setError(null);
    setNotice(null);
    setPdfBlob(null);
    setBinaryBlob(null);
    setExtractedEntries([]);
    setFileInspectRows([]);

    if (next.length === 0) return;
    const f = next[0];

    if (slug === 'file-information-viewer' || slug === 'file-size-checker' || slug === 'file-extension-identifier') {
      setProcessing(true);
      try {
        const rows = await Promise.all(
          next.map(async (item) => {
            const buf = await item.arrayBuffer();
            const bytes = new Uint8Array(buf);
            const sig = detectFileSignature(bytes, item.name);
            const sha256 = slug === 'file-information-viewer' ? await computeSha256(buf) : undefined;
            return {
              name: item.name,
              size: item.size,
              type: item.type || 'unknown/not declared',
              lastModified: new Date(item.lastModified).toISOString(),
              sha256,
              sig,
            };
          }),
        );
        setFileInspectRows(rows);
        void recordToolUsage(slug, `Inspected ${next.length} file(s)`);
      } finally {
        setProcessing(false);
      }
      return;
    }

    if (slug === 'zip-extractor') {
      try {
        setProcessing(true);
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(await f.arrayBuffer());
        const entries: Array<{ name: string; unsafePath: boolean; size: number; getBlob: () => Promise<Blob> }> = [];
        zip.forEach((relPath, entry) => {
          if (!entry.dir) {
            const unsafePath = relPath.includes('..') || relPath.startsWith('/');
            entries.push({
              name: relPath,
              unsafePath,
              size: (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize || 0,
              getBlob: () => entry.async('blob'),
            });
          }
        });
        setExtractedEntries(entries);
        void recordToolUsage(slug, `Opened ${f.name} (${entries.length} files)`);
      } catch {
        setError(t('corruptedFileError'));
      } finally {
        setProcessing(false);
      }
      return;
    }

    if (slug === 'xlsx-to-csv') {
      try {
        setProcessing(true);
        const XLSX = await import('xlsx');
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
        if (!wb.SheetNames.length) throw new Error('Workbook contains no sheets.');
        setWorkbookRef(wb);
        setSheetNames(wb.SheetNames);
        const first = wb.SheetNames[0];
        setSelectedSheet(first);
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[first], { blankrows: true });
        setTextOutput(csv);
        setNotice('Note: Formula cells export their evaluated values. Excel formatting, styles, and charts are not preserved in CSV.');
        void recordToolUsage(slug, `Converted ${f.name} sheet "${first}"`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse XLSX spreadsheet.');
      } finally {
        setProcessing(false);
      }
      return;
    }

    if (slug === 'docx-to-pdf') {
      setNotice('DOCX loaded. Click Process / Convert to render sanitized document pages into PDF.');
      return;
    }

    if (slug === 'png-to-svg') {
      if (!f.type.startsWith('image/')) {
        setError('Please upload a PNG or image file.');
        return;
      }
      setNotice('Image loaded. Click Convert to SVG to generate traced vector paths.');
      return;
    }

    if (slug === 'base64-encoder') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setTextOutput(reader.result);
          void recordToolUsage(slug, `Encoded ${f.name}`);
        }
      };
      reader.readAsDataURL(f);
      return;
    }

    if (slug !== 'zip-creator' && slug !== 'multiple-files-to-zip') {
      const text = await f.text();
      setTextInput(text);
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    setSelectedSheet(sheetName);
    if (!workbookRef) return;
    const XLSX = await import('xlsx');
    const wb = workbookRef as { Sheets: Record<string, unknown> };
    const sheet = wb.Sheets[sheetName];
    if (sheet) {
      setTextOutput(XLSX.utils.sheet_to_csv(sheet as never, { blankrows: true }));
    }
  };

  const handleRun = async (mode?: string, runOptions?: { silent?: boolean }) => {
    setError(null);
    setNotice(null);
    if (!runOptions?.silent) {
      setPdfBlob(null);
      setBinaryBlob(null);
    }
    setProcessing(true);

    try {
      if (slug === 'csv-to-json') {
        const rows = parseCsvRows(textInput);
        if (rows.length < 2) throw new Error('CSV must include a header row and at least one data row.');
        const headers = rows[0];
        const jsonArr = rows.slice(1).map((r) => {
          const obj: Record<string, string> = {};
          headers.forEach((h, idx) => {
            obj[h.trim() || `col_${idx + 1}`] = r[idx] ?? '';
          });
          return obj;
        });
        setTextOutput(JSON.stringify(jsonArr, null, 2));
      } else if (slug === 'json-to-csv') {
        const parsed = JSON.parse(textInput) as unknown;
        if (!Array.isArray(parsed) || parsed.length === 0 || typeof parsed[0] !== 'object') {
          throw new Error('JSON must be a non-empty array of objects.');
        }
        const keys = Array.from(
          new Set(parsed.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row as Record<string, unknown>) : []))),
        );
        const rows: string[][] = [keys];
        for (const item of parsed) {
          const rec = item as Record<string, unknown>;
          rows.push(keys.map((k) => (rec[k] === null || rec[k] === undefined ? '' : typeof rec[k] === 'object' ? JSON.stringify(rec[k]) : String(rec[k]))));
        }
        setTextOutput(rowsToDelimited(rows, ','));
      } else if (slug === 'json-to-xml') {
        const parsed = JSON.parse(textInput);
        setTextOutput(`<?xml version="1.0" encoding="UTF-8"?>\n${jsonToXml(parsed, 'root', 0)}`);
      } else if (slug === 'xml-to-json') {
        setTextOutput(xmlToJson(textInput));
      } else if (slug === 'xml-formatter') {
        setTextOutput(formatXmlString(textInput, mode === 'minify'));
      } else if (slug === 'csv-to-xlsx') {
        const rows = parseCsvRows(textInput);
        if (rows.length === 0) throw new Error('Enter or upload CSV rows first.');
        const XLSX = await import('xlsx');
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
        const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
        setBinaryBlob({
          blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
          filename: 'converted-sheet.xlsx',
          label: 'Download XLSX',
        });
      } else if (slug === 'xlsx-to-csv') {
        if (files.length === 0) throw new Error('Upload an .xlsx or .xls file above.');
      } else if (slug === 'json-formatter') {
        const parsed = JSON.parse(textInput);
        setTextOutput(mode === 'minify' ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2));
      } else if (slug === 'html-formatter') {
        setTextOutput(
          mode === 'minify'
            ? textInput.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim()
            : formatHtmlString(textInput),
        );
      } else if (slug === 'markdown-to-html' || slug === 'markdown-to-pdf') {
        const [{ marked }, DOMPurifyMod] = await Promise.all([import('marked'), import('dompurify')]);
        const DOMPurify = DOMPurifyMod.default;
        const rawHtml = await marked.parse(textInput, { async: true });
        const cleanHtml = DOMPurify.sanitize(rawHtml);
        setSanitizedPreviewHtml(cleanHtml);
        if (slug === 'markdown-to-html') {
          setTextOutput(cleanHtml);
        } else {
          setPdfBlob(await renderSanitizedHtmlToPdfBlob(cleanHtml, pdfPageSize));
        }
      } else if (slug === 'html-to-pdf' || slug === 'html-to-image') {
        const DOMPurify = (await import('dompurify')).default;
        const cleanHtml = DOMPurify.sanitize(textInput);
        setSanitizedPreviewHtml(cleanHtml);
        if (slug === 'html-to-pdf') {
          setPdfBlob(await renderSanitizedHtmlToPdfBlob(cleanHtml, pdfPageSize));
        } else {
          const canvases = renderSanitizedHtmlToCanvases(cleanHtml, pdfPageSize);
          const first = canvases[0];
          const fmt = mode === 'jpg' ? 'image/jpeg' : 'image/png';
          const blob = await new Promise<Blob | null>((r) => first.toBlob(r, fmt, 0.94));
          if (blob) {
            const url = URL.createObjectURL(blob);
            setPreviewImageUrl(url);
            setBinaryBlob({ blob, filename: `html-export.${mode === 'jpg' ? 'jpg' : 'png'}`, label: `Download ${mode === 'jpg' ? 'JPG' : 'PNG'}` });
          }
        }
      } else if (slug === 'docx-to-pdf') {
        if (files.length === 0) throw new Error('Upload a .docx Word file first.');
        const [{ default: mammoth }, DOMPurifyMod] = await Promise.all([import('mammoth'), import('dompurify')]);
        const result = await mammoth.convertToHtml({ arrayBuffer: await files[0].arrayBuffer() });
        const cleanHtml = DOMPurifyMod.default.sanitize(result.value || '<p>(Empty document)</p>');
        setSanitizedPreviewHtml(cleanHtml);
        setPdfBlob(await renderSanitizedHtmlToPdfBlob(cleanHtml, pdfPageSize));
        setNotice('Text, headings, lists, and simple tables extracted cleanly. Complex floating shapes or headers may simplify into document flow.');
      } else if (slug === 'txt-to-docx') {
        if (!textInput.trim()) throw new Error('Enter or upload plain text first.');
        const { Document, Packer, Paragraph, TextRun } = await import('docx');
        const paragraphs = textInput.split(/\r?\n/).map(
          (line) =>
            new Paragraph({
              children: [new TextRun({ text: line, size: 22 })],
            }),
        );
        const doc = new Document({ sections: [{ children: paragraphs }] });
        const blob = await Packer.toBlob(doc);
        setBinaryBlob({ blob, filename: 'document.docx', label: 'Download DOCX' });
      } else if (slug === 'txt-to-pdf') {
        if (!textInput.trim()) throw new Error('Enter or upload text to convert.');
        if (isWinAnsiSafe(textInput)) {
          const { PDFDocument, StandardFonts, rgb } = await import('@cantoo/pdf-lib');
          const doc = await PDFDocument.create();
          const font = await doc.embedFont(StandardFonts.Helvetica);
          const pageW = pdfPageSize === 'a4' ? 595.28 : 612;
          const pageH = pdfPageSize === 'a4' ? 841.89 : 792;
          const margin = 48;
          const maxW = pageW - margin * 2;
          const lineH = pdfFontSize * 1.45;
          const wrapped: string[] = [];
          for (const rawLine of textInput.split(/\r?\n/)) {
            if (!rawLine) {
              wrapped.push('');
              continue;
            }
            let current = '';
            for (const word of rawLine.split(' ')) {
              const cand = current ? `${current} ${word}` : word;
              if (font.widthOfTextAtSize(cand, pdfFontSize) > maxW && current) {
                wrapped.push(current);
                current = word;
              } else current = cand;
            }
            if (current) wrapped.push(current);
          }
          let page = doc.addPage([pageW, pageH]);
          let y = pageH - margin;
          for (const line of wrapped) {
            if (y < margin + lineH) {
              page = doc.addPage([pageW, pageH]);
              y = pageH - margin;
            }
            if (line) page.drawText(line, { x: margin, y, size: pdfFontSize, font, color: rgb(0.1, 0.12, 0.16) });
            y -= lineH;
          }
          const bytes = await doc.save();
          setPdfBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
        } else {
          // Unicode / Bengali safe canvas pagination fallback
          const esc = textInput.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const html = esc
            .split(/\r?\n/)
            .map((l) => `<p>${l || '&nbsp;'}</p>`)
            .join('');
          setPdfBlob(await renderSanitizedHtmlToPdfBlob(html, pdfPageSize));
          setNotice('Unicode / Bengali characters detected: rendered via high-DPI Unicode PDF engine.');
        }
      } else if (slug === 'svg-to-png' || slug === 'svg-to-jpg') {
        if (!textInput.trim()) throw new Error('Paste or upload valid SVG markup.');
        const DOMPurify = (await import('dompurify')).default;
        const cleanSvg = DOMPurify.sanitize(textInput, { USE_PROFILES: { svg: true } });
        const svgBlob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Could not parse SVG markup. Ensure valid width/viewBox.'));
            el.src = url;
          });
          const w = Math.max(64, Math.round((img.width || 512) * svgScale));
          const h = Math.max(64, Math.round((img.height || 512) * svgScale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d')!;
          if (slug === 'svg-to-jpg') {
            ctx.fillStyle = jpgBgColor;
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          const mime = slug === 'svg-to-jpg' ? 'image/jpeg' : 'image/png';
          const outBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, 0.94));
          if (outBlob) {
            setPreviewImageUrl(URL.createObjectURL(outBlob));
            setBinaryBlob({
              blob: outBlob,
              filename: slug === 'svg-to-jpg' ? 'vector.jpg' : 'vector.png',
              label: slug === 'svg-to-jpg' ? 'Download JPG' : 'Download PNG',
            });
          }
        } finally {
          URL.revokeObjectURL(url);
        }
      } else if (slug === 'png-to-svg') {
        if (files.length === 0) throw new Error('Upload a PNG or image file first.');
        const objUrl = URL.createObjectURL(files[0]);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Invalid image file.'));
            el.src = objUrl;
          });
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d')!.drawImage(img, 0, 0);
          const traced = traceCanvasToSvg(c);
          setTextOutput(traced.svg);
          setNotice(
            `Generated SVG (${traced.width}×${traced.height} trace grid). Run-length vector tracing works best for flat icons and logos; complex photographs produce stylized pixel paths.`,
          );
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      } else if (slug === 'base64-encoder') {
        const bytes = new TextEncoder().encode(textInput);
        let bin = '';
        bytes.forEach((b) => (bin += String.fromCharCode(b)));
        setTextOutput(btoa(bin));
      } else if (slug === 'base64-decoder') {
        const cleaned = textInput.trim();
        let mime = 'application/octet-stream';
        let b64 = cleaned;
        const m = cleaned.match(/^data:([^;]+);base64,(.+)$/);
        if (m) {
          mime = m[1];
          b64 = m[2];
        }
        const binStr = atob(b64.replace(/\s+/g, ''));
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        setBinaryBlob({ blob: new Blob([bytes], { type: mime }), filename: 'decoded-output.bin', label: 'Download Decoded File' });
        try {
          setTextOutput(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        } catch {
          setTextOutput(`[Binary payload: ${bytes.length} bytes — use Download Decoded File]`);
        }
      } else if (slug === 'url-encoder') {
        setTextOutput(encodeURIComponent(textInput));
      } else if (slug === 'url-decoder') {
        setTextOutput(decodeURIComponent(textInput));
      } else if (slug === 'text-file-converter') {
        let content = textInput;
        if (textOutExt === 'tsv' && content.includes(',')) {
          content = rowsToDelimited(parseCsvRows(content), '\t');
        } else if (textOutExt === 'csv' && content.includes('\t')) {
          const rows = content.split(/\r?\n/).map((l) => l.split('\t'));
          content = rowsToDelimited(rows, ',');
        }
        content = content.replace(/\r\n|\r|\n/g, lineEnding === 'crlf' ? '\r\n' : '\n');
        setTextOutput(content);
        const prefix = includeBom ? '\uFEFF' : '';
        setBinaryBlob({
          blob: new Blob([prefix + content], { type: 'text/plain;charset=utf-8' }),
          filename: `converted.${textOutExt}`,
          label: `Download .${textOutExt.toUpperCase()}`,
        });
      } else if (slug === 'zip-creator' || slug === 'multiple-files-to-zip') {
        if (files.length === 0) throw new Error(t('noFileError'));
        const JSZip = (await import('jszip')).default;
        const zip = new JSZip();
        for (const f of files) {
          zip.file(f.name, await f.arrayBuffer());
        }
        const blob = await zip.generateAsync({
          type: 'blob',
          compression: zipLevel === 0 ? 'STORE' : 'DEFLATE',
          compressionOptions: { level: Math.max(1, Math.min(9, zipLevel || 6)) },
        });
        const cleanName = (zipFilename.trim() || 'archive').replace(/[^a-zA-Z0-9_-]/g, '_');
        setBinaryBlob({ blob, filename: `${cleanName}.zip`, label: `Download ZIP (${formatBytesHuman(blob.size)})` });
      }

      if (!runOptions?.silent) {
        void recordToolUsage(slug, 'Converted file/data');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('genericError'));
    } finally {
      setProcessing(false);
    }
  };

  // Real-time debounced Live Preview for deterministic file converters
  useEffect(() => {
    if (workspaceMode !== 'live') return;
    const manualOrHandledImmediately = new Set([
      'zip-creator',
      'zip-extractor',
      'multiple-files-to-zip',
      'file-information-viewer',
      'file-size-checker',
      'file-extension-identifier',
      'xlsx-to-csv',
    ]);
    if (manualOrHandledImmediately.has(slug)) return;
    if ((slug === 'docx-to-pdf' || slug === 'png-to-svg') && files.length === 0) return;
    if (slug !== 'docx-to-pdf' && slug !== 'png-to-svg' && !textInput.trim()) return;

    const timer = window.setTimeout(() => {
      const modeArg =
        slug === 'json-formatter' || slug === 'html-formatter' || slug === 'xml-formatter'
          ? formatterMode
          : slug === 'html-to-image'
          ? htmlImageFmt
          : undefined;
      void handleRun(modeArg, { silent: true });
    }, 240);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspaceMode,
    slug,
    files,
    textInput,
    formatterMode,
    htmlImageFmt,
    pdfPageSize,
    pdfFontSize,
    svgScale,
    jpgBgColor,
    lineEnding,
    includeBom,
    textOutExt,
  ]);

  // Dedicated File Inspector Views
  if (slug === 'file-information-viewer' || slug === 'file-size-checker' || slug === 'file-extension-identifier') {
    return (
      <div className="space-y-5">
        <FileDropZone
          accept="*/*"
          multiple={slug === 'file-size-checker' || slug === 'file-information-viewer'}
          files={files}
          onFilesChange={(next) => void handleFileUpload(next)}
          label="Drop one or more files to inspect locally (zero upload)"
        />
        {fileInspectRows.length > 0 && (
          <div className="space-y-3">
            {fileInspectRows.map((row, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">{row.name}</span>
                  <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                    {row.size.toLocaleString()} bytes ({formatBytesHuman(row.size)})
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                  <div>Declared MIME: <span className="font-mono">{row.type}</span></div>
                  <div>Modified: <span className="font-mono">{row.lastModified}</span></div>
                  {row.sig && (
                    <>
                      <div>
                        Detected Signature: <strong>{row.sig.detectedFormat}</strong> ({row.sig.extensionMatches ? 'Extension matches' : 'Extension mismatch!'})
                      </div>
                      <div>Magic Bytes: <span className="font-mono">{row.sig.magicHex}</span></div>
                    </>
                  )}
                </div>
                {row.sha256 && (
                  <div className="pt-1 font-mono text-[11px] break-all text-slate-500">
                    SHA-256: {row.sha256}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Dedicated ZIP View
  if (slug === 'zip-creator' || slug === 'zip-extractor' || slug === 'multiple-files-to-zip') {
    const totalInputBytes = files.reduce((s, f) => s + f.size, 0);
    return (
      <div className="space-y-6">
        <FileDropZone
          accept={slug === 'zip-extractor' ? '.zip,application/zip,application/x-zip-compressed' : '*/*'}
          multiple={slug !== 'zip-extractor'}
          files={files}
          onFilesChange={(next) => void handleFileUpload(next)}
        />

        {slug !== 'zip-extractor' && files.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Archive Filename (.zip)</label>
              <input
                type="text"
                value={zipFilename}
                onChange={(e) => setZipFilename(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Compression Level ({zipLevel === 0 ? 'Store' : zipLevel})</label>
              <input
                type="range"
                min={0}
                max={9}
                value={zipLevel}
                onChange={(e) => setZipLevel(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
            <div className="flex flex-col justify-center font-mono tabular-nums">
              <span>{files.length} file(s) selected</span>
              <span className="text-slate-500">Input total: {formatBytesHuman(totalInputBytes)}</span>
            </div>
          </div>
        )}

        {slug !== 'zip-extractor' && (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={processing || files.length === 0}
              onClick={() => void handleRun()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {processing && <Loader2 className="w-4 h-4 animate-spin" />}
              Create ZIP Archive
            </button>
            {binaryBlob && (
              <button
                type="button"
                onClick={() => downloadBlob(binaryBlob.blob, binaryBlob.filename)}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Download className="w-4 h-4" />
                {binaryBlob.label}
              </button>
            )}
          </div>
        )}

        {slug === 'zip-extractor' && extractedEntries.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Archive inspected safely in browser memory. Files are never executed automatically.</span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Entry Path</th>
                    <th className="px-4 py-2.5 font-medium">Size</th>
                    <th className="px-4 py-2.5 font-medium text-right">Extract</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {extractedEntries.map((entry) => (
                    <tr key={entry.name}>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {entry.name}
                        {entry.unsafePath && <span className="ml-2 text-red-600">(unsafe traversal path stripped)</span>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums">{formatBytesHuman(entry.size)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const safeName = entry.name.split(/[/\\]/).pop() || 'extracted-file';
                            void entry.getBlob().then((b) => downloadBlob(b, safeName));
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          <Download className="w-3 h-3" />
                          Save
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    );
  }

  const hideTextArea = slug === 'xlsx-to-csv' || slug === 'docx-to-pdf' || slug === 'png-to-svg';
  const isLiveMode = workspaceMode === 'live';

  const inputControlsSection = (
    <div className="space-y-5">
      <FileDropZone
        accept={
          slug === 'csv-to-json' || slug === 'csv-to-xlsx'
            ? '.csv,text/csv'
            : slug === 'json-to-csv' || slug === 'json-formatter' || slug === 'json-to-xml'
            ? '.json,application/json'
            : slug === 'xml-to-json' || slug === 'xml-formatter'
            ? '.xml,application/xml,text/xml'
            : slug === 'xlsx-to-csv'
            ? '.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : slug === 'docx-to-pdf'
            ? '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : slug === 'markdown-to-html' || slug === 'markdown-to-pdf'
            ? '.md,.markdown,text/markdown,text/plain'
            : slug === 'html-formatter' || slug === 'html-to-pdf' || slug === 'html-to-image'
            ? '.html,.htm,text/html'
            : slug === 'svg-to-png' || slug === 'svg-to-jpg'
            ? '.svg,image/svg+xml'
            : slug === 'png-to-svg'
            ? 'image/png,image/jpeg,image/webp'
            : slug === 'txt-to-pdf' || slug === 'txt-to-docx' || slug === 'text-file-converter'
            ? '.txt,.md,.csv,.tsv,text/plain'
            : '*/*'
        }
        files={files}
        onFilesChange={(next) => void handleFileUpload(next)}
        label={hideTextArea ? 'Drop your file here to convert' : 'Optional: drop a file to load its contents'}
      />

      {slug === 'xlsx-to-csv' && sheetNames.length > 0 && (
        <div className="max-w-xs">
          <label className="block text-xs font-medium mb-1">Select Workbook Sheet</label>
          <select
            value={selectedSheet}
            onChange={(e) => void handleSheetChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            {sheetNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}

      {(slug === 'txt-to-pdf' || slug === 'markdown-to-pdf' || slug === 'html-to-pdf' || slug === 'docx-to-pdf') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
          <div>
            <label className="block text-xs font-medium mb-1">Page Size</label>
            <select
              value={pdfPageSize}
              onChange={(e) => setPdfPageSize(e.target.value as 'a4' | 'letter')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">US Letter (8.5 × 11 in)</option>
            </select>
          </div>
          {slug === 'txt-to-pdf' && (
            <div>
              <label className="block text-xs font-medium mb-1">Font Size (pt)</label>
              <input
                type="number"
                min={8}
                max={24}
                value={pdfFontSize}
                onChange={(e) => setPdfFontSize(Math.max(8, Math.min(24, Number(e.target.value))))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          )}
        </div>
      )}

      {(slug === 'svg-to-png' || slug === 'svg-to-jpg') && (
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-xs font-medium mb-1">Render Scale</label>
            <select
              value={svgScale}
              onChange={(e) => setSvgScale(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value={1}>1x</option>
              <option value={2}>2x (Crisp)</option>
              <option value={4}>4x (Ultra HD)</option>
            </select>
          </div>
          {slug === 'svg-to-jpg' && (
            <div>
              <label className="block text-xs font-medium mb-1">Background Fill</label>
              <input
                type="color"
                value={jpgBgColor}
                onChange={(e) => setJpgBgColor(e.target.value)}
                className="w-10 h-9 rounded border-0 cursor-pointer"
              />
            </div>
          )}
        </div>
      )}

      {slug === 'text-file-converter' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
          <div>
            <label className="block text-xs font-medium mb-1">Target Extension</label>
            <select
              value={textOutExt}
              onChange={(e) => setTextOutExt(e.target.value as 'txt' | 'md' | 'csv' | 'tsv')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="txt">.TXT</option>
              <option value="md">.MD</option>
              <option value="csv">.CSV</option>
              <option value="tsv">.TSV</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Line Endings</label>
            <select
              value={lineEnding}
              onChange={(e) => setLineEnding(e.target.value as 'lf' | 'crlf')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="lf">Unix / macOS (LF)</option>
              <option value="crlf">Windows (CRLF)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs pt-5">
            <input type="checkbox" checked={includeBom} onChange={(e) => setIncludeBom(e.target.checked)} />
            Include UTF-8 BOM
          </label>
        </div>
      )}

      {!hideTextArea && (
        <div>
          <label className="block text-xs font-medium mb-1">Input</label>
          <textarea
            rows={isLiveMode ? 9 : 7}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm font-mono"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {slug === 'json-formatter' || slug === 'html-formatter' || slug === 'xml-formatter' ? (
          <>
            <button
              type="button"
              onClick={() => {
                setFormatterMode('beautify');
                void handleRun('beautify');
              }}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                formatterMode === 'beautify'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'border border-slate-300 dark:border-slate-700'
              }`}
            >
              Beautify / Format
            </button>
            <button
              type="button"
              onClick={() => {
                setFormatterMode('minify');
                void handleRun('minify');
              }}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                formatterMode === 'minify'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'border border-slate-300 dark:border-slate-700'
              }`}
            >
              Minify
            </button>
          </>
        ) : slug === 'html-to-image' ? (
          <>
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setHtmlImageFmt('png');
                void handleRun('png');
              }}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                htmlImageFmt === 'png'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'border border-slate-300 dark:border-slate-700'
              }`}
            >
              Render PNG
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setHtmlImageFmt('jpg');
                void handleRun('jpg');
              }}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                htmlImageFmt === 'jpg'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'border border-slate-300 dark:border-slate-700'
              }`}
            >
              Render JPG
            </button>
          </>
        ) : (
          slug !== 'xlsx-to-csv' && (
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleRun()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              {processing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('processBtn')}</span>
            </button>
          )
        )}

        {pdfBlob && (
          <button
            type="button"
            onClick={() => {
              downloadBlob(pdfBlob, `${slug}.pdf`);
              void recordToolUsage(slug, `Downloaded ${slug}.pdf`);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Download className="w-4 h-4" />
            Download PDF ({formatBytesHuman(pdfBlob.size)})
          </button>
        )}

        {binaryBlob && (
          <button
            type="button"
            onClick={() => {
              downloadBlob(binaryBlob.blob, binaryBlob.filename);
              void recordToolUsage(slug, `Downloaded ${binaryBlob.filename}`);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Download className="w-4 h-4" />
            {binaryBlob.label}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setFiles([]);
            setTextInput('');
            setTextOutput('');
            setSanitizedPreviewHtml('');
            setPdfBlob(null);
            setBinaryBlob(null);
            setNotice(null);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium"
        >
          <RotateCcw className="w-4 h-4" />
          Reset
        </button>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );

  const outputSection = (
    <div className="space-y-4">
      {previewImageUrl && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
          <div className="text-xs font-medium text-slate-500 mb-2">Rendered Image Preview</div>
          <img src={previewImageUrl} alt="Converted result" referrerPolicy="no-referrer" className="max-h-96 mx-auto border border-slate-200 bg-white" />
        </div>
      )}

      {sanitizedPreviewHtml && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900">
          <div className="text-xs font-semibold text-slate-500 mb-2">Sanitized Document Preview (Scripts Stripped)</div>
          <div
            className="prose prose-sm dark:prose-invert max-w-none text-sm leading-relaxed"
            dangerouslySetInnerHTML={{ __html: sanitizedPreviewHtml }}
          />
        </div>
      )}

      {textOutput && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Output ({formatBytesHuman(new TextEncoder().encode(textOutput).length)})</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(textOutput);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const ext =
                    slug === 'csv-to-json' || slug === 'json-formatter' || slug === 'xml-to-json'
                      ? 'json'
                      : slug === 'json-to-csv' || slug === 'xlsx-to-csv'
                      ? 'csv'
                      : slug === 'json-to-xml' || slug === 'xml-formatter'
                      ? 'xml'
                      : slug === 'png-to-svg'
                      ? 'svg'
                      : slug === 'html-formatter' || slug === 'markdown-to-html'
                      ? 'html'
                      : 'txt';
                  downloadBlob(new Blob([textOutput], { type: 'text/plain;charset=utf-8' }), `${slug}.${ext}`);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Save File
              </button>
            </div>
          </div>
          <textarea
            rows={isLiveMode ? 11 : 8}
            readOnly
            value={textOutput}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-sm font-mono"
          />
        </div>
      )}

      {isLiveMode && !previewImageUrl && !sanitizedPreviewHtml && !textOutput && (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {pdfBlob || binaryBlob ? 'Converted file ready to download' : 'Live Output Preview'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {pdfBlob
              ? `PDF ready (${formatBytesHuman(pdfBlob.size)}) — use the Download PDF button.`
              : binaryBlob
              ? `Archive/file ready (${formatBytesHuman(binaryBlob.blob.size)}) — click ${binaryBlob.label}.`
              : 'Type input or drop a file to preview the real converted output automatically.'}
          </p>
        </div>
      )}
    </div>
  );

  if (isLiveMode) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">{inputControlsSection}</div>
        <div className="lg:col-span-6 lg:sticky lg:top-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${processing ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
              {processing ? 'Converting live...' : 'Live Output'}
            </span>
          </div>
          {outputSection}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {inputControlsSection}
      {outputSection}
    </div>
  );
};
