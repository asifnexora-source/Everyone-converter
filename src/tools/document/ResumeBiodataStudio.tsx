import React, { useCallback, useEffect, useState } from 'react';
import { Download, FolderOpen, Loader2, Printer, Save, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/apiClient';
import { deleteLocalDraft, getLocalDrafts, LocalDocumentDraft, saveLocalDraft } from '../../lib/indexedDb';
import { canvasToPdfBlob, downloadBlob, loadImageElement, printHtmlDocument } from '../../utils/documentPdfExport';

interface ResumeBiodataStudioProps {
  slug: string;
}

type ResumeTemplate = 'classic' | 'modern' | 'sidebar';

interface ResumeState {
  template: ResumeTemplate;
  fontFamily: string;
  accentColor: string;
  paperSize: 'A4' | 'Letter';
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  summaryTitle: string;
  summary: string;
  section1Title: string;
  section1Body: string;
  section2Title: string;
  section2Body: string;
  section3Title: string;
  section3Body: string;
  photoDataUrl: string | null;
}

function getPresetForSlug(slug: string): ResumeState {
  const isMarriage = slug === 'marriage-biodata-maker';
  const isPersonalBiodata = slug === 'personal-biodata-maker' || slug === 'biodata-maker';
  const isStudent = slug === 'student-resume-maker' || slug === 'fresher-resume-maker';
  const isExperience = slug === 'experience-resume-maker' || slug === 'professional-resume-builder';
  const isCv = slug === 'cv-maker';

  if (isMarriage) {
    return {
      template: 'modern',
      fontFamily: 'Georgia, serif',
      accentColor: '#9f1239',
      paperSize: 'A4',
      fullName: '[Full Name]',
      headline: 'Marriage Biodata',
      email: '[contact@example.com]',
      phone: '[+880 1700-000000]',
      location: '[City, Country]',
      summaryTitle: 'About',
      summary: 'Brief personal introduction, values, and background details.',
      section1Title: 'Personal Details',
      section1Body:
        'Date of Birth: [DD Month YYYY]\nHeight: [e.g. 5 ft 6 in]\nEducation: [Degree & Institution]\nProfession: [Occupation & Employer]',
      section2Title: 'Family Details',
      section2Body:
        'Father: [Father Name & Occupation]\nMother: [Mother Name & Occupation]\nSiblings: [Details]\nPermanent Address: [Home District / Address]',
      section3Title: 'Expectations & Contact',
      section3Body: 'Looking for an educated, caring, and family-oriented partner.\nGuardian Contact: [Phone Number]',
      photoDataUrl: null,
    };
  }

  if (isPersonalBiodata) {
    return {
      template: 'classic',
      fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
      accentColor: '#1d4ed8',
      paperSize: 'A4',
      fullName: '[Your Full Name]',
      headline: 'Personal Biodata',
      email: '[email@example.com]',
      phone: '[Phone Number]',
      location: '[Present Address]',
      summaryTitle: 'Career Objective',
      summary: 'Concise statement of personal goals and background.',
      section1Title: 'Personal Information',
      section1Body:
        'Date of Birth: [DD/MM/YYYY]\nNationality: [Nationality]\nLanguages Known: [Bengali, English]\nPermanent Address: [Address]',
      section2Title: 'Academic Qualifications',
      section2Body: '[Degree / Certificate] — [Institution], [Year]\n[Secondary School] — [Board], [Year]',
      section3Title: 'Skills & References',
      section3Body: 'Skills: [Communication, Office Tools, Technical Skills]\nDeclaration: I hereby declare that the information above is accurate.',
      photoDataUrl: null,
    };
  }

  if (isStudent) {
    return {
      template: 'modern',
      fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
      accentColor: '#0f766e',
      paperSize: 'A4',
      fullName: '[Student Full Name]',
      headline: slug === 'fresher-resume-maker' ? 'Graduate Fresher · Entry-Level Candidate' : 'Undergraduate Student',
      email: '[student@example.com]',
      phone: '[+1 555-000-0000]',
      location: '[City, Country]',
      summaryTitle: 'Career Objective',
      summary: 'Motivated graduate seeking an entry-level role to apply foundational engineering and problem-solving skills.',
      section1Title: 'Education',
      section1Body: '[B.Sc. / B.A. in Subject] — [University Name] (Expected [Year])\nRelevant Coursework: [Course 1, Course 2, Course 3]',
      section2Title: 'Academic Projects & Internships',
      section2Body: '[Project Name]\n• Built [brief description of what you built and achieved].\n\n[Internship / Volunteer Role] — [Organization]\n• Assisted with [task].',
      section3Title: 'Technical & Soft Skills',
      section3Body: 'Skills: [Skill A, Skill B, Skill C]\nCertifications: [Certificate Name]',
      photoDataUrl: null,
    };
  }

  return {
    template: isExperience ? 'sidebar' : isCv ? 'classic' : 'modern',
    fontFamily: isCv ? 'Georgia, serif' : 'Plus Jakarta Sans, system-ui, sans-serif',
    accentColor: '#1e3a8a',
    paperSize: 'A4',
    fullName: '[Your Full Name]',
    headline: isCv ? '[Academic / Research Title]' : '[Professional Role Title]',
    email: '[you@example.com]',
    phone: '[+1 555-000-0000]',
    location: '[City, Country]',
    summaryTitle: isCv ? 'Research & Academic Profile' : 'Professional Summary',
    summary:
      'Summarize your core expertise, years of experience, and primary impact in 2–3 focused sentences.',
    section1Title: isCv ? 'Academic Appointments & Experience' : 'Work Experience',
    section1Body:
      '[Job Title] — [Company Name] ([Start Year]–Present)\n• [Quantified accomplishment or system delivered]\n• [Cross-functional leadership or optimization impact]',
    section2Title: 'Education',
    section2Body: '[Degree Name] — [University Name] ([Graduation Year])',
    section3Title: isCv ? 'Publications & Skills' : 'Core Skills & Certifications',
    section3Body: 'Skills: [List primary tools, frameworks, or domain competencies]',
    photoDataUrl: null,
  };
}

export const ResumeBiodataStudio: React.FC<ResumeBiodataStudioProps> = ({ slug }) => {
  const { user, recordToolUsage } = useApp();
  const [state, setState] = useState<ResumeState>(() => getPresetForSlug(slug));
  const [drafts, setDrafts] = useState<LocalDocumentDraft[]>([]);
  const [cloudDrafts, setCloudDrafts] = useState<LocalDocumentDraft[]>([]);
  const [draftName, setDraftName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setState(getPresetForSlug(slug));
    setStatusMsg(null);
  }, [slug]);

  const loadDrafts = useCallback(async () => {
    setDrafts(await getLocalDrafts(slug));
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
    void loadDrafts();
  }, [loadDrafts]);

  const pageWmm = state.paperSize === 'A4' ? 210 : 215.9;
  const pageHmm = state.paperSize === 'A4' ? 297 : 279.4;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setState((p) => ({ ...p, photoDataUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const renderCanvas = async (): Promise<HTMLCanvasElement> => {
    const scale = 3.7795275591 * 2; // 192 DPI
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pageWmm * scale);
    canvas.height = Math.round(pageHmm * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const margin = 15 * scale;
    const isSidebar = state.template === 'sidebar';
    const sidebarW = isSidebar ? 58 * scale : 0;

    if (isSidebar) {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, sidebarW + margin, canvas.height);
      ctx.fillStyle = state.accentColor;
      ctx.fillRect(0, 0, 5 * scale, canvas.height);
    } else if (state.template === 'modern') {
      ctx.fillStyle = state.accentColor;
      ctx.fillRect(0, 0, canvas.width, 6 * scale);
    }

    const drawWrapped = (text: string, x: number, startY: number, maxW: number, font: string, color: string, lh: number): number => {
      ctx.font = font;
      ctx.fillStyle = color;
      let cy = startY;
      for (const para of text.split(/\r?\n/)) {
        if (!para.trim()) {
          cy += lh * 0.65;
          continue;
        }
        let line = '';
        for (const w of para.split(' ')) {
          const cand = line ? `${line} ${w}` : w;
          if (ctx.measureText(cand).width > maxW && line) {
            ctx.fillText(line, x, cy);
            cy += lh;
            line = w;
          } else {
            line = cand;
          }
        }
        if (line) {
          ctx.fillText(line, x, cy);
          cy += lh;
        }
      }
      return cy;
    };

    if (isSidebar) {
      let sy = margin + 4 * scale;
      if (state.photoDataUrl) {
        try {
          const img = await loadImageElement(state.photoDataUrl);
          const box = 34 * scale;
          const sc = Math.min(box / img.width, box / img.height);
          ctx.drawImage(img, margin, sy, img.width * sc, img.height * sc);
          sy += img.height * sc + 8 * scale;
        } catch {
          // ignore
        }
      }
      sy = drawWrapped(`${state.email}\n${state.phone}\n${state.location}`, margin, sy + 12, sidebarW - 6 * scale, `400 22px ${state.fontFamily}`, '#334155', 30);
      sy += 16 * scale;
      ctx.font = `700 24px ${state.fontFamily}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(state.section3Title.toUpperCase(), margin, sy);
      sy += 28;
      drawWrapped(state.section3Body, margin, sy, sidebarW - 6 * scale, `400 22px ${state.fontFamily}`, '#334155', 30);

      const mainX = sidebarW + margin + 8 * scale;
      const mainW = canvas.width - mainX - margin;
      let my = margin + 10 * scale;
      ctx.font = `700 46px ${state.fontFamily}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(state.fullName, mainX, my, mainW);
      my += 36;
      ctx.font = `600 28px ${state.fontFamily}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(state.headline, mainX, my, mainW);
      my += 36;

      for (const [title, body] of [
        [state.summaryTitle, state.summary],
        [state.section1Title, state.section1Body],
        [state.section2Title, state.section2Body],
      ]) {
        ctx.font = `700 26px ${state.fontFamily}`;
        ctx.fillStyle = state.accentColor;
        ctx.fillText(title.toUpperCase(), mainX, my);
        my += 8;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(mainX, my, mainW, 2);
        my += 28;
        my = drawWrapped(body, mainX, my, mainW, `400 23px ${state.fontFamily}`, '#1e293b', 33);
        my += 20;
      }
    } else {
      let y = margin + 12 * scale;
      let headerMaxW = canvas.width - margin * 2;
      if (state.photoDataUrl) {
        try {
          const img = await loadImageElement(state.photoDataUrl);
          const box = 30 * scale;
          const sc = Math.min(box / img.width, box / img.height);
          const dw = img.width * sc;
          const dh = img.height * sc;
          ctx.drawImage(img, canvas.width - margin - dw, margin + 6 * scale, dw, dh);
          headerMaxW -= dw + 10 * scale;
        } catch {
          // ignore
        }
      }

      ctx.font = `700 46px ${state.fontFamily}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(state.fullName, margin, y, headerMaxW);
      y += 34;
      ctx.font = `600 26px ${state.fontFamily}`;
      ctx.fillStyle = state.accentColor;
      ctx.fillText(state.headline, margin, y, headerMaxW);
      y += 30;
      ctx.font = `400 22px ${state.fontFamily}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(`${state.email} · ${state.phone} · ${state.location}`, margin, y, headerMaxW);
      y = Math.max(y + 24, margin + 38 * scale);

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(margin, y, canvas.width - margin * 2, 2);
      y += 34;

      const contentW = canvas.width - margin * 2;
      for (const [title, body] of [
        [state.summaryTitle, state.summary],
        [state.section1Title, state.section1Body],
        [state.section2Title, state.section2Body],
        [state.section3Title, state.section3Body],
      ]) {
        ctx.font = `700 26px ${state.fontFamily}`;
        ctx.fillStyle = state.accentColor;
        ctx.fillText(title.toUpperCase(), margin, y);
        y += 10;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(margin, y, contentW, 2);
        y += 28;
        y = drawWrapped(body, margin, y, contentW, `400 23px ${state.fontFamily}`, '#1e293b', 33);
        y += 22;
      }
    }

    return canvas;
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const canvas = await renderCanvas();
      const blob = await canvasToPdfBlob([canvas], pageWmm, pageHmm);
      downloadBlob(blob, `${slug}.pdf`);
      void recordToolUsage(slug, 'Exported Resume/Biodata PDF');
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>');
    const html = `
      <div style="width:${pageWmm}mm; min-height:${pageHmm}mm; padding:15mm; font-family:${state.fontFamily}; color:#0f172a; border-top:6px solid ${state.accentColor};">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:1px solid #cbd5e1; padding-bottom:12px; margin-bottom:16px;">
          <div>
            <div style="font-size:20pt; font-weight:700;">${esc(state.fullName)}</div>
            <div style="font-size:11pt; font-weight:600; color:${state.accentColor}; margin-top:2px;">${esc(state.headline)}</div>
            <div style="font-size:9.5pt; color:#475569; margin-top:6px;">${esc(state.email)} · ${esc(state.phone)} · ${esc(state.location)}</div>
          </div>
          ${state.photoDataUrl ? `<img src="${state.photoDataUrl}" style="width:28mm; height:auto; object-fit:contain;" />` : ''}
        </div>
        ${[
          [state.summaryTitle, state.summary],
          [state.section1Title, state.section1Body],
          [state.section2Title, state.section2Body],
          [state.section3Title, state.section3Body],
        ]
          .map(
            ([t, b]) => `
          <div style="margin-bottom:14px;">
            <div style="font-size:10.5pt; font-weight:700; color:${state.accentColor}; border-bottom:1px solid #e2e8f0; padding-bottom:3px; margin-bottom:6px; text-transform:uppercase;">${esc(t)}</div>
            <div style="font-size:10pt; line-height:1.5;">${esc(b)}</div>
          </div>`,
          )
          .join('')}
      </div>`;
    printHtmlDocument(state.fullName || slug, html, `${pageWmm}mm ${pageHmm}mm`);
    void recordToolUsage(slug, 'Printed Resume/Biodata');
  };

  const handleSaveLocal = async () => {
    await saveLocalDraft({
      toolSlug: slug,
      title: draftName.trim() || `${state.fullName} (${slug})`,
      data: state as unknown as Record<string, unknown>,
    });
    setStatusMsg('Saved draft locally in browser storage.');
    await loadDrafts();
  };

  const handleSaveCloud = async () => {
    if (!user) return;
    try {
      await apiFetch('/api/user/drafts', {
        method: 'POST',
        body: JSON.stringify({
          toolSlug: slug,
          title: draftName.trim() || `${state.fullName} (${slug})`,
          data: state,
        }),
      });
      setStatusMsg('Saved draft privately to your account.');
      await loadDrafts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save draft.');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-5 space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
          <div className="text-xs font-semibold">Template, Font & Color</div>
          <div className="grid grid-cols-3 gap-2">
            {(['classic', 'modern', 'sidebar'] as ResumeTemplate[]).map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => setState((p) => ({ ...p, template: tpl }))}
                className={`rounded-lg py-1.5 text-xs font-medium capitalize border ${
                  state.template === tpl
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                }`}
              >
                {tpl}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={state.fontFamily}
              onChange={(e) => setState((p) => ({ ...p, fontFamily: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs col-span-2"
            >
              <option value="Plus Jakarta Sans, system-ui, sans-serif">Plus Jakarta Sans</option>
              <option value="Georgia, serif">Georgia Serif</option>
              <option value="'Times New Roman', Times, serif">Times New Roman</option>
              <option value="'Noto Sans Bengali', sans-serif">Noto Sans Bengali</option>
            </select>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Accent color"
                value={state.accentColor}
                onChange={(e) => setState((p) => ({ ...p, accentColor: e.target.value }))}
                className="w-8 h-8 rounded cursor-pointer border-0"
              />
              <select
                value={state.paperSize}
                onChange={(e) => setState((p) => ({ ...p, paperSize: e.target.value as 'A4' | 'Letter' }))}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1.5 text-xs"
              >
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="Full Name"
              value={state.fullName}
              onChange={(e) => setState((p) => ({ ...p, fullName: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Headline / Role"
              value={state.headline}
              onChange={(e) => setState((p) => ({ ...p, headline: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Email"
              value={state.email}
              onChange={(e) => setState((p) => ({ ...p, email: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Phone"
              value={state.phone}
              onChange={(e) => setState((p) => ({ ...p, phone: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="text"
              placeholder="Location"
              value={state.location}
              onChange={(e) => setState((p) => ({ ...p, location: e.target.value }))}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            <label className="text-xs text-blue-600 cursor-pointer whitespace-nowrap shrink-0">
              <span>{state.photoDataUrl ? 'Change Photo' : 'Add Photo'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="sr-only" />
            </label>
          </div>
          <div>
            <input
              type="text"
              value={state.summaryTitle}
              onChange={(e) => setState((p) => ({ ...p, summaryTitle: e.target.value }))}
              className="w-full font-semibold text-xs mb-1 bg-transparent border-b border-slate-200 dark:border-slate-800 pb-0.5"
            />
            <textarea
              rows={2}
              value={state.summary}
              onChange={(e) => setState((p) => ({ ...p, summary: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
          </div>
          {[
            ['section1Title', 'section1Body', 4] as const,
            ['section2Title', 'section2Body', 3] as const,
            ['section3Title', 'section3Body', 3] as const,
          ].map(([titleKey, bodyKey, rows]) => (
            <div key={titleKey}>
              <input
                type="text"
                value={state[titleKey]}
                onChange={(e) => setState((p) => ({ ...p, [titleKey]: e.target.value }))}
                className="w-full font-semibold text-xs mb-1 bg-transparent border-b border-slate-200 dark:border-slate-800 pb-0.5"
              />
              <textarea
                rows={rows}
                value={state[bodyKey]}
                onChange={(e) => setState((p) => ({ ...p, [bodyKey]: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download {state.paperSize} PDF
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="text-xs font-semibold">Drafts</div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Draft label"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleSaveLocal()}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              Save Local
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void handleSaveCloud()}
                className="rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
              >
                Save Account
              </button>
            )}
          </div>
          {statusMsg && <p className="text-xs text-emerald-600">{statusMsg}</p>}
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {drafts.map((d) => (
              <div key={d.id} className="flex items-center justify-between text-xs border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, ...(d.data as Partial<ResumeState>) }))}
                  className="flex items-center gap-1.5 truncate hover:text-blue-600"
                >
                  <FolderOpen className="w-3 h-3 shrink-0" />
                  <span className="truncate">{d.title}</span>
                  <span className="text-slate-400">· Local</span>
                </button>
                <button
                  type="button"
                  aria-label="Delete draft"
                  onClick={() => void deleteLocalDraft(d.id).then(loadDrafts)}
                  className="text-red-500 p-1"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            {cloudDrafts.map((d) => (
              <div key={`c-${d.id}`} className="flex items-center justify-between text-xs border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, ...(d.data as Partial<ResumeState>) }))}
                  className="flex items-center gap-1.5 truncate hover:text-blue-600"
                >
                  <FolderOpen className="w-3 h-3 shrink-0 text-blue-600" />
                  <span className="truncate">{d.title}</span>
                  <span className="text-blue-500">· Account</span>
                </button>
                <button
                  type="button"
                  aria-label="Delete account draft"
                  onClick={() =>
                    void apiFetch(`/api/user/drafts/${encodeURIComponent(d.id)}`, { method: 'DELETE' }).then(loadDrafts)
                  }
                  className="text-red-500 p-1"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 sm:p-6 overflow-auto">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
          <span>Live {state.paperSize} Preview ({state.template} template)</span>
          <span className="font-mono tabular-nums">
            {pageWmm} × {pageHmm} mm
          </span>
        </div>
        <div
          className="mx-auto bg-white text-slate-900 shadow-md border border-slate-300 overflow-hidden"
          style={{
            width: '100%',
            maxWidth: '580px',
            aspectRatio: `${pageWmm} / ${pageHmm}`,
            fontFamily: state.fontFamily,
            borderTop: state.template === 'modern' ? `6px solid ${state.accentColor}` : undefined,
          }}
        >
          {state.template === 'sidebar' ? (
            <div className="grid grid-cols-12 h-full">
              <div
                className="col-span-4 bg-slate-100 p-4 space-y-4 text-[11px]"
                style={{ borderLeft: `5px solid ${state.accentColor}` }}
              >
                {state.photoDataUrl && (
                  <img
                    src={state.photoDataUrl}
                    alt="Profile"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 object-contain rounded border border-slate-200 bg-white"
                  />
                )}
                <div className="space-y-1 text-slate-600 break-words">
                  <div>{state.email}</div>
                  <div>{state.phone}</div>
                  <div>{state.location}</div>
                </div>
                <div>
                  <h4 className="font-bold uppercase text-[10px] mb-1" style={{ color: state.accentColor }}>
                    {state.section3Title}
                  </h4>
                  <div className="whitespace-pre-wrap text-slate-700 leading-relaxed">{state.section3Body}</div>
                </div>
              </div>
              <div className="col-span-8 p-5 space-y-3 text-xs">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{state.fullName}</h2>
                  <div className="font-semibold" style={{ color: state.accentColor }}>
                    {state.headline}
                  </div>
                </div>
                {[
                  [state.summaryTitle, state.summary],
                  [state.section1Title, state.section1Body],
                  [state.section2Title, state.section2Body],
                ].map(([title, body]) => (
                  <div key={title}>
                    <h4 className="font-bold uppercase text-[10px] border-b border-slate-200 pb-0.5 mb-1" style={{ color: state.accentColor }}>
                      {title}
                    </h4>
                    <div className="whitespace-pre-wrap text-slate-700 leading-relaxed">{body}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{state.fullName}</h2>
                  <div className="font-semibold" style={{ color: state.accentColor }}>
                    {state.headline}
                  </div>
                  <div className="mt-1 text-slate-500">
                    {state.email} · {state.phone} · {state.location}
                  </div>
                </div>
                {state.photoDataUrl && (
                  <img
                    src={state.photoDataUrl}
                    alt="Portrait"
                    referrerPolicy="no-referrer"
                    className="h-20 w-20 object-contain rounded border border-slate-200 shrink-0"
                  />
                )}
              </div>
              {[
                [state.summaryTitle, state.summary],
                [state.section1Title, state.section1Body],
                [state.section2Title, state.section2Body],
                [state.section3Title, state.section3Body],
              ].map(([title, body]) => (
                <div key={title}>
                  <h4 className="font-bold uppercase text-[10px] border-b border-slate-200 pb-0.5 mb-1" style={{ color: state.accentColor }}>
                    {title}
                  </h4>
                  <div className="whitespace-pre-wrap text-slate-700 leading-relaxed">{body}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
