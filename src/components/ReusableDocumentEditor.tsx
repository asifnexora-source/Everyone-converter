import React, { useCallback, useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Download,
  FileImage,
  FolderOpen,
  Heading1,
  Heading2,
  Italic,
  Loader2,
  Printer,
  Save,
  Trash2,
  Underline,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/apiClient';
import {
  deleteLocalDraft,
  getLocalDrafts,
  LocalDocumentDraft,
  saveLocalDraft,
} from '../lib/indexedDb';
import {
  canvasToPdfBlob,
  downloadBlob,
  fromMm,
  loadImageElement,
  PhysicalUnit,
  printHtmlDocument,
  toMm,
} from '../utils/documentPdfExport';

type DocPreset = 'A4' | 'A3' | 'Legal' | 'Letter' | 'Custom';

const PRESET_MM: Record<Exclude<DocPreset, 'Custom'>, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  Legal: { w: 215.9, h: 355.6 },
  Letter: { w: 215.9, h: 279.4 },
};

interface ReusableDocumentEditorProps {
  slug: string;
}

interface EditorState {
  title: string;
  subtitle: string;
  senderInfo: string;
  recipientInfo: string;
  bodyText: string;
  footerText: string;
  fontFamily: string;
  fontSizePt: number;
  boldBody: boolean;
  italicBody: boolean;
  underlineTitle: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  headingLevel: 'h1' | 'h2';
  textColor: string;
  accentColor: string;
  bgColor: string;
  preset: DocPreset;
  unit: PhysicalUnit;
  orientation: 'portrait' | 'landscape';
  customW: number;
  customH: number;
  marginMm: number;
  imageWidthMm: number;
  imageDataUrl: string | null;
}

function getDefaultState(slug: string): EditorState {
  const base: EditorState = {
    title: 'Document Title',
    subtitle: '',
    senderInfo: '',
    recipientInfo: '',
    bodyText:
      'Enter or paste your document content here.\n\nUse the formatting toolbar above to adjust font family, size, text alignment, colors, page margins, and physical paper dimensions.',
    footerText: '',
    fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
    fontSizePt: 11,
    boldBody: false,
    italicBody: false,
    underlineTitle: false,
    align: 'left',
    headingLevel: 'h1',
    textColor: '#0f172a',
    accentColor: '#1d4ed8',
    bgColor: '#ffffff',
    preset: 'A4',
    unit: 'mm',
    orientation: 'portrait',
    customW: 210,
    customH: 297,
    marginMm: 18,
    imageWidthMm: 38,
    imageDataUrl: null,
  };

  if (slug === 'a3-document-maker') {
    return {
      ...base,
      preset: 'A3',
      title: 'A3 Large Format Document',
      subtitle: '297 × 420 mm · Print Ready Layout',
    };
  }
  if (slug === 'legal-size-maker') {
    return {
      ...base,
      preset: 'Legal',
      unit: 'in',
      title: 'Legal Agreement / Memorandum',
      subtitle: '8.5 × 14 inches · Official Legal Format',
      bodyText:
        'THIS AGREEMENT is made on [Date] between [Party A Name], located at [Party A Address], and [Party B Name], located at [Party B Address].\n\n1. Scope & Terms\nReplace this placeholder clause with your actual agreement details.\n\n2. Signatures\nParty A Signature: ______________________\nParty B Signature: ______________________',
    };
  }
  if (slug === 'letter-size-maker') {
    return {
      ...base,
      preset: 'Letter',
      unit: 'in',
      title: 'US Letter Document',
      subtitle: '8.5 × 11 inches',
    };
  }
  if (slug === 'custom-document-maker') {
    return {
      ...base,
      preset: 'Custom',
      customW: 180,
      customH: 250,
      title: 'Custom Dimensions Document',
      subtitle: 'Adjust width, height, and margins in mm, cm, or in',
    };
  }
  if (slug === 'letterhead-maker') {
    return {
      ...base,
      title: '[Your Organization Name]',
      subtitle: '123 Business Avenue · City, Country · contact@example.com · +1 (555) 000-0000',
      bodyText:
        'Date: [YYYY-MM-DD]\nRef: [Reference Number]\n\nDear [Recipient Name],\n\nWrite your official communication here. Upload your company logo from the sidebar to include it cleanly at the top of the letterhead.\n\nSincerely,\n\n[Authorized Signatory]\n[Title / Department]',
      footerText: 'Website: https://example.com · Registered Office Address',
    };
  }
  if (slug === 'job-application-letter-maker') {
    return {
      ...base,
      title: '[Your Full Name]',
      subtitle: '[City, Country] · [your.email@example.com] · [Phone Number]',
      recipientInfo: 'To,\nThe Hiring Manager\n[Company Name]\n[Company Address]',
      bodyText:
        'Date: [YYYY-MM-DD]\n\nSubject: Application for the Position of [Job Title]\n\nDear Hiring Manager,\n\nI am writing to express my strong interest in the [Job Title] opening at [Company Name]. With my academic background and practical skills in [Key Skills], I am confident in my ability to contribute effectively to your team.\n\nPlease find my resume enclosed for your review. I welcome the opportunity to discuss my application in an interview.\n\nYours faithfully,\n\n[Your Full Name]',
    };
  }
  if (slug === 'cover-letter-maker') {
    return {
      ...base,
      title: '[Your Full Name]',
      subtitle: '[Target Role] · [Email] · [Phone] · [Portfolio/LinkedIn URL]',
      recipientInfo: '[Hiring Manager Name]\n[Company Name]\n[Company Location]',
      bodyText:
        'Dear [Hiring Manager Name],\n\nWhen I learned about the [Role Title] opportunity at [Company Name], I knew my background in [Area of Expertise] aligned closely with your team goals.\n\nIn my previous work at [Organization Name], I accomplished [Key Achievement with Measurable Outcome]. I look forward to bringing the same clarity and execution focus to [Company Name].\n\nThank you for your time and consideration.\n\nWarm regards,\n[Your Full Name]',
    };
  }
  if (slug === 'business-letter-maker') {
    return {
      ...base,
      title: '[Company / Organization Name]',
      subtitle: '[Company Address] · [Email] · [Phone]',
      recipientInfo: 'To:\n[Recipient Name & Title]\n[Client / Partner Company]\n[Recipient Address]',
      bodyText:
        'Date: [YYYY-MM-DD]\nSubject: [Proposal / Official Notice / Partnership Inquiry]\n\nDear [Mr./Ms. Last Name],\n\nWe are pleased to write regarding [Topic]. Please review the enclosed terms and let us know a convenient time to finalize the next steps.\n\nBest regards,\n\n[Your Name]\n[Your Designation]',
      footerText: '[Company Name] · Confidential Business Correspondence',
    };
  }
  return base;
}

export const ReusableDocumentEditor: React.FC<ReusableDocumentEditorProps> = ({ slug }) => {
  const { user, recordToolUsage } = useApp();
  const [state, setState] = useState<EditorState>(() => getDefaultState(slug));
  const [drafts, setDrafts] = useState<LocalDocumentDraft[]>([]);
  const [cloudDrafts, setCloudDrafts] = useState<LocalDocumentDraft[]>([]);
  const [draftTitle, setDraftTitle] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setState(getDefaultState(slug));
    setDraftTitle('');
    setStatusMsg(null);
  }, [slug]);

  const loadDraftLists = useCallback(async () => {
    const local = await getLocalDrafts(slug);
    setDrafts(local);
    if (user) {
      try {
        const res = await apiFetch<{ drafts: LocalDocumentDraft[] }>(
          `/api/user/drafts?toolSlug=${encodeURIComponent(slug)}`,
        );
        setCloudDrafts(res.drafts || []);
      } catch {
        setCloudDrafts([]);
      }
    } else {
      setCloudDrafts([]);
    }
  }, [slug, user]);

  useEffect(() => {
    void loadDraftLists();
  }, [loadDraftLists]);

  const rawDims =
    state.preset === 'Custom'
      ? {
          w: Math.max(40, toMm(state.customW, state.unit)),
          h: Math.max(40, toMm(state.customH, state.unit)),
        }
      : PRESET_MM[state.preset];

  const pageWmm = state.orientation === 'landscape' ? Math.max(rawDims.w, rawDims.h) : Math.min(rawDims.w, rawDims.h);
  const pageHmm = state.orientation === 'landscape' ? Math.min(rawDims.w, rawDims.h) : Math.max(rawDims.w, rawDims.h);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusMsg('Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setState((prev) => ({ ...prev, imageDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const renderPageCanvas = async (): Promise<HTMLCanvasElement> => {
    const scalePxPerMm = 3.7795275591 * 2; // 192 DPI crisp rendering
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pageWmm * scalePxPerMm);
    canvas.height = Math.round(pageHmm * scalePxPerMm);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = state.bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const marginPx = state.marginMm * scalePxPerMm;
    const contentW = canvas.width - marginPx * 2;
    let y = marginPx;

    // Accent bar
    ctx.fillStyle = state.accentColor;
    ctx.fillRect(marginPx, y, contentW, 4 * (scalePxPerMm / 3.78));
    y += 10 * scalePxPerMm;

    // Header + optional logo/photo without stretching
    let textMaxW = contentW;
    if (state.imageDataUrl) {
      try {
        const img = await loadImageElement(state.imageDataUrl);
        const targetW = state.imageWidthMm * scalePxPerMm;
        const targetH = targetW * (img.height / img.width);
        const imgX = canvas.width - marginPx - targetW;
        ctx.drawImage(img, imgX, y, targetW, targetH);
        textMaxW = Math.max(120, contentW - targetW - 8 * scalePxPerMm);
      } catch {
        // Ignore bad image
      }
    }

    const ptToPx = (pt: number) => (pt * 96 * 2) / 72;
    const titleSizePx = ptToPx(state.headingLevel === 'h1' ? 20 : 16);
    ctx.fillStyle = state.textColor;
    ctx.font = `700 ${titleSizePx}px ${state.fontFamily}`;
    const titleX =
      state.align === 'center' ? marginPx + textMaxW / 2 : state.align === 'right' ? marginPx + textMaxW : marginPx;
    ctx.textAlign = state.align === 'center' ? 'center' : state.align === 'right' ? 'right' : 'left';
    ctx.fillText(state.title || 'Untitled Document', titleX, y + titleSizePx, textMaxW);
    if (state.underlineTitle) {
      const m = ctx.measureText(state.title || 'Untitled Document');
      const ux =
        state.align === 'center'
          ? titleX - Math.min(m.width, textMaxW) / 2
          : state.align === 'right'
          ? titleX - Math.min(m.width, textMaxW)
          : titleX;
      ctx.fillStyle = state.accentColor;
      ctx.fillRect(ux, y + titleSizePx + 4, Math.min(m.width, textMaxW), 2);
    }
    y += titleSizePx + 10;

    if (state.subtitle.trim()) {
      const subPx = ptToPx(10);
      ctx.fillStyle = state.accentColor;
      ctx.font = `500 ${subPx}px ${state.fontFamily}`;
      ctx.fillText(state.subtitle, titleX, y + subPx, textMaxW);
      y += subPx + 16;
    }

    y = Math.max(y + 12, marginPx + 42 * scalePxPerMm * (state.imageDataUrl ? 0.55 : 0));

    // Divider line
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginPx, y);
    ctx.lineTo(canvas.width - marginPx, y);
    ctx.stroke();
    y += 14 * scalePxPerMm;

    const bodyPx = ptToPx(state.fontSizePt);
    const lineHeight = bodyPx * 1.5;
    ctx.fillStyle = state.textColor;
    ctx.font = `${state.italicBody ? 'italic ' : ''}${state.boldBody ? '700' : '400'} ${bodyPx}px ${state.fontFamily}`;

    const drawWrappedBlock = (text: string) => {
      const paragraphs = text.split(/\r?\n/);
      for (const para of paragraphs) {
        if (!para.trim()) {
          y += lineHeight * 0.7;
          continue;
        }
        const words = para.split(' ');
        let line = '';
        for (const w of words) {
          const cand = line ? `${line} ${w}` : w;
          if (ctx.measureText(cand).width > contentW && line) {
            const x =
              state.align === 'center'
                ? marginPx + contentW / 2
                : state.align === 'right'
                ? marginPx + contentW
                : marginPx;
            ctx.fillText(line, x, y);
            y += lineHeight;
            line = w;
          } else {
            line = cand;
          }
        }
        if (line) {
          const x =
            state.align === 'center'
              ? marginPx + contentW / 2
              : state.align === 'right'
              ? marginPx + contentW
              : marginPx;
          ctx.fillText(line, x, y);
          y += lineHeight;
        }
      }
    };

    if (state.recipientInfo.trim()) {
      drawWrappedBlock(state.recipientInfo);
      y += lineHeight * 0.6;
    }
    drawWrappedBlock(state.bodyText);

    if (state.footerText.trim()) {
      const footPx = ptToPx(9);
      ctx.font = `400 ${footPx}px ${state.fontFamily}`;
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.fillText(state.footerText, canvas.width / 2, canvas.height - marginPx * 0.55, contentW);
    }

    return canvas;
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const canvas = await renderPageCanvas();
      const blob = await canvasToPdfBlob([canvas], pageWmm, pageHmm);
      downloadBlob(blob, `${slug}.pdf`);
      void recordToolUsage(slug, 'Exported PDF document');
    } finally {
      setExporting(false);
    }
  };

  const handleExportImage = async (fmt: 'png' | 'jpeg') => {
    setExporting(true);
    try {
      const canvas = await renderPageCanvas();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.94),
      );
      if (blob) {
        downloadBlob(blob, `${slug}.${fmt === 'jpeg' ? 'jpg' : 'png'}`);
        void recordToolUsage(slug, `Exported ${fmt.toUpperCase()} image`);
      }
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>');
    const html = `
      <div style="width:${pageWmm}mm; min-height:${pageHmm}mm; padding:${state.marginMm}mm; background:${state.bgColor}; color:${state.textColor}; font-family:${state.fontFamily}; position:relative;">
        <div style="height:3px; background:${state.accentColor}; margin-bottom:14px;"></div>
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; border-bottom:1px solid #cbd5e1; padding-bottom:12px; margin-bottom:16px;">
          <div style="flex:1; text-align:${state.align};">
            <div style="font-size:${state.headingLevel === 'h1' ? 20 : 16}pt; font-weight:700; text-decoration:${state.underlineTitle ? 'underline' : 'none'};">${esc(state.title)}</div>
            ${state.subtitle ? `<div style="font-size:10pt; color:${state.accentColor}; margin-top:4px;">${esc(state.subtitle)}</div>` : ''}
          </div>
          ${state.imageDataUrl ? `<img src="${state.imageDataUrl}" style="width:${state.imageWidthMm}mm; height:auto; object-fit:contain;" />` : ''}
        </div>
        ${state.recipientInfo ? `<div style="font-size:${state.fontSizePt}pt; margin-bottom:14px; text-align:${state.align};">${esc(state.recipientInfo)}</div>` : ''}
        <div style="font-size:${state.fontSizePt}pt; font-weight:${state.boldBody ? 700 : 400}; font-style:${state.italicBody ? 'italic' : 'normal'}; line-height:1.55; text-align:${state.align};">
          ${esc(state.bodyText)}
        </div>
        ${state.footerText ? `<div style="position:absolute; bottom:${Math.max(8, state.marginMm * 0.5)}mm; left:${state.marginMm}mm; right:${state.marginMm}mm; font-size:9pt; color:#64748b; text-align:center;">${esc(state.footerText)}</div>` : ''}
      </div>
    `;
    printHtmlDocument(state.title || slug, html, `${pageWmm}mm ${pageHmm}mm`);
    void recordToolUsage(slug, 'Printed document');
  };

  const handleSaveLocal = async () => {
    const title = draftTitle.trim() || state.title || `${slug} draft`;
    await saveLocalDraft({
      toolSlug: slug,
      title,
      data: state as unknown as Record<string, unknown>,
    });
    setStatusMsg('Draft saved to local browser storage.');
    await loadDraftLists();
  };

  const handleSaveCloud = async () => {
    if (!user) return;
    const title = draftTitle.trim() || state.title || `${slug} draft`;
    try {
      await apiFetch('/api/user/drafts', {
        method: 'POST',
        body: JSON.stringify({
          toolSlug: slug,
          title,
          data: state,
        }),
      });
      setStatusMsg('Draft saved privately to your account.');
      await loadDraftLists();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not save account draft.');
    }
  };

  const handleDeleteLocal = async (id: string) => {
    await deleteLocalDraft(id);
    await loadDraftLists();
  };

  const handleDeleteCloud = async (id: string) => {
    try {
      await apiFetch(`/api/user/drafts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadDraftLists();
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Reusable Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
        <select
          aria-label="Font family"
          value={state.fontFamily}
          onChange={(e) => setState((p) => ({ ...p, fontFamily: e.target.value }))}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
        >
          <option value="Plus Jakarta Sans, system-ui, sans-serif">Plus Jakarta Sans</option>
          <option value="Georgia, serif">Georgia Serif</option>
          <option value="'Times New Roman', Times, serif">Times New Roman</option>
          <option value="'Courier New', Courier, monospace">Courier Monospace</option>
          <option value="'Noto Sans Bengali', sans-serif">Noto Sans Bengali</option>
        </select>

        <select
          aria-label="Font size"
          value={state.fontSizePt}
          onChange={(e) => setState((p) => ({ ...p, fontSizePt: Number(e.target.value) }))}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs tabular-nums"
        >
          {[9, 10, 11, 12, 14, 16, 18, 20].map((pt) => (
            <option key={pt} value={pt}>
              {pt} pt
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 border-l border-slate-300 dark:border-slate-700 pl-2">
          <button
            type="button"
            title="Heading H1"
            onClick={() => setState((p) => ({ ...p, headingLevel: 'h1' }))}
            className={`p-1.5 rounded ${state.headingLevel === 'h1' ? 'bg-blue-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
          >
            <Heading1 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Heading H2"
            onClick={() => setState((p) => ({ ...p, headingLevel: 'h2' }))}
            className={`p-1.5 rounded ${state.headingLevel === 'h2' ? 'bg-blue-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Bold Body"
            onClick={() => setState((p) => ({ ...p, boldBody: !p.boldBody }))}
            className={`p-1.5 rounded ${state.boldBody ? 'bg-blue-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Italic Body"
            onClick={() => setState((p) => ({ ...p, italicBody: !p.italicBody }))}
            className={`p-1.5 rounded ${state.italicBody ? 'bg-blue-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Underline Heading"
            onClick={() => setState((p) => ({ ...p, underlineTitle: !p.underlineTitle }))}
            className={`p-1.5 rounded ${state.underlineTitle ? 'bg-blue-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 border-l border-slate-300 dark:border-slate-700 pl-2">
          {(['left', 'center', 'right', 'justify'] as const).map((a) => (
            <button
              key={a}
              type="button"
              title={`Align ${a}`}
              onClick={() => setState((p) => ({ ...p, align: a }))}
              className={`p-1.5 rounded ${state.align === a ? 'bg-blue-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            >
              {a === 'left' ? (
                <AlignLeft className="w-3.5 h-3.5" />
              ) : a === 'center' ? (
                <AlignCenter className="w-3.5 h-3.5" />
              ) : a === 'right' ? (
                <AlignRight className="w-3.5 h-3.5" />
              ) : (
                <AlignJustify className="w-3.5 h-3.5" />
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 border-l border-slate-300 dark:border-slate-700 pl-2 text-xs">
          <label className="flex items-center gap-1">
            Text
            <input
              type="color"
              value={state.textColor}
              onChange={(e) => setState((p) => ({ ...p, textColor: e.target.value }))}
              className="w-6 h-6 rounded border-0 cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-1">
            Accent
            <input
              type="color"
              value={state.accentColor}
              onChange={(e) => setState((p) => ({ ...p, accentColor: e.target.value }))}
              className="w-6 h-6 rounded border-0 cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-1">
            Paper
            <input
              type="color"
              value={state.bgColor}
              onChange={(e) => setState((p) => ({ ...p, bgColor: e.target.value }))}
              className="w-6 h-6 rounded border-0 cursor-pointer"
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Page Setup & Units</span>
              <span className="font-mono text-slate-500 tabular-nums">
                {fromMm(pageWmm, state.unit)} × {fromMm(pageHmm, state.unit)} {state.unit}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={state.preset}
                onChange={(e) => {
                  const p = e.target.value as DocPreset;
                  setState((prev) => ({
                    ...prev,
                    preset: p,
                    customW: p === 'Custom' ? prev.customW : fromMm(PRESET_MM[p].w, prev.unit),
                    customH: p === 'Custom' ? prev.customH : fromMm(PRESET_MM[p].h, prev.unit),
                  }));
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="Legal">Legal</option>
                <option value="Letter">Letter</option>
                <option value="Custom">Custom</option>
              </select>
              <select
                value={state.orientation}
                onChange={(e) => setState((p) => ({ ...p, orientation: e.target.value as 'portrait' | 'landscape' }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
              <select
                value={state.unit}
                onChange={(e) => {
                  const nextU = e.target.value as PhysicalUnit;
                  setState((p) => ({
                    ...p,
                    unit: nextU,
                    customW: fromMm(toMm(p.customW, p.unit), nextU),
                    customH: fromMm(toMm(p.customH, p.unit), nextU),
                  }));
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
              </select>
            </div>

            {state.preset === 'Custom' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Width ({state.unit})</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={state.customW}
                    onChange={(e) => setState((p) => ({ ...p, customW: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Height ({state.unit})</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={state.customH}
                    onChange={(e) => setState((p) => ({ ...p, customH: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Margin (mm)</label>
                <input
                  type="number"
                  min={4}
                  max={45}
                  value={state.marginMm}
                  onChange={(e) => setState((p) => ({ ...p, marginMm: Math.max(4, Math.min(45, Number(e.target.value))) }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Insert Logo / Image</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  className="block w-full text-[11px]"
                />
              </div>
            </div>

            {state.imageDataUrl && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="flex-1 flex items-center gap-2">
                  <span>Image width: {state.imageWidthMm}mm</span>
                  <input
                    type="range"
                    min={15}
                    max={80}
                    value={state.imageWidthMm}
                    onChange={(e) => setState((p) => ({ ...p, imageWidthMm: Number(e.target.value) }))}
                    className="flex-1"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setState((p) => ({ ...p, imageDataUrl: null }))}
                  className="text-red-600 hover:underline whitespace-nowrap shrink-0"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <input
              type="text"
              placeholder="Document Title / Heading"
              value={state.title}
              onChange={(e) => setState((p) => ({ ...p, title: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium"
            />
            <input
              type="text"
              placeholder="Subtitle / Contact / Tagline"
              value={state.subtitle}
              onChange={(e) => setState((p) => ({ ...p, subtitle: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            {(slug.includes('letter') || state.recipientInfo !== '') && (
              <textarea
                rows={3}
                placeholder="Recipient Block (optional)"
                value={state.recipientInfo}
                onChange={(e) => setState((p) => ({ ...p, recipientInfo: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            )}
            <textarea
              rows={9}
              placeholder="Document Body"
              value={state.bodyText}
              onChange={(e) => setState((p) => ({ ...p, bodyText: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-relaxed"
            />
            <input
              type="text"
              placeholder="Optional Footer Text"
              value={state.footerText}
              onChange={(e) => setState((p) => ({ ...p, footerText: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
          </div>

          {/* Export & Draft Actions */}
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
              onClick={() => void handleExportImage('png')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <FileImage className="w-3.5 h-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>

          {/* Drafts Panel */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="text-xs font-semibold">Saved Drafts</div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Draft name..."
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleSaveLocal()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Save Locally
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => void handleSaveCloud()}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Save Account
                </button>
              )}
            </div>

            {statusMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{statusMsg}</p>}

            {[...drafts.map((d) => ({ ...d, scope: 'Local' as const })), ...cloudDrafts.map((d) => ({ ...d, scope: 'Account' as const }))].length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {drafts.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => setState((prev) => ({ ...prev, ...(d.data as Partial<EditorState>) }))}
                      className="flex items-center gap-1.5 text-left truncate hover:text-blue-600"
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{d.title}</span>
                      <span className="text-slate-400">· Local</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete draft"
                      onClick={() => void handleDeleteLocal(d.id)}
                      className="text-red-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {cloudDrafts.map((d) => (
                  <div key={`cloud-${d.id}`} className="flex items-center justify-between gap-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => setState((prev) => ({ ...prev, ...(d.data as Partial<EditorState>) }))}
                      className="flex items-center gap-1.5 text-left truncate hover:text-blue-600"
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                      <span className="truncate">{d.title}</span>
                      <span className="text-blue-500">· Account</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete account draft"
                      onClick={() => void handleDeleteCloud(d.id)}
                      className="text-red-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Document Sheet Preview */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 sm:p-6 overflow-auto">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
            <span>Live Print Preview</span>
            <span className="font-mono tabular-nums">
              {pageWmm.toFixed(1)} × {pageHmm.toFixed(1)} mm
            </span>
          </div>
          <div
            className="mx-auto shadow-md border border-slate-300 relative overflow-hidden"
            style={{
              width: '100%',
              maxWidth: '580px',
              aspectRatio: `${pageWmm} / ${pageHmm}`,
              backgroundColor: state.bgColor,
              color: state.textColor,
              fontFamily: state.fontFamily,
              padding: `${(state.marginMm / pageWmm) * 100}%`,
            }}
          >
            <div style={{ height: '3px', backgroundColor: state.accentColor }} className="mb-3" />
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3 mb-4">
              <div className="flex-1 min-w-0" style={{ textAlign: state.align }}>
                <div
                  className="font-bold break-words"
                  style={{
                    fontSize: state.headingLevel === 'h1' ? '1.25rem' : '1.05rem',
                    textDecoration: state.underlineTitle ? 'underline' : 'none',
                  }}
                >
                  {state.title || 'Untitled Document'}
                </div>
                {state.subtitle && (
                  <div className="text-[11px] mt-1 break-words" style={{ color: state.accentColor }}>
                    {state.subtitle}
                  </div>
                )}
              </div>
              {state.imageDataUrl && (
                <img
                  src={state.imageDataUrl}
                  alt="Document asset"
                  referrerPolicy="no-referrer"
                  style={{ width: `${(state.imageWidthMm / pageWmm) * 100}%` }}
                  className="h-auto object-contain shrink-0"
                />
              )}
            </div>

            {state.recipientInfo && (
              <div
                className="whitespace-pre-wrap text-xs mb-3 leading-relaxed"
                style={{ textAlign: state.align, fontSize: `${Math.max(10, state.fontSizePt)}px` }}
              >
                {state.recipientInfo}
              </div>
            )}

            <div
              className="whitespace-pre-wrap leading-relaxed break-words"
              style={{
                textAlign: state.align,
                fontSize: `${Math.max(10, state.fontSizePt)}px`,
                fontWeight: state.boldBody ? 700 : 400,
                fontStyle: state.italicBody ? 'italic' : 'normal',
              }}
            >
              {state.bodyText}
            </div>

            {state.footerText && (
              <div className="absolute bottom-3 left-6 right-6 text-center text-[10px] text-slate-500 truncate">
                {state.footerText}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
