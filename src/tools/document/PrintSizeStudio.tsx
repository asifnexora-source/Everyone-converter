import React, { useEffect, useState } from 'react';
import { Download, FileImage, Loader2, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  canvasToPdfBlob,
  downloadBlob,
  fromMm,
  loadImageElement,
  PhysicalUnit,
  printHtmlDocument,
  toMm,
} from '../../utils/documentPdfExport';

interface PrintSizeStudioProps {
  slug: string;
}

type SheetPaper = 'A4' | 'A3' | 'Legal' | 'Letter' | '4x6' | 'Custom';

const SHEET_MM: Record<Exclude<SheetPaper, 'Custom'>, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  Legal: { w: 215.9, h: 355.6 },
  Letter: { w: 215.9, h: 279.4 },
  '4x6': { w: 101.6, h: 152.4 },
};

export const PrintSizeStudio: React.FC<PrintSizeStudioProps> = ({ slug }) => {
  const { recordToolUsage } = useApp();
  const [unit, setUnit] = useState<PhysicalUnit>('mm');
  const [paper, setPaper] = useState<SheetPaper>('A4');
  const [customPageW, setCustomPageW] = useState(210);
  const [customPageH, setCustomPageH] = useState(297);
  const [marginVal, setMarginVal] = useState(10);
  const [gapVal, setGapVal] = useState(5);

  const isFrontBack = slug === 'front-back-document-layout-maker';
  const isSignature = slug === 'studio-signature-sheet';
  const isPassport = slug === 'studio-passport-photo-sheet';

  const [itemW, setItemW] = useState(isFrontBack ? 85.6 : isSignature ? 50 : isPassport ? 35 : 65);
  const [itemH, setItemH] = useState(isFrontBack ? 54 : isSignature ? 18 : isPassport ? 45 : 45);
  const [copies, setCopies] = useState(isFrontBack ? 2 : 8);
  const [frontBackAlign, setFrontBackAlign] = useState<'horizontal' | 'vertical'>('horizontal');
  const [showCutMarks, setShowCutMarks] = useState(true);
  const [primaryImg, setPrimaryImg] = useState<string | null>(null);
  const [backImg, setBackImg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setUnit('mm');
    if (slug === 'front-back-document-layout-maker') {
      setItemW(85.6);
      setItemH(54);
      setCopies(2);
    } else if (slug === 'studio-signature-sheet') {
      setItemW(50);
      setItemH(18);
      setCopies(8);
    } else if (slug === 'studio-passport-photo-sheet') {
      setItemW(35);
      setItemH(45);
      setCopies(12);
    } else {
      setItemW(65);
      setItemH(45);
      setCopies(6);
    }
  }, [slug]);

  const pageWmm = paper === 'Custom' ? Math.max(40, toMm(customPageW, unit)) : SHEET_MM[paper].w;
  const pageHmm = paper === 'Custom' ? Math.max(40, toMm(customPageH, unit)) : SHEET_MM[paper].h;
  const marginMm = Math.max(2, toMm(marginVal, unit));
  const gapMm = Math.max(0, toMm(gapVal, unit));
  const itemWmm = Math.max(5, toMm(itemW, unit));
  const itemHmm = Math.max(5, toMm(itemH, unit));

  const switchUnit = (nextUnit: PhysicalUnit) => {
    setCustomPageW(fromMm(toMm(customPageW, unit), nextUnit));
    setCustomPageH(fromMm(toMm(customPageH, unit), nextUnit));
    setMarginVal(fromMm(toMm(marginVal, unit), nextUnit));
    setGapVal(fromMm(toMm(gapVal, unit), nextUnit));
    setItemW(fromMm(toMm(itemW, unit), nextUnit));
    setItemH(fromMm(toMm(itemH, unit), nextUnit));
    setUnit(nextUnit);
  };

  const handleUpload = (setter: (v: string | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const renderSheetCanvas = async (): Promise<HTMLCanvasElement> => {
    const scale = 3.7795275591 * 2; // 192 DPI
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pageWmm * scale);
    canvas.height = Math.round(pageHmm * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const mPx = marginMm * scale;
    const gPx = gapMm * scale;
    const iwPx = itemWmm * scale;
    const ihPx = itemHmm * scale;

    const imgA = primaryImg ? await loadImageElement(primaryImg).catch(() => null) : null;
    const imgB = backImg ? await loadImageElement(backImg).catch(() => null) : null;

    const drawSlot = (img: HTMLImageElement | null, x: number, y: number, label: string) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, iwPx, ihPx);
      if (img) {
        // Fit proportionally inside box without stretching or distorting
        const s = Math.min(iwPx / img.width, ihPx / img.height);
        const dw = img.width * s;
        const dh = img.height * s;
        ctx.drawImage(img, x + (iwPx - dw) / 2, y + (ihPx - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x, y, iwPx, ihPx);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 18px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, x + iwPx / 2, y + ihPx / 2);
        ctx.textAlign = 'left';
      }
      if (showCutMarks) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, iwPx, ihPx);
      }
    };

    if (isFrontBack) {
      if (frontBackAlign === 'horizontal') {
        drawSlot(imgA, mPx, mPx, 'FRONT SIDE');
        drawSlot(imgB, mPx + iwPx + gPx, mPx, 'BACK SIDE');
      } else {
        drawSlot(imgA, mPx, mPx, 'FRONT SIDE');
        drawSlot(imgB, mPx, mPx + ihPx + gPx, 'BACK SIDE');
      }
    } else {
      const cols = Math.max(1, Math.floor((canvas.width - mPx * 2 + gPx) / (iwPx + gPx)));
      for (let i = 0; i < copies; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = mPx + col * (iwPx + gPx);
        const y = mPx + row * (ihPx + gPx);
        if (y + ihPx > canvas.height - mPx) break;
        drawSlot(imgA, x, y, `#${i + 1}`);
      }
    }

    return canvas;
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const canvas = await renderSheetCanvas();
      const blob = await canvasToPdfBlob([canvas], pageWmm, pageHmm);
      downloadBlob(blob, `${slug}.pdf`);
      void recordToolUsage(slug, 'Exported Print Sheet PDF');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      const canvas = await renderSheetCanvas();
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (blob) downloadBlob(blob, `${slug}.png`);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = async () => {
    const canvas = await renderSheetCanvas();
    const url = canvas.toDataURL('image/png');
    printHtmlDocument(
      slug,
      `<img src="${url}" style="width:${pageWmm}mm; height:${pageHmm}mm; display:block;" />`,
      `${pageWmm}mm ${pageHmm}mm`,
    );
  };

  const colsPreview = Math.max(1, Math.floor((pageWmm - marginMm * 2 + gapMm) / (itemWmm + gapMm)));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-5 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Sheet & Unit Settings</span>
            <span className="font-mono text-slate-500 tabular-nums">
              {fromMm(pageWmm, unit)} × {fromMm(pageHmm, unit)} {unit}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Paper Size</label>
              <select
                value={paper}
                onChange={(e) => setPaper(e.target.value as SheetPaper)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="A3">A3 (297 × 420 mm)</option>
                <option value="Letter">US Letter</option>
                <option value="Legal">Legal</option>
                <option value="4x6">4 × 6 in Photo</option>
                <option value="Custom">Custom Size</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Measurement Unit</label>
              <select
                value={unit}
                onChange={(e) => switchUnit(e.target.value as PhysicalUnit)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="mm">Millimeters (mm)</option>
                <option value="cm">Centimeters (cm)</option>
                <option value="in">Inches (in)</option>
              </select>
            </div>
          </div>

          {paper === 'Custom' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Page Width ({unit})</label>
                <input
                  type="number"
                  step="0.1"
                  value={customPageW}
                  onChange={(e) => setCustomPageW(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Page Height ({unit})</label>
                <input
                  type="number"
                  step="0.1"
                  value={customPageH}
                  onChange={(e) => setCustomPageH(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Item Width ({unit})</label>
              <input
                type="number"
                step="0.1"
                value={itemW}
                onChange={(e) => setItemW(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Item Height ({unit})</label>
              <input
                type="number"
                step="0.1"
                value={itemH}
                onChange={(e) => setItemH(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Margin ({unit})</label>
              <input
                type="number"
                step="0.5"
                value={marginVal}
                onChange={(e) => setMarginVal(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Spacing ({unit})</label>
              <input
                type="number"
                step="0.5"
                value={gapVal}
                onChange={(e) => setGapVal(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
          </div>

          {isFrontBack ? (
            <div className="space-y-2 pt-1">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setFrontBackAlign('horizontal')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium ${frontBackAlign === 'horizontal' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
                >
                  Side by Side
                </button>
                <button
                  type="button"
                  onClick={() => setFrontBackAlign('vertical')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium ${frontBackAlign === 'vertical' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
                >
                  Top & Bottom
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2.5 text-center cursor-pointer">
                  <span>{primaryImg ? 'Change Front' : 'Upload Front Side'}</span>
                  <input type="file" accept="image/*" onChange={handleUpload(setPrimaryImg)} className="sr-only" />
                </label>
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2.5 text-center cursor-pointer">
                  <span>{backImg ? 'Change Back' : 'Upload Back Side'}</span>
                  <input type="file" accept="image/*" onChange={handleUpload(setBackImg)} className="sr-only" />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-3">
                <label className="text-xs flex-1">
                  Copies on page: <strong className="font-mono">{copies}</strong>
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={copies}
                    onChange={(e) => setCopies(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2 text-xs cursor-pointer whitespace-nowrap shrink-0">
                  <span>{primaryImg ? 'Replace Image' : 'Upload Image'}</span>
                  <input type="file" accept="image/*" onChange={handleUpload(setPrimaryImg)} className="sr-only" />
                </label>
              </div>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs">
            <input type="checkbox" checked={showCutMarks} onChange={(e) => setShowCutMarks(e.target.checked)} />
            Show light trim / cut border guides
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download PDF
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportPng()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <FileImage className="w-3.5 h-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Preview
          </button>
        </div>
      </div>

      {/* Live Proportional Sheet Preview */}
      <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 sm:p-6 overflow-auto">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
          <span>Aspect-Preserved Print Layout</span>
          <span className="font-mono tabular-nums">
            {pageWmm.toFixed(1)} × {pageHmm.toFixed(1)} mm
          </span>
        </div>
        <div
          className="mx-auto bg-white shadow-md border border-slate-300 overflow-hidden relative"
          style={{
            width: '100%',
            maxWidth: '540px',
            aspectRatio: `${pageWmm} / ${pageHmm}`,
            padding: `${(marginMm / pageWmm) * 100}%`,
          }}
        >
          {isFrontBack ? (
            <div
              className={`flex ${frontBackAlign === 'vertical' ? 'flex-col' : 'flex-row flex-wrap'}`}
              style={{ gap: `${(gapMm / pageWmm) * 540}px` }}
            >
              {[
                { img: primaryImg, label: 'FRONT' },
                { img: backImg, label: 'BACK' },
              ].map((slot, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-center bg-slate-50 overflow-hidden ${showCutMarks ? 'border border-slate-400' : ''}`}
                  style={{
                    width: `${(itemWmm / pageWmm) * 100}%`,
                    aspectRatio: `${itemWmm} / ${itemHmm}`,
                  }}
                >
                  {slot.img ? (
                    <img src={slot.img} alt={slot.label} referrerPolicy="no-referrer" className="max-w-full max-h-full object-contain" />
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400">{slot.label}</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${colsPreview}, ${(itemWmm / (pageWmm - marginMm * 2)) * 100}%)`,
                gap: `${(gapMm / pageWmm) * 540}px`,
              }}
            >
              {Array.from({ length: copies }).map((_, idx) => (
                <div
                  key={idx}
                  className={`flex items-center justify-center bg-slate-50 overflow-hidden ${showCutMarks ? 'border border-slate-300' : ''}`}
                  style={{ aspectRatio: `${itemWmm} / ${itemHmm}` }}
                >
                  {primaryImg ? (
                    <img src={primaryImg} alt={`Copy ${idx + 1}`} referrerPolicy="no-referrer" className="max-w-full max-h-full object-contain" />
                  ) : (
                    <span className="text-[10px] text-slate-400">#{idx + 1}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
