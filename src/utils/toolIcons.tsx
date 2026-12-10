import React from 'react';
import {
  Briefcase,
  Calculator,
  Clock,
  Code,
  Code2,
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Files,
  FolderArchive,
  GraduationCap,
  Image as ImageIcon,
  Images,
  Languages,
  LayoutTemplate,
  Lock,
  Mic,
  Palette,
  Pipette,
  QrCode,
  Receipt,
  ScanBarcode,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Type,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { CategorySlug, ToolMeta } from '../types/platform';

const FilePdfIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M7.5 16.5v-4h1.6a1.1 1.1 0 0 1 0 2.2H7.5" />
    <path d="M12.2 12.5v4h1a1.6 1.6 0 0 0 0-4h-1z" />
    <path d="M17 12.5h-1.8v4" />
    <path d="M15.2 14.5h1.5" />
  </svg>
);

export function CategoryIcon({
  iconName,
  className = 'w-5 h-5',
}: {
  iconName: string;
  className?: string;
}) {
  switch (iconName) {
    case 'FilePdf':
      return <FilePdfIcon className={className} />;
    case 'FileText':
      return <FileText className={className} />;
    case 'Images':
      return <Images className={className} />;
    case 'Image':
      return <ImageIcon className={className} />;
    case 'LayoutTemplate':
      return <LayoutTemplate className={className} />;
    case 'Files':
      return <Files className={className} />;
    case 'FolderArchive':
      return <FolderArchive className={className} />;
    case 'Type':
      return <Type className={className} />;
    case 'QrCode':
      return <QrCode className={className} />;
    case 'Calculator':
      return <Calculator className={className} />;
    case 'Palette':
      return <Palette className={className} />;
    case 'Code':
      return <Code className={className} />;
    case 'Code2':
      return <Code2 className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Clock':
      return <Clock className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    default:
      return <Wrench className={className} />;
  }
}

export function getCategoryAccentStyle(slug: CategorySlug): {
  iconBg: string;
  iconText: string;
  badgeBg: string;
  badgeText: string;
  shortLabel: string;
} {
  switch (slug) {
    case 'pdf-tools':
      return {
        iconBg: 'bg-rose-50 dark:bg-rose-500/12 border border-rose-200/80 dark:border-rose-400/20',
        iconText: 'text-rose-600 dark:text-rose-300',
        badgeBg: 'bg-rose-50/90 dark:bg-rose-500/12 border-rose-200/80 dark:border-rose-400/25',
        badgeText: 'text-rose-700 dark:text-rose-300',
        shortLabel: 'PDF',
      };
    case 'image-tools':
      return {
        iconBg: 'bg-sky-50 dark:bg-sky-500/12 border border-sky-200/80 dark:border-sky-400/20',
        iconText: 'text-sky-600 dark:text-sky-300',
        badgeBg: 'bg-sky-50/90 dark:bg-sky-500/12 border-sky-200/80 dark:border-sky-400/25',
        badgeText: 'text-sky-700 dark:text-sky-300',
        shortLabel: 'IMAGE',
      };
    case 'document-studio':
      return {
        iconBg: 'bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-400/25',
        iconText: 'text-indigo-600 dark:text-indigo-300',
        badgeBg: 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-200/80 dark:border-indigo-400/25',
        badgeText: 'text-indigo-700 dark:text-indigo-300',
        shortLabel: 'DOCS',
      };
    case 'file-converter':
      return {
        iconBg: 'bg-amber-50 dark:bg-amber-500/12 border border-amber-200/80 dark:border-amber-400/20',
        iconText: 'text-amber-600 dark:text-amber-300',
        badgeBg: 'bg-amber-50/90 dark:bg-amber-500/12 border-amber-200/80 dark:border-amber-400/25',
        badgeText: 'text-amber-700 dark:text-amber-300',
        shortLabel: 'FILE',
      };
    case 'text-tools':
      return {
        iconBg: 'bg-teal-50 dark:bg-teal-500/12 border border-teal-200/80 dark:border-teal-400/20',
        iconText: 'text-teal-600 dark:text-teal-300',
        badgeBg: 'bg-teal-50/90 dark:bg-teal-500/12 border-teal-200/80 dark:border-teal-400/25',
        badgeText: 'text-teal-700 dark:text-teal-300',
        shortLabel: 'TEXT',
      };
    case 'qr-barcode-studio':
      return {
        iconBg: 'bg-slate-100 dark:bg-slate-500/15 border border-slate-200 dark:border-slate-400/20',
        iconText: 'text-slate-700 dark:text-slate-200',
        badgeBg: 'bg-slate-100 dark:bg-slate-500/15 border-slate-200 dark:border-slate-400/25',
        badgeText: 'text-slate-700 dark:text-slate-300',
        shortLabel: 'QR',
      };
    case 'calculator-hub':
      return {
        iconBg: 'bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-200/80 dark:border-emerald-400/20',
        iconText: 'text-emerald-600 dark:text-emerald-300',
        badgeBg: 'bg-emerald-50/90 dark:bg-emerald-500/12 border-emerald-200/80 dark:border-emerald-400/25',
        badgeText: 'text-emerald-700 dark:text-emerald-300',
        shortLabel: 'CALC',
      };
    case 'design-studio':
      return {
        iconBg: 'bg-fuchsia-50 dark:bg-fuchsia-500/14 border border-fuchsia-200/80 dark:border-fuchsia-400/25',
        iconText: 'text-fuchsia-600 dark:text-fuchsia-300',
        badgeBg: 'bg-fuchsia-50/90 dark:bg-fuchsia-500/14 border-fuchsia-200/80 dark:border-fuchsia-400/25',
        badgeText: 'text-fuchsia-700 dark:text-fuchsia-300',
        shortLabel: 'DESIGN',
      };
    case 'developer-tools':
      return {
        iconBg: 'bg-cyan-50 dark:bg-cyan-500/12 border border-cyan-200/80 dark:border-cyan-400/20',
        iconText: 'text-cyan-700 dark:text-cyan-300',
        badgeBg: 'bg-cyan-50/90 dark:bg-cyan-500/12 border-cyan-200/80 dark:border-cyan-400/25',
        badgeText: 'text-cyan-700 dark:text-cyan-300',
        shortLabel: 'DEV',
      };
    case 'business-tools':
      return {
        iconBg: 'bg-blue-50 dark:bg-blue-500/14 border border-blue-200/80 dark:border-blue-400/25',
        iconText: 'text-blue-600 dark:text-blue-300',
        badgeBg: 'bg-blue-50/90 dark:bg-blue-500/14 border-blue-200/80 dark:border-blue-400/25',
        badgeText: 'text-blue-700 dark:text-blue-300',
        shortLabel: 'BIZ',
      };
    case 'education-tools':
      return {
        iconBg: 'bg-orange-50 dark:bg-orange-500/12 border border-orange-200/80 dark:border-orange-400/20',
        iconText: 'text-orange-600 dark:text-orange-300',
        badgeBg: 'bg-orange-50/90 dark:bg-orange-500/12 border-orange-200/80 dark:border-orange-400/25',
        badgeText: 'text-orange-700 dark:text-orange-300',
        shortLabel: 'EDU',
      };
    case 'daily-utilities':
      return {
        iconBg: 'bg-lime-50 dark:bg-lime-500/12 border border-lime-200/80 dark:border-lime-400/20',
        iconText: 'text-lime-700 dark:text-lime-300',
        badgeBg: 'bg-lime-50/90 dark:bg-lime-500/12 border-lime-200/80 dark:border-lime-400/25',
        badgeText: 'text-lime-700 dark:text-lime-300',
        shortLabel: 'UTIL',
      };
    case 'ai-tools':
      return {
        iconBg: 'bg-violet-50 dark:bg-violet-500/15 border border-violet-200/80 dark:border-violet-400/25',
        iconText: 'text-violet-600 dark:text-violet-300',
        badgeBg: 'bg-violet-50/90 dark:bg-violet-500/15 border-violet-200/80 dark:border-violet-400/25',
        badgeText: 'text-violet-700 dark:text-violet-300',
        shortLabel: 'AI',
      };
  }
}

export function ToolIcon({
  tool,
  className = 'w-4 h-4',
}: {
  tool: Pick<ToolMeta, 'slug' | 'engine' | 'category'>;
  className?: string;
}) {
  const s = tool.slug;
  if (s.includes('zip')) return <FileArchive className={className} />;
  if (s.includes('xlsx') || s.includes('csv')) return <FileSpreadsheet className={className} />;
  if (s.includes('json') || s.includes('xml') || s.includes('html') || s.includes('base64') || s.includes('url')) {
    return <FileCode2 className={className} />;
  }
  if (s.includes('protect') || s.includes('password')) return <Lock className={className} />;
  if (s.includes('color-picker')) return <Pipette className={className} />;
  if (s.includes('crop')) return <Scissors className={className} />;
  if (s.includes('compress') || s.includes('resize')) return <SlidersHorizontal className={className} />;
  if (s.includes('invoice') || s.includes('receipt') || s.includes('bill') || s.includes('salary')) {
    return <Receipt className={className} />;
  }
  if (s.includes('barcode') || s.includes('ean13') || s.includes('code128')) {
    return <ScanBarcode className={className} />;
  }
  if (s.includes('translation') || s.includes('bangla')) return <Languages className={className} />;
  if (s.includes('speech-to-text')) return <Mic className={className} />;
  if (s.includes('text-to-speech')) return <Volume2 className={className} />;
  if (s.includes('to-image') || s.includes('to-jpg') || s.includes('to-png') || s.includes('to-webp')) {
    return <FileImage className={className} />;
  }

  switch (tool.engine) {
    case 'pdf':
      return <FileText className={className} />;
    case 'image':
      return <ImageIcon className={className} />;
    case 'document':
      return <LayoutTemplate className={className} />;
    case 'qr':
      return <QrCode className={className} />;
    case 'text':
      return <Type className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'file':
      return <FolderArchive className={className} />;
  }
}
