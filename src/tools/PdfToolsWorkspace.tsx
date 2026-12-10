import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { FileDropZone } from '../components/FileDropZone';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode } from '../context/WorkspaceModeContext';
import { getPdfJs, renderPdfPageThumbnails } from '../lib/pdfSetup';

interface PdfToolsWorkspaceProps {
  slug: string;
}

interface OrganizerPageState {
  origIndex: number;
  rotateDeg: number;
  deleted: boolean;
  selected: boolean;
}

function parsePageRanges(input: string, maxPage: number): number[] {
  const result = new Set<number>();
  const parts = input
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-').map((s) => s.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= a) {
        for (let p = a; p <= Math.min(b, maxPage); p++) result.add(p - 1);
      }
    } else {
      const p = Number(part);
      if (Number.isInteger(p) && p >= 1 && p <= maxPage) result.add(p - 1);
    }
  }
  return Array.from(result).sort((x, y) => x - y);
}

function parseSplitRangeGroups(input: string, maxPage: number): number[][] {
  const groups = input
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);
  const out: number[][] = [];
  for (const g of groups) {
    const pages = parsePageRanges(g, maxPage);
    if (pages.length > 0) out.push(pages);
  }
  return out;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function formatSizeKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const PdfToolsWorkspace: React.FC<PdfToolsWorkspaceProps> = ({ slug }) => {
  const { t, recordToolUsage } = useApp();
  const { mode: workspaceMode } = useWorkspaceMode();
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Page preview / selection state
  const [pageCount, setPageCount] = useState(0);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [deletedIndices, setDeletedIndices] = useState<Set<number>>(new Set());
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [organizerPages, setOrganizerPages] = useState<OrganizerPageState[]>([]);

  // Output state
  const [outputPdfBlob, setOutputPdfBlob] = useState<Blob | null>(null);
  const [outputPdfName, setOutputPdfName] = useState<string>('output.pdf');
  const [outputPreviewThumbs, setOutputPreviewThumbs] = useState<string[]>([]);
  const [renderedImages, setRenderedImages] = useState<Array<{ name: string; url: string; blob: Blob }>>([]);
  const [extractedPagesText, setExtractedPagesText] = useState<Array<{ page: number; text: string }>>([]);
  const [copiedText, setCopiedText] = useState(false);

  const [metadataResult, setMetadataResult] = useState<{
    title: string;
    author: string;
    subject: string;
    creator: string;
    producer: string;
    creationDate: string;
    modificationDate: string;
    pageCount: number;
    pages: Array<{ index: number; widthPt: number; heightPt: number; widthMm: string; heightMm: string }>;
  } | null>(null);

  // Tool options
  const [rangeInput, setRangeInput] = useState('1-2');
  const [splitMode, setSplitMode] = useState<'all-pages' | 'ranges'>('all-pages');
  const [splitRangesInput, setSplitRangesInput] = useState('1-2, 3-4');
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [rotateScope, setRotateScope] = useState<'all' | 'selected'>('all');
  const [compressMode, setCompressMode] = useState<'lossless' | 'raster'>('lossless');
  const [compressQuality, setCompressQuality] = useState(70);
  const [renderScale, setRenderScale] = useState(2);

  // Watermark options
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.25);
  const [watermarkSize, setWatermarkSize] = useState(44);
  const [watermarkPosition, setWatermarkPosition] = useState<'center' | 'top' | 'bottom'>('center');
  const [watermarkAngle, setWatermarkAngle] = useState(35);

  // Page numbering options
  const [pageNumPosition, setPageNumPosition] = useState<
    'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right'
  >('bottom-center');
  const [pageNumStart, setPageNumStart] = useState(1);
  const [pageNumFormat, setPageNumFormat] = useState<'x-of-n' | 'page-x-of-n' | 'x-only'>('x-of-n');

  // Page size changer options
  const [targetPageSize, setTargetPageSize] = useState<'a4' | 'letter' | 'legal' | 'a3' | 'custom'>('a4');
  const [targetOrientation, setTargetOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [targetFitMode, setTargetFitMode] = useState<'fit' | 'center'>('fit');
  const [customPdfWmm, setCustomPdfWmm] = useState(210);
  const [customPdfHmm, setCustomPdfHmm] = useState(297);

  // Print N-up & Booklet options
  const [nupCount, setNupCount] = useState<2 | 4 | 6>(2);
  const [layoutSheetPaper, setLayoutSheetPaper] = useState<'a4' | 'letter'>('a4');
  const [layoutMarginMm, setLayoutMarginMm] = useState(8);
  const [layoutGapMm, setLayoutGapMm] = useState(4);
  const [layoutDrawBorders, setLayoutDrawBorders] = useState(true);

  // Password protect & removal options
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [authorizedConfirm, setAuthorizedConfirm] = useState(false);

  const isMultiFile = slug === 'pdf-merge';
  const needsThumbnails =
    slug === 'pdf-page-delete' ||
    slug === 'pdf-page-reorder' ||
    slug === 'pdf-page-extract' ||
    slug === 'pdf-split' ||
    slug === 'pdf-rotate' ||
    slug === 'pdf-page-organizer';

  useEffect(() => {
    setFiles([]);
    resetOutputs();
    setError(null);
    setPageCount(0);
    setThumbnails([]);
    setDeletedIndices(new Set());
    setSelectedIndices(new Set());
    setPageOrder([]);
    setOrganizerPages([]);
    setUserPassword('');
    setOwnerPassword('');
    setUnlockPassword('');
    setAuthorizedConfirm(false);
  }, [slug]);

  useEffect(() => {
    return () => {
      renderedImages.forEach((img) => URL.revokeObjectURL(img.url));
    };
  }, [renderedImages]);

  const resetOutputs = () => {
    setOutputPdfBlob(null);
    setOutputPreviewThumbs([]);
    renderedImages.forEach((img) => URL.revokeObjectURL(img.url));
    setRenderedImages([]);
    setExtractedPagesText([]);
    setMetadataResult(null);
    setProgressText('');
  };

  const generateOutputPdfPreview = async (blob: Blob) => {
    if (blob.type !== 'application/pdf') return;
    try {
      const f = new File([blob], 'preview.pdf', { type: 'application/pdf' });
      const res = await renderPdfPageThumbnails(f, 6, 0.32);
      setOutputPreviewThumbs(res.thumbnails);
    } catch {
      // ignore encrypted or non-previewable PDFs
    }
  };

  const handleFilesChange = async (next: File[]) => {
    setFiles(next);
    resetOutputs();
    setError(null);
    setThumbnails([]);
    setPageCount(0);
    setDeletedIndices(new Set());
    setSelectedIndices(new Set());
    setPageOrder([]);
    setOrganizerPages([]);

    if (next.length === 0) return;

    const first = next[0];
    if (needsThumbnails) {
      try {
        setProgressText('Rendering page thumbnails...');
        const res = await renderPdfPageThumbnails(first, 40, 0.35);
        setPageCount(res.pageCount);
        setThumbnails(res.thumbnails);
        setPageOrder(Array.from({ length: res.pageCount }, (_, i) => i));
        setOrganizerPages(
          Array.from({ length: res.pageCount }, (_, i) => ({
            origIndex: i,
            rotateDeg: 0,
            deleted: false,
            selected: false,
          })),
        );
        setRangeInput(res.pageCount > 1 ? `1-${Math.min(2, res.pageCount)}` : '1');
        setSplitRangesInput(
          res.pageCount >= 4 ? `1-2, 3-${res.pageCount}` : res.pageCount >= 2 ? `1, 2-${res.pageCount}` : '1',
        );
      } catch {
        setError(t('corruptedFileError'));
      } finally {
        setProgressText('');
      }
    } else if (slug === 'pdf-metadata') {
      try {
        const { PDFDocument } = await import('@cantoo/pdf-lib');
        const doc = await PDFDocument.load(await first.arrayBuffer(), { ignoreEncryption: true });
        const pages = doc.getPages().map((p, idx) => {
          const { width, height } = p.getSize();
          return {
            index: idx + 1,
            widthPt: Math.round(width),
            heightPt: Math.round(height),
            widthMm: ((width * 25.4) / 72).toFixed(1),
            heightMm: ((height * 25.4) / 72).toFixed(1),
          };
        });
        setMetadataResult({
          title: doc.getTitle() || '—',
          author: doc.getAuthor() || '—',
          subject: doc.getSubject() || '—',
          creator: doc.getCreator() || '—',
          producer: doc.getProducer() || '—',
          creationDate: doc.getCreationDate()?.toISOString() || '—',
          modificationDate: doc.getModificationDate()?.toISOString() || '—',
          pageCount: doc.getPageCount(),
          pages,
        });
        void recordToolUsage(slug, `Inspected ${first.name}`);
      } catch {
        setError(t('corruptedFileError'));
      }
    } else if (slug === 'pdf-booklet-maker' || slug === 'pdf-print-layout-maker' || slug === 'pdf-page-size-changer') {
      try {
        const { PDFDocument } = await import('@cantoo/pdf-lib');
        const doc = await PDFDocument.load(await first.arrayBuffer(), { ignoreEncryption: true });
        setPageCount(doc.getPageCount());
      } catch {
        setError(t('corruptedFileError'));
      }
    }
  };

  const moveOrder = (pos: number, dir: -1 | 1) => {
    const target = pos + dir;
    if (target < 0 || target >= pageOrder.length) return;
    const copy = [...pageOrder];
    [copy[pos], copy[target]] = [copy[target], copy[pos]];
    setPageOrder(copy);
  };

  const moveMergeFile = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= files.length) return;
    const copy = [...files];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setFiles(copy);
  };

  const moveOrganizerPage = (pos: number, dir: -1 | 1) => {
    const target = pos + dir;
    if (target < 0 || target >= organizerPages.length) return;
    const copy = [...organizerPages];
    [copy[pos], copy[target]] = [copy[target], copy[pos]];
    setOrganizerPages(copy);
  };

  const rotateOrganizerPage = (pos: number) => {
    setOrganizerPages((prev) =>
      prev.map((item, idx) => (idx === pos ? { ...item, rotateDeg: (item.rotateDeg + 90) % 360 } : item)),
    );
  };

  const toggleOrganizerDelete = (pos: number) => {
    setOrganizerPages((prev) =>
      prev.map((item, idx) => (idx === pos ? { ...item, deleted: !item.deleted } : item)),
    );
  };

  const toggleOrganizerSelect = (pos: number) => {
    setOrganizerPages((prev) =>
      prev.map((item, idx) => (idx === pos ? { ...item, selected: !item.selected } : item)),
    );
  };

  const runOrganizerExport = async (selectedOnly: boolean) => {
    if (files.length === 0) return;
    setError(null);
    resetOutputs();
    setProcessing(true);
    setProgressText('Building organized PDF...');
    try {
      const { PDFDocument, degrees } = await import('@cantoo/pdf-lib');
      const src = await PDFDocument.load(await files[0].arrayBuffer());
      const active = organizerPages.filter((p) => (selectedOnly ? p.selected && !p.deleted : !p.deleted));
      if (active.length === 0) {
        throw new Error(selectedOnly ? 'Select at least one page to extract.' : 'You must keep at least one page.');
      }

      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(
        src,
        active.map((p) => p.origIndex),
      );
      copied.forEach((page, i) => {
        const extraRot = active[i].rotateDeg;
        if (extraRot !== 0) {
          page.setRotation(degrees((page.getRotation().angle + extraRot) % 360));
        }
        outDoc.addPage(page);
      });

      const bytes = await outDoc.save();
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      const baseName = files[0].name.replace(/\.pdf$/i, '');
      setOutputPdfBlob(blob);
      setOutputPdfName(`${baseName}-${selectedOnly ? 'extracted' : 'organized'}.pdf`);
      await generateOutputPdfPreview(blob);
      void recordToolUsage(slug, `Organized ${files[0].name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('genericError'));
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const handleRun = async () => {
    if (files.length === 0) {
      setError(t('noFileError'));
      return;
    }
    if (slug === 'pdf-page-organizer') {
      await runOrganizerExport(false);
      return;
    }

    setError(null);
    resetOutputs();
    setProcessing(true);
    setProgressText(t('processing'));

    try {
      const { PDFDocument, StandardFonts, degrees, rgb } = await import('@cantoo/pdf-lib');
      const first = files[0];
      const baseName = first.name.replace(/\.pdf$/i, '');

      if (slug === 'pdf-merge') {
        if (files.length < 2) throw new Error('Please upload at least two PDF files to merge.');
        const merged = await PDFDocument.create();
        for (let i = 0; i < files.length; i++) {
          setProgressText(`Merging file ${i + 1} of ${files.length}...`);
          const src = await PDFDocument.load(await files[i].arrayBuffer());
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        const bytes = await merged.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-merged.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-split') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const total = src.getPageCount();
        if (splitMode === 'ranges') {
          const groups = parseSplitRangeGroups(splitRangesInput, total);
          if (groups.length === 0) {
            throw new Error(`Enter valid page ranges (e.g. 1-2, 3-${total}).`);
          }
          if (groups.length === 1) {
            const single = await PDFDocument.create();
            const copied = await single.copyPages(src, groups[0]);
            copied.forEach((p) => single.addPage(p));
            const bytes = await single.save();
            const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
            setOutputPdfBlob(blob);
            setOutputPdfName(`${baseName}-split-range.pdf`);
            await generateOutputPdfPreview(blob);
          } else {
            const JSZip = (await import('jszip')).default;
            const zip = new JSZip();
            for (let gIdx = 0; gIdx < groups.length; gIdx++) {
              setProgressText(`Creating split part ${gIdx + 1} of ${groups.length}...`);
              const part = await PDFDocument.create();
              const copied = await part.copyPages(src, groups[gIdx]);
              copied.forEach((p) => part.addPage(p));
              const bytes = await part.save();
              zip.file(`${baseName}-part-${gIdx + 1}.pdf`, new Uint8Array(bytes));
            }
            const zipBlob = await zip.generateAsync({ type: 'blob' });
            setOutputPdfBlob(zipBlob);
            setOutputPdfName(`${baseName}-split-ranges.zip`);
          }
        } else {
          const JSZip = (await import('jszip')).default;
          const zip = new JSZip();
          for (let i = 0; i < total; i++) {
            setProgressText(`Splitting page ${i + 1} of ${total}...`);
            const single = await PDFDocument.create();
            const [p] = await single.copyPages(src, [i]);
            single.addPage(p);
            const bytes = await single.save();
            zip.file(`${baseName}-page-${i + 1}.pdf`, new Uint8Array(bytes));
          }
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          setOutputPdfBlob(zipBlob);
          setOutputPdfName(`${baseName}-split-pages.zip`);
        }
      } else if (slug === 'pdf-compress') {
        if (compressMode === 'lossless') {
          const doc = await PDFDocument.load(await first.arrayBuffer());
          const bytes = await doc.save({ useObjectStreams: true });
          const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
          setOutputPdfBlob(blob);
          setOutputPdfName(`${baseName}-compressed.pdf`);
          await generateOutputPdfPreview(blob);
        } else {
          const pdfjs = await getPdfJs();
          const srcData = new Uint8Array(await first.arrayBuffer());
          const pdf = await pdfjs.getDocument({ data: srcData }).promise;
          const outDoc = await PDFDocument.create();
          for (let i = 1; i <= pdf.numPages; i++) {
            setProgressText(`Compressing page ${i} of ${pdf.numPages}...`);
            const page = await pdf.getPage(i);
            const vp = page.getViewport({ scale: 1.4 });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;
            await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
            const jpgBlob = await new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error('Canvas JPEG failed'))),
                'image/jpeg',
                compressQuality / 100,
              );
            });
            const jpgBytes = await jpgBlob.arrayBuffer();
            const embedded = await outDoc.embedJpg(jpgBytes);
            const origVp = page.getViewport({ scale: 1 });
            const newPage = outDoc.addPage([origVp.width, origVp.height]);
            newPage.drawImage(embedded, {
              x: 0,
              y: 0,
              width: origVp.width,
              height: origVp.height,
            });
          }
          const bytes = await outDoc.save({ useObjectStreams: true });
          const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
          setOutputPdfBlob(blob);
          setOutputPdfName(`${baseName}-compressed.pdf`);
          await generateOutputPdfPreview(blob);
        }
      } else if (slug === 'pdf-rotate') {
        const doc = await PDFDocument.load(await first.arrayBuffer());
        const pages = doc.getPages();
        if (rotateScope === 'selected' && selectedIndices.size === 0) {
          throw new Error('Select at least one page to rotate, or choose All Pages.');
        }
        pages.forEach((page, idx) => {
          if (rotateScope === 'all' || selectedIndices.has(idx)) {
            const cur = page.getRotation().angle;
            page.setRotation(degrees((cur + rotateAngle) % 360));
          }
        });
        const bytes = await doc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-rotated.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-page-delete') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const keepIndices = src.getPageIndices().filter((idx) => !deletedIndices.has(idx));
        if (keepIndices.length === 0) throw new Error('You must keep at least one page.');
        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, keepIndices);
        copied.forEach((p) => outDoc.addPage(p));
        const bytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-edited.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-page-reorder') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const indices = pageOrder.length === src.getPageCount() ? pageOrder : src.getPageIndices();
        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, indices);
        copied.forEach((p) => outDoc.addPage(p));
        const bytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-reordered.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-page-extract') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const indices =
          selectedIndices.size > 0
            ? Array.from(selectedIndices).sort((a, b) => a - b)
            : parsePageRanges(rangeInput, src.getPageCount());
        if (indices.length === 0) throw new Error('Select pages or enter valid page numbers (e.g., 1-3, 5).');
        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, indices);
        copied.forEach((p) => outDoc.addPage(p));
        const bytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-extracted.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-to-jpg' || slug === 'pdf-to-png' || slug === 'pdf-to-image') {
        const pdfjs = await getPdfJs();
        const srcData = new Uint8Array(await first.arrayBuffer());
        const pdf = await pdfjs.getDocument({ data: srcData }).promise;
        const mime = slug === 'pdf-to-png' ? 'image/png' : 'image/jpeg';
        const ext = slug === 'pdf-to-png' ? 'png' : 'jpg';
        const outList: Array<{ name: string; url: string; blob: Blob }> = [];

        for (let i = 1; i <= pdf.numPages; i++) {
          setProgressText(`Rendering page ${i} of ${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: renderScale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export failed'))), mime, 0.92);
          });
          outList.push({
            name: `${baseName}-page-${i}.${ext}`,
            url: URL.createObjectURL(blob),
            blob,
          });
        }
        setRenderedImages(outList);
      } else if (slug === 'pdf-watermark') {
        if (!watermarkText.trim()) throw new Error('Please enter watermark text.');
        const doc = await PDFDocument.load(await first.arrayBuffer());
        const font = await doc.embedFont(StandardFonts.HelveticaBold);
        doc.getPages().forEach((page) => {
          const { width, height } = page.getSize();
          const textW = font.widthOfTextAtSize(watermarkText, watermarkSize);
          const x = Math.max(20, (width - textW * Math.cos((watermarkAngle * Math.PI) / 180)) / 2);
          const y =
            watermarkPosition === 'top'
              ? height - Math.max(48, watermarkSize + 18)
              : watermarkPosition === 'bottom'
              ? Math.max(28, watermarkSize * 0.8)
              : height / 2;
          page.drawText(watermarkText, {
            x: watermarkPosition === 'center' ? x : Math.max(24, (width - textW) / 2),
            y,
            size: watermarkSize,
            font,
            color: rgb(0.45, 0.45, 0.5),
            opacity: watermarkOpacity,
            rotate: degrees(watermarkAngle),
          });
        });
        const bytes = await doc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-watermarked.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-page-number') {
        const doc = await PDFDocument.load(await first.arrayBuffer());
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const pages = doc.getPages();
        const totalDisplay = pageNumStart + pages.length - 1;
        pages.forEach((page, i) => {
          const { width, height } = page.getSize();
          const current = pageNumStart + i;
          const label =
            pageNumFormat === 'page-x-of-n'
              ? `Page ${current} of ${totalDisplay}`
              : pageNumFormat === 'x-only'
              ? `${current}`
              : `${current} / ${totalDisplay}`;
          const tw = font.widthOfTextAtSize(label, 10);
          const x =
            pageNumPosition === 'bottom-center' || pageNumPosition === 'top-center'
              ? (width - tw) / 2
              : pageNumPosition === 'bottom-left'
              ? 28
              : width - tw - 28;
          const y = pageNumPosition === 'top-right' || pageNumPosition === 'top-center' ? height - 24 : 20;
          page.drawText(label, {
            x,
            y,
            size: 10,
            font,
            color: rgb(0.25, 0.3, 0.38),
          });
        });
        const bytes = await doc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-numbered.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-text-extractor') {
        const pdfjs = await getPdfJs();
        const srcData = new Uint8Array(await first.arrayBuffer());
        const pdf = await pdfjs.getDocument({ data: srcData }).promise;
        const extracted: Array<{ page: number; text: string }> = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          setProgressText(`Extracting text from page ${i} of ${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const lines: string[] = [];
          let curLine = '';
          let lastY: number | null = null;
          for (const item of content.items) {
            if ('str' in item) {
              const y = Array.isArray(item.transform) ? item.transform[5] : null;
              if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
                if (curLine.trim()) lines.push(curLine.trim());
                curLine = item.str;
              } else {
                curLine += (curLine && !curLine.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
              }
              if (y !== null) lastY = y;
            }
          }
          if (curLine.trim()) lines.push(curLine.trim());
          extracted.push({ page: i, text: lines.join('\n') });
        }
        setExtractedPagesText(extracted);
      } else if (slug === 'pdf-page-size-changer') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const outDoc = await PDFDocument.create();
        const ptPerMm = 72 / 25.4;
        const sizeMap: Record<'a4' | 'letter' | 'legal' | 'a3', [number, number]> = {
          a4: [595.28, 841.89],
          letter: [612, 792],
          legal: [612, 1008],
          a3: [841.89, 1190.55],
        };
        const baseDims: [number, number] =
          targetPageSize === 'custom'
            ? [
                Math.max(40, Math.min(1200, customPdfWmm)) * ptPerMm,
                Math.max(40, Math.min(1600, customPdfHmm)) * ptPerMm,
              ]
            : sizeMap[targetPageSize];

        const srcPages = src.getPages();
        for (let i = 0; i < srcPages.length; i++) {
          setProgressText(`Resizing page ${i + 1} of ${srcPages.length}...`);
          const sp = srcPages[i];
          const { width: sw, height: sh } = sp.getSize();
          const wantLandscape =
            targetOrientation === 'landscape' || (targetOrientation === 'auto' && sw > sh);
          const pw = wantLandscape ? Math.max(...baseDims) : Math.min(...baseDims);
          const ph = wantLandscape ? Math.min(...baseDims) : Math.max(...baseDims);

          const embedded = await outDoc.embedPage(sp);
          const newPage = outDoc.addPage([pw, ph]);
          const scale = targetFitMode === 'fit' ? Math.min(pw / sw, ph / sh) : 1;
          const dw = sw * scale;
          const dh = sh * scale;
          newPage.drawPage(embedded, {
            x: (pw - dw) / 2,
            y: (ph - dh) / 2,
            width: dw,
            height: dh,
          });
        }
        const bytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-${targetPageSize}.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-print-layout-maker') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const outDoc = await PDFDocument.create();
        const ptPerMm = 72 / 25.4;
        const marginPt = layoutMarginMm * ptPerMm;
        const gapPt = layoutGapMm * ptPerMm;

        // A4 or Letter base
        const shortSide = layoutSheetPaper === 'letter' ? 612 : 595.28;
        const longSide = layoutSheetPaper === 'letter' ? 792 : 841.89;
        const cols = nupCount === 2 ? 2 : nupCount === 4 ? 2 : 3;
        const rows = nupCount === 2 ? 1 : 2;
        const sheetW = nupCount === 4 ? shortSide : longSide;
        const sheetH = nupCount === 4 ? longSide : shortSide;

        const cellW = (sheetW - marginPt * 2 - gapPt * (cols - 1)) / cols;
        const cellH = (sheetH - marginPt * 2 - gapPt * (rows - 1)) / rows;

        const srcPages = src.getPages();
        for (let i = 0; i < srcPages.length; i += nupCount) {
          setProgressText(`Composing N-up sheet ${Math.floor(i / nupCount) + 1}...`);
          const sheet = outDoc.addPage([sheetW, sheetH]);
          for (let slot = 0; slot < nupCount; slot++) {
            const spIdx = i + slot;
            if (spIdx >= srcPages.length) break;
            const sp = srcPages[spIdx];
            const { width: sw, height: sh } = sp.getSize();
            const embedded = await outDoc.embedPage(sp);
            const col = slot % cols;
            const row = Math.floor(slot / cols);
            const cellX = marginPt + col * (cellW + gapPt);
            const cellY = sheetH - marginPt - (row + 1) * cellH - row * gapPt;

            const scale = Math.min(cellW / sw, cellH / sh);
            const dw = sw * scale;
            const dh = sh * scale;
            sheet.drawPage(embedded, {
              x: cellX + (cellW - dw) / 2,
              y: cellY + (cellH - dh) / 2,
              width: dw,
              height: dh,
            });
            if (layoutDrawBorders) {
              sheet.drawRectangle({
                x: cellX,
                y: cellY,
                width: cellW,
                height: cellH,
                borderColor: rgb(0.8, 0.84, 0.89),
                borderWidth: 0.7,
              });
            }
          }
        }
        const bytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-${nupCount}up-print.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-booklet-maker') {
        const src = await PDFDocument.load(await first.arrayBuffer());
        const outDoc = await PDFDocument.create();
        const srcPages = src.getPages();
        const origCount = srcPages.length;
        const paddedTotal = Math.max(4, Math.ceil(origCount / 4) * 4);

        // Landscape A4 or Letter sheet for saddle-stitch 2-up spread
        const sheetW = layoutSheetPaper === 'letter' ? 792 : 841.89;
        const sheetH = layoutSheetPaper === 'letter' ? 612 : 595.28;
        const halfW = sheetW / 2;

        const drawSlot = async (
          sheet: ReturnType<typeof outDoc.addPage>,
          oneBasedPage: number,
          isRightHalf: boolean,
        ) => {
          if (oneBasedPage < 1 || oneBasedPage > origCount) return;
          const sp = srcPages[oneBasedPage - 1];
          const { width: sw, height: sh } = sp.getSize();
          const embedded = await outDoc.embedPage(sp);
          const pad = 12;
          const scale = Math.min((halfW - pad * 2) / sw, (sheetH - pad * 2) / sh);
          const dw = sw * scale;
          const dh = sh * scale;
          const originX = isRightHalf ? halfW : 0;
          sheet.drawPage(embedded, {
            x: originX + (halfW - dw) / 2,
            y: (sheetH - dh) / 2,
            width: dw,
            height: dh,
          });
        };

        const sheetsCount = paddedTotal / 4;
        for (let s = 0; s < sheetsCount; s++) {
          setProgressText(`Imposing booklet sheet ${s + 1} of ${sheetsCount}...`);
          // Front of folded sheet
          const frontLeft = paddedTotal - 2 * s;
          const frontRight = 2 * s + 1;
          const frontSheet = outDoc.addPage([sheetW, sheetH]);
          await drawSlot(frontSheet, frontLeft, false);
          await drawSlot(frontSheet, frontRight, true);

          // Back of folded sheet
          const backLeft = 2 * s + 2;
          const backRight = paddedTotal - 2 * s - 1;
          const backSheet = outDoc.addPage([sheetW, sheetH]);
          await drawSlot(backSheet, backLeft, false);
          await drawSlot(backSheet, backRight, true);
        }

        const bytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        setOutputPdfBlob(blob);
        setOutputPdfName(`${baseName}-booklet.pdf`);
        await generateOutputPdfPreview(blob);
      } else if (slug === 'pdf-protect') {
        if (!authorizedConfirm) {
          throw new Error('Please confirm you own or are authorized to protect this document.');
        }
        if (userPassword.length < 4) {
          throw new Error('Please enter a password of at least 4 characters.');
        }
        const doc = await PDFDocument.load(await first.arrayBuffer());
        await doc.encrypt({
          userPassword,
          ownerPassword: ownerPassword || userPassword,
          permissions: {
            printing: 'highResolution',
            modifying: false,
            copying: false,
            annotating: false,
          },
        });
        const bytes = await doc.save();
        setOutputPdfBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
        setOutputPdfName(`${baseName}-protected.pdf`);
      } else if (slug === 'pdf-password-removal') {
        if (!authorizedConfirm) {
          throw new Error('Please confirm you own or are authorized to unlock this PDF file.');
        }
        if (!unlockPassword) {
          throw new Error('Please enter the current PDF password to unlock the document.');
        }
        try {
          const doc = await PDFDocument.load(await first.arrayBuffer(), { password: unlockPassword });
          const bytes = await doc.save();
          const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
          setOutputPdfBlob(blob);
          setOutputPdfName(`${baseName}-unlocked.pdf`);
          await generateOutputPdfPreview(blob);
        } catch {
          throw new Error(
            'Incorrect password or unsupported encryption algorithm. Password removal requires the exact authorized password.',
          );
        }
      }

      void recordToolUsage(slug, `Processed ${first.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('genericError'));
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const downloadImagesZip = async () => {
    if (renderedImages.length === 0) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    renderedImages.forEach((img) => zip.file(img.name, img.blob));
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, `${files[0]?.name.replace(/\.pdf$/i, '') || 'pages'}-images.zip`);
  };

  const compressDeltaBanner = (() => {
    if (slug !== 'pdf-compress' || !outputPdfBlob || !files[0]) return null;
    const orig = files[0].size;
    const next = outputPdfBlob.size;
    const diff = next - orig;
    const pct = ((Math.abs(diff) / orig) * 100).toFixed(1);
    if (diff < 0) {
      return {
        reduced: true,
        msg: `Compressed successfully: reduced by ${pct}% (${formatSizeKb(orig)} → ${formatSizeKb(next)}).`,
      };
    }
    return {
      reduced: false,
      msg: `Output size did not decrease (${formatSizeKb(orig)} → ${formatSizeKb(next)}). Lossless optimization cannot shrink already compressed image streams—try Strong Image Compression with lower JPEG quality.`,
    };
  })();

  const combinedExtractedText = extractedPagesText
    .map((p) => `--- Page ${p.page} ---\n${p.text}`)
    .join('\n\n');

  const totalExtractedChars = extractedPagesText.reduce((acc, p) => acc + p.text.trim().length, 0);

  const isLiveSplit = workspaceMode === 'live' && slug !== 'pdf-metadata';

  const leftPanelContent = (
    <div className="space-y-6">
      <FileDropZone
        accept="application/pdf,.pdf"
        multiple={isMultiFile}
        files={files}
        onFilesChange={(next) => void handleFilesChange(next)}
      />

      {/* Merge File Order Controls */}
      {slug === 'pdf-merge' && files.length > 1 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Merge Order (top to bottom)
          </p>
          <div className="space-y-1.5">
            {files.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
              >
                <span className="truncate font-medium">
                  {idx + 1}. {f.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveMergeFile(idx, -1)}
                    className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === files.length - 1}
                    onClick={() => moveMergeFile(idx, 1)}
                    className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Visual PDF Page Organizer */}
      {slug === 'pdf-page-organizer' && organizerPages.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {pageCount} pages loaded · Rotate individual pages, reorder, mark deletions, or check pages to extract
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {organizerPages.some((p) => p.selected && !p.deleted) && (
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void runOrganizerExport(true)}
                  className="rounded-lg border border-blue-600 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                >
                  Extract Selected ({organizerPages.filter((p) => p.selected && !p.deleted).length})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setOrganizerPages(
                    Array.from({ length: pageCount }, (_, i) => ({
                      origIndex: i,
                      rotateDeg: 0,
                      deleted: false,
                      selected: false,
                    })),
                  )
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
              >
                Reset Page Edits
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
            {organizerPages.map((pg, pos) => (
              <div
                key={`${pg.origIndex}-${pos}`}
                className={`rounded-lg border p-2.5 transition-colors ${
                  pg.deleted
                    ? 'border-red-400 bg-red-50/70 dark:bg-red-950/30 opacity-60'
                    : pg.selected
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5 text-xs">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pg.selected}
                      onChange={() => toggleOrganizerSelect(pos)}
                    />
                    <span className="font-mono tabular-nums">P.{pg.origIndex + 1}</span>
                  </label>
                  {pg.rotateDeg !== 0 && (
                    <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                      +{pg.rotateDeg}°
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-center h-28 overflow-hidden rounded bg-slate-50 dark:bg-slate-950">
                  <img
                    src={thumbnails[pg.origIndex]}
                    alt={`Page ${pg.origIndex + 1}`}
                    style={{ transform: `rotate(${pg.rotateDeg}deg)` }}
                    className="max-h-26 w-auto object-contain transition-transform"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={pos === 0}
                      onClick={() => moveOrganizerPage(pos, -1)}
                      title="Move Left"
                      className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pos === organizerPages.length - 1}
                      onClick={() => moveOrganizerPage(pos, 1)}
                      title="Move Right"
                      className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotateOrganizerPage(pos)}
                      title="Rotate +90°"
                      className="rounded p-1 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleOrganizerDelete(pos)}
                      title={pg.deleted ? 'Restore page' : 'Delete page'}
                      className="rounded p-1 text-red-600 hover:bg-red-100 dark:hover:bg-red-950"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Page Thumbnails for Delete / Reorder / Rotate Selected / Extract */}
      {thumbnails.length > 0 &&
        (slug === 'pdf-page-delete' ||
          slug === 'pdf-page-reorder' ||
          slug === 'pdf-page-extract' ||
          (slug === 'pdf-rotate' && rotateScope === 'selected')) && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {slug === 'pdf-page-delete'
                ? `Click pages to mark for removal (${pageCount} pages total)`
                : slug === 'pdf-page-reorder'
                ? `Reorder pages (${pageCount} pages total)`
                : `Click pages to select (${selectedIndices.size} of ${pageCount} selected)`}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {(slug === 'pdf-page-reorder' ? pageOrder : thumbnails.map((_, i) => i)).map(
                (pageIdx, pos) => {
                  const isDeleted = deletedIndices.has(pageIdx);
                  const isSelected = selectedIndices.has(pageIdx);
                  return (
                    <div
                      key={`${pageIdx}-${pos}`}
                      onClick={() => {
                        if (slug === 'pdf-page-extract' || slug === 'pdf-rotate') {
                          setSelectedIndices((prev) => {
                            const next = new Set(prev);
                            if (next.has(pageIdx)) next.delete(pageIdx);
                            else next.add(pageIdx);
                            return next;
                          });
                        }
                      }}
                      className={`rounded-lg border p-2 text-center transition-colors ${
                        slug === 'pdf-page-extract' || slug === 'pdf-rotate' ? 'cursor-pointer' : ''
                      } ${
                        isDeleted
                          ? 'border-red-400 bg-red-50/70 dark:bg-red-950/30 opacity-60'
                          : isSelected
                          ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <img
                        src={thumbnails[pageIdx]}
                        alt={`Page ${pageIdx + 1}`}
                        className="mx-auto h-28 w-auto object-contain rounded border border-slate-100 dark:border-slate-800"
                        referrerPolicy="no-referrer"
                      />
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-mono tabular-nums">P.{pageIdx + 1}</span>
                        {slug === 'pdf-page-delete' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDeletedIndices((prev) => {
                                const next = new Set(prev);
                                if (next.has(pageIdx)) next.delete(pageIdx);
                                else next.add(pageIdx);
                                return next;
                              })
                            }
                            className="rounded p-1 text-red-600 hover:bg-red-100 dark:hover:bg-red-950"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : slug === 'pdf-page-reorder' ? (
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={pos === 0}
                              onClick={() => moveOrder(pos, -1)}
                              className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={pos === pageOrder.length - 1}
                              onClick={() => moveOrder(pos, 1)}
                              className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            readOnly
                            className="pointer-events-none"
                          />
                        )}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </div>
        )}

      {/* Tool options panel */}
      {files.length > 0 && slug !== 'pdf-metadata' && slug !== 'pdf-text-extractor' && slug !== 'pdf-page-organizer' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-4">
          {slug === 'pdf-split' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Split Mode ({pageCount || '...'} pages total)
                </label>
                <select
                  value={splitMode}
                  onChange={(e) => setSplitMode(e.target.value as 'all-pages' | 'ranges')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="all-pages">Extract Every Page Individually (ZIP)</option>
                  <option value="ranges">Split by Custom Page Ranges</option>
                </select>
              </div>
              {splitMode === 'ranges' && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Page Ranges (comma separates output PDFs, e.g. 1-2, 3-5)
                  </label>
                  <input
                    type="text"
                    value={splitRangesInput}
                    onChange={(e) => setSplitRangesInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {slug === 'pdf-page-extract' && (
            <div>
              <label className="block text-xs font-medium mb-1">
                Pages to Extract (click thumbnails above or enter range, e.g. 1-3, 5 — Total: {pageCount || 'loaded'})
              </label>
              <input
                type="text"
                value={rangeInput}
                onChange={(e) => setRangeInput(e.target.value)}
                disabled={selectedIndices.size > 0}
                className="w-full max-w-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono disabled:opacity-50"
              />
            </div>
          )}

          {slug === 'pdf-rotate' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {([90, 180, 270] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRotateAngle(deg)}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium tabular-nums ${
                      rotateAngle === deg
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    Rotate +{deg}°
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="rot-scope"
                    checked={rotateScope === 'all'}
                    onChange={() => setRotateScope('all')}
                  />
                  All Pages ({pageCount})
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="rot-scope"
                    checked={rotateScope === 'selected'}
                    onChange={() => setRotateScope('selected')}
                  />
                  Selected Pages Only ({selectedIndices.size})
                </label>
              </div>
            </div>
          )}

          {slug === 'pdf-compress' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Compression Method</label>
                  <select
                    value={compressMode}
                    onChange={(e) => setCompressMode(e.target.value as 'lossless' | 'raster')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="lossless">Lossless Structure Optimization (keeps selectable text)</option>
                    <option value="raster">Strong Image Compression (re-encodes pages as JPEG)</option>
                  </select>
                </div>
                {compressMode === 'raster' && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      JPEG Quality: <span className="font-mono tabular-nums">{compressQuality}%</span>
                    </label>
                    <input
                      type="range"
                      min={30}
                      max={95}
                      value={compressQuality}
                      onChange={(e) => setCompressQuality(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Note: Scanned PDFs or image-heavy documents typically require Strong Image Compression (image re-encoding) for significant size reduction.
              </p>
            </div>
          )}

          {(slug === 'pdf-to-jpg' || slug === 'pdf-to-png' || slug === 'pdf-to-image') && (
            <div className="max-w-xs">
              <label className="block text-xs font-medium mb-1">Render Resolution</label>
              <select
                value={renderScale}
                onChange={(e) => setRenderScale(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value={1}>1x (72 DPI — Fast)</option>
                <option value={1.5}>1.5x (108 DPI)</option>
                <option value={2}>2x (144 DPI — Sharp)</option>
                <option value={3}>3x (216 DPI — Print)</option>
              </select>
            </div>
          )}

          {slug === 'pdf-watermark' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium mb-1">Watermark Text</label>
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Position</label>
                <select
                  value={watermarkPosition}
                  onChange={(e) => setWatermarkPosition(e.target.value as 'center' | 'top' | 'bottom')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="center">Center</option>
                  <option value="top">Top Header</option>
                  <option value="bottom">Bottom Footer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Opacity ({Math.round(watermarkOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.05}
                  value={watermarkOpacity}
                  onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1">Size (pt)</label>
                  <input
                    type="number"
                    min={12}
                    max={96}
                    value={watermarkSize}
                    onChange={(e) => setWatermarkSize(Math.max(12, Math.min(96, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Angle (°)</label>
                  <input
                    type="number"
                    min={-90}
                    max={90}
                    value={watermarkAngle}
                    onChange={(e) => setWatermarkAngle(Math.max(-90, Math.min(90, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {slug === 'pdf-page-number' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Position</label>
                <select
                  value={pageNumPosition}
                  onChange={(e) =>
                    setPageNumPosition(
                      e.target.value as 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right',
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-center">Top Center</option>
                  <option value="top-right">Top Right</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Format</label>
                <select
                  value={pageNumFormat}
                  onChange={(e) =>
                    setPageNumFormat(e.target.value as 'x-of-n' | 'page-x-of-n' | 'x-only')
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="x-of-n">1 / N</option>
                  <option value="page-x-of-n">Page 1 of N</option>
                  <option value="x-only">1 (Number only)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Starting Number</label>
                <input
                  type="number"
                  min={1}
                  max={9999}
                  value={pageNumStart}
                  onChange={(e) => setPageNumStart(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          )}

          {slug === 'pdf-page-size-changer' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Target Page Size</label>
                  <select
                    value={targetPageSize}
                    onChange={(e) =>
                      setTargetPageSize(e.target.value as 'a4' | 'letter' | 'legal' | 'a3' | 'custom')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="a4">A4 (210 × 297 mm)</option>
                    <option value="letter">US Letter (8.5 × 11 in)</option>
                    <option value="legal">Legal (8.5 × 14 in)</option>
                    <option value="a3">A3 (297 × 420 mm)</option>
                    <option value="custom">Custom (mm)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Orientation</label>
                  <select
                    value={targetOrientation}
                    onChange={(e) =>
                      setTargetOrientation(e.target.value as 'auto' | 'portrait' | 'landscape')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="auto">Auto (Match each source page)</option>
                    <option value="portrait">Force Portrait</option>
                    <option value="landscape">Force Landscape</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Content Placement</label>
                  <select
                    value={targetFitMode}
                    onChange={(e) => setTargetFitMode(e.target.value as 'fit' | 'center')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="fit">Scale Proportionally to Fit</option>
                    <option value="center">Center Without Scaling</option>
                  </select>
                </div>
              </div>
              {targetPageSize === 'custom' && (
                <div className="grid grid-cols-2 gap-4 max-w-md">
                  <div>
                    <label className="block text-xs font-medium mb-1">Width (mm)</label>
                    <input
                      type="number"
                      min={40}
                      max={1200}
                      value={customPdfWmm}
                      onChange={(e) => setCustomPdfWmm(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Height (mm)</label>
                    <input
                      type="number"
                      min={40}
                      max={1600}
                      value={customPdfHmm}
                      onChange={(e) => setCustomPdfHmm(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {slug === 'pdf-print-layout-maker' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">Pages per Sheet</label>
                <select
                  value={nupCount}
                  onChange={(e) => setNupCount(Number(e.target.value) as 2 | 4 | 6)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value={2}>2-up (2 pages/sheet)</option>
                  <option value={4}>4-up (4 pages/sheet)</option>
                  <option value={6}>6-up (6 pages/sheet)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Sheet Paper</label>
                <select
                  value={layoutSheetPaper}
                  onChange={(e) => setLayoutSheetPaper(e.target.value as 'a4' | 'letter')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="a4">A4</option>
                  <option value="letter">US Letter</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Margin (mm)</label>
                <input
                  type="number"
                  min={2}
                  max={25}
                  value={layoutMarginMm}
                  onChange={(e) => setLayoutMarginMm(Math.max(2, Math.min(25, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Gap (mm)</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={layoutGapMm}
                  onChange={(e) => setLayoutGapMm(Math.max(0, Math.min(20, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs pb-2">
                <input
                  type="checkbox"
                  checked={layoutDrawBorders}
                  onChange={(e) => setLayoutDrawBorders(e.target.checked)}
                />
                Draw page borders
              </label>
            </div>
          )}

          {slug === 'pdf-booklet-maker' && (
            <div className="space-y-3">
              <div className="max-w-xs">
                <label className="block text-xs font-medium mb-1">Folded Booklet Paper Size</label>
                <select
                  value={layoutSheetPaper}
                  onChange={(e) => setLayoutSheetPaper(e.target.value as 'a4' | 'letter')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="a4">A4 Landscape (folds to A5 booklet)</option>
                  <option value="letter">Letter Landscape (folds to Half-Letter)</option>
                </select>
              </div>
              {pageCount > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Source pages: {pageCount} · Booklet signature pads to {Math.max(4, Math.ceil(pageCount / 4) * 4)} pages (
                  {Math.max(4, Math.ceil(pageCount / 4) * 4) / 4} double-sided landscape sheets). Print double-sided (Flip on Short Edge) and fold in half.
                </p>
              )}
            </div>
          )}

          {slug === 'pdf-protect' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Document Open Password</label>
                  <input
                    type="password"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    placeholder="Minimum 4 characters"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Owner Permissions Password (optional)</label>
                  <input
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Defaults to open password"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={authorizedConfirm}
                  onChange={(e) => setAuthorizedConfirm(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm I own or have explicit authorization to apply password encryption to this PDF file.
                </span>
              </label>
            </div>
          )}

          {slug === 'pdf-password-removal' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  Authorized Unlock Only: You must provide the current valid password for this PDF. This tool never cracks or bypasses unauthorized passwords.
                </span>
              </div>
              <div className="max-w-sm">
                <label className="block text-xs font-medium mb-1">Current PDF Password</label>
                <input
                  type="password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="Enter valid PDF password"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={authorizedConfirm}
                  onChange={(e) => setAuthorizedConfirm(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm I am the document owner or explicitly authorized to remove password protection from this PDF.
                </span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* Metadata View */}
      {metadataResult && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            {[
              ['Title', metadataResult.title],
              ['Author', metadataResult.author],
              ['Subject', metadataResult.subject],
              ['Creator', metadataResult.creator],
              ['Producer', metadataResult.producer],
              ['Total Pages', String(metadataResult.pageCount)],
              ['Created', metadataResult.creationDate],
              ['Modified', metadataResult.modificationDate],
            ].map(([label, val]) => (
              <div key={label} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
                <div className="mt-1 font-medium text-slate-900 dark:text-slate-100 break-words">
                  {val}
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Page</th>
                  <th className="px-3 py-2 font-medium">Points (pt)</th>
                  <th className="px-3 py-2 font-medium">Millimeters (mm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {metadataResult.pages.slice(0, 30).map((p) => (
                  <tr key={p.index}>
                    <td className="px-3 py-2 font-mono tabular-nums">{p.index}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {p.widthPt} × {p.heightPt} pt
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {p.widthMm} × {p.heightMm} mm
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Action bar */}
      {slug !== 'pdf-metadata' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={processing || files.length === 0}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {processing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{processing ? progressText || t('processing') : t('processBtn')}</span>
          </button>

          {outputPdfBlob && (
            <button
              type="button"
              onClick={() => downloadBlob(outputPdfBlob, outputPdfName)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Download className="w-4 h-4" />
              <span>{t('downloadBtn')}</span>
            </button>
          )}

          {renderedImages.length > 0 && (
            <button
              type="button"
              onClick={() => void downloadImagesZip()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Download className="w-4 h-4" />
              <span>{t('downloadAllZip')}</span>
            </button>
          )}

          {extractedPagesText.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(combinedExtractedText);
                  setCopiedText(true);
                  setTimeout(() => setCopiedText(false), 1500);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium"
              >
                {copiedText ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedText ? 'Copied All Text' : 'Copy Text'}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    new Blob([combinedExtractedText], { type: 'text/plain;charset=utf-8' }),
                    `${files[0]?.name.replace(/\.pdf$/i, '') || 'extracted'}.txt`,
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Download className="w-4 h-4" />
                Download TXT
              </button>
            </>
          )}

          {(files.length > 0 ||
            outputPdfBlob ||
            renderedImages.length > 0 ||
            extractedPagesText.length > 0) && (
            <button
              type="button"
              onClick={() => void handleFilesChange([])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t('resetBtn')}</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );

  const outputPanelContent = (
    <div className="space-y-4">
      {/* Compression comparison or Standard Ready banner */}
      {compressDeltaBanner && (
        <div
          className={`rounded-lg border p-4 text-sm font-medium ${
            compressDeltaBanner.reduced
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
          }`}
        >
          {compressDeltaBanner.msg}
        </div>
      )}

      {outputPdfBlob && files[0] && slug !== 'pdf-compress' && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-sm space-y-3">
          <div>
            <div className="font-medium text-emerald-900 dark:text-emerald-200">
              Ready: {outputPdfName}
            </div>
            <div className="mt-1 text-xs text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
              Input: {formatSizeKb(files[0].size)} → Output: {formatSizeKb(outputPdfBlob.size)}
            </div>
          </div>

          {outputPreviewThumbs.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
                Output Page Preview (showing first {outputPreviewThumbs.length} pages)
              </div>
              <div className="flex flex-wrap gap-2">
                {outputPreviewThumbs.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Output page ${i + 1}`}
                    className="h-28 w-auto rounded border border-emerald-300 dark:border-emerald-800 bg-white"
                    referrerPolicy="no-referrer"
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Extracted PDF Text Viewer */}
      {extractedPagesText.length > 0 && (
        <div className="space-y-4">
          {totalExtractedChars < 20 && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              Very little selectable text was found ({totalExtractedChars} characters). This PDF may consist of scanned images that require OCR.
            </div>
          )}
          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {extractedPagesText.map((item) => (
              <div key={item.page} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-semibold text-slate-500">
                  Page {item.page} ({item.text.length} chars)
                </div>
                <pre className="whitespace-pre-wrap text-xs sm:text-sm font-sans text-slate-800 dark:text-slate-100">
                  {item.text || '[No embedded text layer on this page]'}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rendered PDF -> Image Gallery */}
      {renderedImages.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {renderedImages.map((item) => (
            <div
              key={item.name}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2"
            >
              <img
                src={item.url}
                alt={item.name}
                className="w-full h-56 object-contain rounded bg-slate-100 dark:bg-slate-950"
                referrerPolicy="no-referrer"
              />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium">{item.name}</span>
                <button
                  type="button"
                  onClick={() => downloadBlob(item.blob, item.name)}
                  className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (isLiveSplit) {
    const keptOrganizerCount = organizerPages.filter((p) => !p.deleted).length;
    const hasGeneratedOutput = Boolean(
      outputPdfBlob || renderedImages.length > 0 || extractedPagesText.length > 0,
    );

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">{leftPanelContent}</div>
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  processing
                    ? 'bg-amber-500 animate-pulse'
                    : hasGeneratedOutput
                    ? 'bg-emerald-500'
                    : 'bg-blue-500'
                }`}
              />
              <span>
                {processing
                  ? progressText || 'Processing PDF...'
                  : hasGeneratedOutput
                  ? 'Live Output Ready'
                  : 'Live PDF Configuration Preview'}
              </span>
            </span>
            {files.length > 0 && (
              <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                {files.length} file{files.length > 1 ? 's' : ''} · {formatSizeKb(files.reduce((s, f) => s + f.size, 0))}
              </span>
            )}
          </div>

          {hasGeneratedOutput ? (
            outputPanelContent
          ) : files.length > 0 ? (
            <div className="space-y-4">
              {slug === 'pdf-watermark' && (
                <div className="relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-6 min-h-[200px] flex items-center justify-center text-slate-900">
                  <div className="space-y-2 w-full text-[11px] text-slate-300 select-none">
                    <div className="h-2.5 w-3/4 rounded bg-slate-100" />
                    <div className="h-2.5 w-full rounded bg-slate-100" />
                    <div className="h-2.5 w-5/6 rounded bg-slate-100" />
                    <div className="h-2.5 w-2/3 rounded bg-slate-100" />
                  </div>
                  <div
                    className={`pointer-events-none absolute inset-x-4 flex justify-center font-bold tracking-wide text-slate-700 ${
                      watermarkPosition === 'top'
                        ? 'top-4'
                        : watermarkPosition === 'bottom'
                        ? 'bottom-4'
                        : 'top-1/2 -translate-y-1/2'
                    }`}
                    style={{
                      opacity: watermarkOpacity,
                      fontSize: `${Math.min(36, Math.max(12, Math.round(watermarkSize * 0.6)))}px`,
                      transform: `rotate(${watermarkAngle}deg)`,
                    }}
                  >
                    {watermarkText || 'WATERMARK'}
                  </div>
                </div>
              )}

              {slug === 'pdf-rotate' && thumbnails[0] && (
                <div className="flex flex-col items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-4">
                  <img
                    src={thumbnails[0]}
                    alt="Rotated preview"
                    style={{ transform: `rotate(${rotateAngle}deg)` }}
                    className="h-44 w-auto object-contain rounded border border-slate-200 transition-transform duration-200"
                    referrerPolicy="no-referrer"
                  />
                  <span className="mt-2 text-[11px] font-mono text-slate-500">
                    Previewing +{rotateAngle}° ({rotateScope === 'all' ? `${pageCount} pages` : `${selectedIndices.size} selected`})
                  </span>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-slate-100">Ready to Build Output</div>
                <div className="text-slate-600 dark:text-slate-400">
                  {slug === 'pdf-page-organizer'
                    ? `${keptOrganizerCount} of ${organizerPages.length} pages kept (${organizerPages.filter((p) => p.deleted).length} marked for deletion).`
                    : slug === 'pdf-page-delete'
                    ? `${Math.max(0, pageCount - deletedIndices.size)} pages will remain (${deletedIndices.size} removed).`
                    : slug === 'pdf-page-extract'
                    ? `${selectedIndices.size > 0 ? `${selectedIndices.size} thumbnail page(s)` : `Range: ${rangeInput}`} selected.`
                    : `Click Process / Convert on the left to generate and verify the downloadable output.`}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Live PDF Preview Ready
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Upload a PDF to preview page configuration, rotations, watermarks, and generated outputs here.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {leftPanelContent}
      {outputPanelContent}
    </div>
  );
};
