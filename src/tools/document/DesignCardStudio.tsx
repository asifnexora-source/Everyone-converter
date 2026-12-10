import React, { useEffect, useRef, useState } from 'react';
import { Download, FileImage, Move, Printer, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { canvasToPdfBlob, downloadBlob, loadImageElement, printHtmlDocument } from '../../utils/documentPdfExport';

interface DesignCardStudioProps {
  slug: string;
}

interface DraggablePos {
  x: number; // percentage 0-90
  y: number; // percentage 0-90
}

interface DesignCardState {
  theme: 'classic' | 'executive' | 'festive';
  primaryColor: string;
  bgColor: string;
  textColor: string;
  fontFamily: string;
  orgName: string;
  title: string;
  subtitle: string;
  line1: string;
  line2: string;
  badgeText: string;
  side: 'front' | 'back';
  backTitle: string;
  backBody: string;
  multiUpA4: boolean;
  copiesCount: number;
  photoDataUrl: string | null;
  logoDataUrl: string | null;
  photoPos: DraggablePos;
  logoPos: DraggablePos;
  textPos: DraggablePos;
  badgePos: DraggablePos;
}

function getCardDimsMm(slug: string): { w: number; h: number } {
  if (slug === 'certificate-maker') return { w: 297, h: 210 };
  if (slug === 'invitation-card-maker' || slug === 'birthday-card-maker') return { w: 148, h: 210 };
  if (slug === 'product-label-maker') return { w: 100, h: 65 };
  if (slug === 'price-tag-maker') return { w: 60, h: 90 };
  if (slug === 'id-card-maker' || slug === 'school-id-card-maker') return { w: 85.6, h: 54 };
  return { w: 85, h: 55 };
}

function getDefaultDesignState(slug: string): DesignCardState {
  const base: DesignCardState = {
    theme: 'executive',
    primaryColor: '#1d4ed8',
    bgColor: '#ffffff',
    textColor: '#0f172a',
    fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
    orgName: '[Organization Name]',
    title: '[Full Name]',
    subtitle: '[Designation / Role]',
    line1: '[contact@example.com · +1 555-000-0000]',
    line2: '[City, Country]',
    badgeText: 'VERIFIED',
    side: 'front',
    backTitle: 'If found, please return to:',
    backBody: '[Organization Address]\n[Emergency Phone / Website]',
    multiUpA4: false,
    copiesCount: 8,
    photoDataUrl: null,
    logoDataUrl: null,
    photoPos: { x: 6, y: 28 },
    logoPos: { x: 76, y: 8 },
    textPos: { x: 34, y: 30 },
    badgePos: { x: 70, y: 74 },
  };

  if (slug === 'school-id-card-maker') {
    return {
      ...base,
      primaryColor: '#0f766e',
      orgName: '[Greenfield High School]',
      title: '[Student Name]',
      subtitle: 'Class X · Roll #24 · Section B',
      line1: 'ID: SCH-2026-1024 · Blood: B+',
      line2: 'Guardian: [+1 555-000-0000]',
      badgeText: 'SESSION 2026',
    };
  }
  if (slug === 'id-card-maker') {
    return {
      ...base,
      orgName: '[Company / Organization]',
      title: '[Employee Name]',
      subtitle: '[Senior Systems Engineer]',
      line1: 'ID: EMP-0042 · Blood Group: O+',
      line2: 'Dept: Engineering',
      badgeText: 'STAFF ID',
    };
  }
  if (slug === 'visiting-card-maker' || slug === 'business-card-maker') {
    return {
      ...base,
      theme: 'classic',
      primaryColor: '#0f172a',
      orgName: '[Studio / Brand Name]',
      title: '[Your Name]',
      subtitle: '[Founder & Creative Director]',
      line1: '[hello@brand.example · +1 555-000-0000]',
      line2: '[https://brand.example · City]',
      badgeText: '',
      textPos: { x: 8, y: 34 },
    };
  }
  if (slug === 'certificate-maker') {
    return {
      ...base,
      theme: 'classic',
      primaryColor: '#b45309',
      fontFamily: 'Georgia, serif',
      orgName: '[INSTITUTE OR ACADEMY NAME]',
      title: 'Certificate of Achievement',
      subtitle: 'Presented to [Recipient Full Name]',
      line1: 'In recognition of outstanding excellence and successful completion of [Program Title].',
      line2: 'Issued on [YYYY-MM-DD] · Signed by [Director Name]',
      badgeText: 'OFFICIAL SEAL',
      logoPos: { x: 44, y: 8 },
      textPos: { x: 12, y: 32 },
      badgePos: { x: 74, y: 76 },
    };
  }
  if (slug === 'product-label-maker') {
    return {
      ...base,
      primaryColor: '#15803d',
      orgName: '[ORGANIC BOTANICALS]',
      title: '[Artisan Green Tea]',
      subtitle: 'Net Wt: 250g · Batch #GT-09',
      line1: '100% Pure Whole Leaf · Packed Fresh',
      line2: 'MFG: 2026-12 · Best Before: 18 Months',
      badgeText: 'SKU-4092',
      textPos: { x: 8, y: 30 },
    };
  }
  if (slug === 'price-tag-maker') {
    return {
      ...base,
      primaryColor: '#dc2626',
      orgName: '[RETAIL STORE]',
      title: '$29.99',
      subtitle: '[Cotton Linen Shirt — Size M]',
      line1: 'MRP: $39.99 (Save 25%)',
      line2: 'SKU: SH-2094-M',
      badgeText: 'SPECIAL',
      textPos: { x: 10, y: 32 },
      badgePos: { x: 25, y: 78 },
    };
  }
  if (slug === 'invitation-card-maker' || slug === 'birthday-card-maker') {
    const isBday = slug === 'birthday-card-maker';
    return {
      ...base,
      theme: 'festive',
      primaryColor: isBday ? '#7c3aed' : '#be123c',
      bgColor: '#fffbeb',
      fontFamily: 'Georgia, serif',
      orgName: isBday ? 'YOU ARE INVITED TO CELEBRATE' : 'CORDIAL INVITATION',
      title: isBday ? "Happy Birthday, [Name]!" : '[Event / Wedding Celebration]',
      subtitle: isBday ? 'Join us for cake, dinner & music' : 'Together with our families',
      line1: 'Date: [Saturday, 20 December 2026] · Time: [6:30 PM]',
      line2: 'Venue: [Grand Garden Hall, City]',
      badgeText: isBday ? 'BIRTHDAY' : 'RSVP',
      textPos: { x: 10, y: 34 },
      badgePos: { x: 38, y: 80 },
    };
  }
  return base;
}

export const DesignCardStudio: React.FC<DesignCardStudioProps> = ({ slug }) => {
  const { recordToolUsage } = useApp();
  const [state, setState] = useState<DesignCardState>(() => getDefaultDesignState(slug));
  const [draggingKey, setDraggingKey] = useState<'photoPos' | 'logoPos' | 'textPos' | 'badgePos' | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setState(getDefaultDesignState(slug));
  }, [slug]);

  const dims = getCardDimsMm(slug);
  const supportsBack = ['id-card-maker', 'school-id-card-maker', 'visiting-card-maker', 'business-card-maker'].includes(slug);

  const handleUpload = (field: 'photoDataUrl' | 'logoDataUrl') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setState((p) => ({ ...p, [field]: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingKey || !canvasBoxRef.current) return;
    const rect = canvasBoxRef.current.getBoundingClientRect();
    const xPct = Math.max(2, Math.min(82, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(2, Math.min(82, ((e.clientY - rect.top) / rect.height) * 100));
    setState((p) => ({ ...p, [draggingKey]: { x: Number(xPct.toFixed(1)), y: Number(yPct.toFixed(1)) } }));
  };

  const renderCardToCanvas = async (side: 'front' | 'back'): Promise<HTMLCanvasElement> => {
    const scale = 3.7795275591 * 3; // High-DPI 288 DPI crisp export
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(dims.w * scale);
    canvas.height = Math.round(dims.h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = state.bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Decorative border / header bar
    if (state.theme === 'classic' || slug === 'certificate-maker') {
      ctx.strokeStyle = state.primaryColor;
      ctx.lineWidth = 4 * (scale / 3.78);
      const pad = 16;
      ctx.strokeRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);
    } else if (state.theme === 'festive') {
      ctx.strokeStyle = state.primaryColor;
      ctx.lineWidth = 6 * (scale / 3.78);
      ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, canvas.width - 60, canvas.height - 60);
    } else {
      ctx.fillStyle = state.primaryColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height * 0.22);
    }

    if (side === 'back') {
      ctx.fillStyle = state.theme === 'executive' ? '#ffffff' : state.primaryColor;
      ctx.font = `700 ${Math.round(canvas.height * 0.065)}px ${state.fontFamily}`;
      ctx.fillText(state.orgName, canvas.width * 0.07, canvas.height * 0.14);

      ctx.fillStyle = state.textColor;
      ctx.font = `700 ${Math.round(canvas.height * 0.06)}px ${state.fontFamily}`;
      ctx.fillText(state.backTitle, canvas.width * 0.07, canvas.height * 0.38);

      ctx.font = `400 ${Math.round(canvas.height * 0.05)}px ${state.fontFamily}`;
      let by = canvas.height * 0.48;
      for (const line of state.backBody.split(/\r?\n/)) {
        ctx.fillText(line, canvas.width * 0.07, by);
        by += canvas.height * 0.075;
      }
      return canvas;
    }

    // Header org text
    ctx.fillStyle = state.theme === 'executive' ? '#ffffff' : state.primaryColor;
    ctx.font = `700 ${Math.round(canvas.height * 0.055)}px ${state.fontFamily}`;
    ctx.fillText(state.orgName, canvas.width * 0.06, canvas.height * 0.13);

    // Logo (aspect preserved)
    if (state.logoDataUrl) {
      try {
        const img = await loadImageElement(state.logoDataUrl);
        const maxH = canvas.height * 0.16;
        const w = maxH * (img.width / img.height);
        ctx.drawImage(img, (state.logoPos.x / 100) * canvas.width, (state.logoPos.y / 100) * canvas.height, w, maxH);
      } catch {
        // ignore
      }
    }

    // Photo (aspect preserved)
    if (state.photoDataUrl) {
      try {
        const img = await loadImageElement(state.photoDataUrl);
        const box = canvas.height * 0.42;
        const sc = Math.min(box / img.width, box / img.height);
        ctx.drawImage(
          img,
          (state.photoPos.x / 100) * canvas.width,
          (state.photoPos.y / 100) * canvas.height,
          img.width * sc,
          img.height * sc,
        );
      } catch {
        // ignore
      }
    }

    // Main Text Block
    const tx = (state.textPos.x / 100) * canvas.width;
    let ty = (state.textPos.y / 100) * canvas.height + canvas.height * 0.06;
    ctx.fillStyle = state.textColor;
    ctx.font = `700 ${Math.round(canvas.height * 0.075)}px ${state.fontFamily}`;
    ctx.fillText(state.title, tx, ty);
    ty += canvas.height * 0.075;

    ctx.fillStyle = state.primaryColor;
    ctx.font = `600 ${Math.round(canvas.height * 0.05)}px ${state.fontFamily}`;
    ctx.fillText(state.subtitle, tx, ty);
    ty += canvas.height * 0.065;

    ctx.fillStyle = state.textColor;
    ctx.font = `400 ${Math.round(canvas.height * 0.043)}px ${state.fontFamily}`;
    ctx.fillText(state.line1, tx, ty);
    ty += canvas.height * 0.055;
    ctx.fillText(state.line2, tx, ty);

    // Badge
    if (state.badgeText.trim()) {
      const bx = (state.badgePos.x / 100) * canvas.width;
      const by = (state.badgePos.y / 100) * canvas.height;
      ctx.font = `700 ${Math.round(canvas.height * 0.04)}px ${state.fontFamily}`;
      const bw = ctx.measureText(state.badgeText).width + 36;
      const bh = canvas.height * 0.1;
      ctx.fillStyle = state.primaryColor;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.badgeText, bx + 18, by + bh * 0.68);
    }

    return canvas;
  };

  const handleExportPdf = async () => {
    if (state.multiUpA4) {
      const frontCanvas = await renderCardToCanvas(state.side);
      const scale = 3.7795275591 * 3;
      const a4Canvas = document.createElement('canvas');
      a4Canvas.width = Math.round(210 * scale);
      a4Canvas.height = Math.round(297 * scale);
      const ctx = a4Canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, a4Canvas.width, a4Canvas.height);

      const cw = dims.w * scale;
      const ch = dims.h * scale;
      const margin = 10 * scale;
      const gap = 5 * scale;
      const cols = Math.max(1, Math.floor((a4Canvas.width - margin * 2 + gap) / (cw + gap)));
      for (let i = 0; i < state.copiesCount; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = margin + col * (cw + gap);
        const y = margin + row * (ch + gap);
        if (y + ch > a4Canvas.height - margin) break;
        ctx.drawImage(frontCanvas, x, y, cw, ch);
      }
      const blob = await canvasToPdfBlob([a4Canvas], 210, 297);
      downloadBlob(blob, `${slug}-sheet.pdf`);
    } else {
      const canvases = [await renderCardToCanvas('front')];
      if (supportsBack) {
        canvases.push(await renderCardToCanvas('back'));
      }
      const blob = await canvasToPdfBlob(canvases, dims.w, dims.h);
      downloadBlob(blob, `${slug}.pdf`);
    }
    void recordToolUsage(slug, 'Exported Design PDF');
  };

  const handleExportImage = async (fmt: 'png' | 'jpeg') => {
    const canvas = await renderCardToCanvas(state.side);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.95),
    );
    if (blob) {
      downloadBlob(blob, `${slug}-${state.side}.${fmt === 'jpeg' ? 'jpg' : 'png'}`);
      void recordToolUsage(slug, `Exported ${fmt.toUpperCase()} image`);
    }
  };

  const handlePrint = async () => {
    const canvas = await renderCardToCanvas(state.side);
    const dataUrl = canvas.toDataURL('image/png');
    const html = `<img src="${dataUrl}" style="width:${dims.w}mm; height:${dims.h}mm; display:block;" />`;
    printHtmlDocument(state.title || slug, html, `${dims.w}mm ${dims.h}mm`);
    void recordToolUsage(slug, 'Printed design');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-5 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Style, Colors & Typography</span>
            <span className="font-mono text-slate-500 tabular-nums">
              {dims.w} × {dims.h} mm
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['executive', 'classic', 'festive'] as const).map((th) => (
              <button
                key={th}
                type="button"
                onClick={() => setState((p) => ({ ...p, theme: th }))}
                className={`rounded-lg py-1.5 text-xs font-medium capitalize border ${
                  state.theme === th
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                }`}
              >
                {th}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              Accent
              <input
                type="color"
                value={state.primaryColor}
                onChange={(e) => setState((p) => ({ ...p, primaryColor: e.target.value }))}
                className="w-7 h-7 rounded cursor-pointer border-0"
              />
            </label>
            <label className="flex items-center gap-1.5">
              Paper
              <input
                type="color"
                value={state.bgColor}
                onChange={(e) => setState((p) => ({ ...p, bgColor: e.target.value }))}
                className="w-7 h-7 rounded cursor-pointer border-0"
              />
            </label>
            <label className="flex items-center gap-1.5">
              Text
              <input
                type="color"
                value={state.textColor}
                onChange={(e) => setState((p) => ({ ...p, textColor: e.target.value }))}
                className="w-7 h-7 rounded cursor-pointer border-0"
              />
            </label>
          </div>

          {supportsBack && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, side: 'front' }))}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${state.side === 'front' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
              >
                Front Side
              </button>
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, side: 'back' }))}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${state.side === 'back' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
              >
                Back Side
              </button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          {state.side === 'front' ? (
            <>
              <input
                type="text"
                placeholder="Organization / Header"
                value={state.orgName}
                onChange={(e) => setState((p) => ({ ...p, orgName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Primary Title / Name"
                value={state.title}
                onChange={(e) => setState((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
              />
              <input
                type="text"
                placeholder="Subtitle / Role / Price"
                value={state.subtitle}
                onChange={(e) => setState((p) => ({ ...p, subtitle: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Details Line 1"
                value={state.line1}
                onChange={(e) => setState((p) => ({ ...p, line1: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Details Line 2"
                value={state.line2}
                onChange={(e) => setState((p) => ({ ...p, line2: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Badge / Tag Label (optional)"
                value={state.badgeText}
                onChange={(e) => setState((p) => ({ ...p, badgeText: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2 text-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900">
                  <span>{state.photoDataUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input type="file" accept="image/*" onChange={handleUpload('photoDataUrl')} className="sr-only" />
                </label>
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2 text-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900">
                  <span>{state.logoDataUrl ? 'Replace Logo' : 'Upload Logo'}</span>
                  <input type="file" accept="image/*" onChange={handleUpload('logoDataUrl')} className="sr-only" />
                </label>
              </div>
            </>
          ) : (
            <>
              <input
                type="text"
                placeholder="Back Header"
                value={state.backTitle}
                onChange={(e) => setState((p) => ({ ...p, backTitle: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
              />
              <textarea
                rows={4}
                value={state.backBody}
                onChange={(e) => setState((p) => ({ ...p, backBody: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </>
          )}

          {dims.w < 150 && (
            <label className="flex items-center gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="checkbox"
                checked={state.multiUpA4}
                onChange={(e) => setState((p) => ({ ...p, multiUpA4: e.target.checked }))}
              />
              Arrange {state.copiesCount} copies onto A4 Print Sheet PDF
            </label>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => void handleExportImage('png')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <FileImage className="w-3.5 h-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => void handleExportImage('jpeg')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            JPG
          </button>
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, ...getDefaultDesignState(slug) }))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Interactive Drag-and-Drop Card Canvas */}
      <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 sm:p-6">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
          <span className="inline-flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5" />
            Drag Photo, Logo, Text, or Badge directly on the canvas to reposition
          </span>
        </div>

        <div
          ref={canvasBoxRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingKey(null)}
          onPointerLeave={() => setDraggingKey(null)}
          className="mx-auto shadow-lg relative select-none overflow-hidden touch-none"
          style={{
            width: '100%',
            maxWidth: '540px',
            aspectRatio: `${dims.w} / ${dims.h}`,
            backgroundColor: state.bgColor,
            color: state.textColor,
            fontFamily: state.fontFamily,
            border:
              state.theme === 'classic'
                ? `3px solid ${state.primaryColor}`
                : state.theme === 'festive'
                ? `5px double ${state.primaryColor}`
                : '1px solid #cbd5e1',
          }}
        >
          {state.theme === 'executive' && (
            <div
              className="w-full flex items-center px-5 font-bold text-white text-xs sm:text-sm"
              style={{ height: '22%', backgroundColor: state.primaryColor }}
            >
              {state.orgName}
            </div>
          )}

          {state.theme !== 'executive' && (
            <div className="px-6 pt-4 font-bold text-xs tracking-wider uppercase" style={{ color: state.primaryColor }}>
              {state.orgName}
            </div>
          )}

          {state.side === 'back' ? (
            <div className="p-6 space-y-2 text-xs sm:text-sm">
              <div className="font-bold">{state.backTitle}</div>
              <div className="whitespace-pre-wrap text-slate-600">{state.backBody}</div>
            </div>
          ) : (
            <>
              {state.logoDataUrl && (
                <div
                  onPointerDown={() => setDraggingKey('logoPos')}
                  className="absolute cursor-move hover:ring-2 hover:ring-blue-500 rounded p-0.5"
                  style={{ left: `${state.logoPos.x}%`, top: `${state.logoPos.y}%`, height: '16%' }}
                >
                  <img
                    src={state.logoDataUrl}
                    alt="Logo"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="h-full w-auto object-contain"
                  />
                </div>
              )}

              {state.photoDataUrl && (
                <div
                  onPointerDown={() => setDraggingKey('photoPos')}
                  className="absolute cursor-move hover:ring-2 hover:ring-blue-500 rounded p-0.5"
                  style={{ left: `${state.photoPos.x}%`, top: `${state.photoPos.y}%`, height: '42%' }}
                >
                  <img
                    src={state.photoDataUrl}
                    alt="Portrait"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="h-full w-auto object-contain"
                  />
                </div>
              )}

              <div
                onPointerDown={() => setDraggingKey('textPos')}
                className="absolute cursor-move hover:ring-2 hover:ring-blue-500 rounded px-1.5 py-1 max-w-[85%]"
                style={{ left: `${state.textPos.x}%`, top: `${state.textPos.y}%` }}
              >
                <div className="font-bold text-sm sm:text-lg leading-tight">{state.title}</div>
                <div className="font-semibold text-xs sm:text-sm mt-0.5" style={{ color: state.primaryColor }}>
                  {state.subtitle}
                </div>
                <div className="text-[11px] sm:text-xs mt-1">{state.line1}</div>
                <div className="text-[11px] sm:text-xs opacity-80">{state.line2}</div>
              </div>

              {state.badgeText.trim() && (
                <div
                  onPointerDown={() => setDraggingKey('badgePos')}
                  className="absolute cursor-move hover:ring-2 hover:ring-blue-500 px-2.5 py-1 text-[10px] sm:text-xs font-bold text-white rounded"
                  style={{ left: `${state.badgePos.x}%`, top: `${state.badgePos.y}%`, backgroundColor: state.primaryColor }}
                >
                  {state.badgeText}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
