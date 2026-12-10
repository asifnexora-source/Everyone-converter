import React, { useRef, useState } from 'react';
import { Upload, AlertCircle, FileCheck2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface FileDropZoneProps {
  accept: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSizeMb?: number;
  files: File[];
  onFilesChange: (files: File[]) => void;
  label?: string;
  helperText?: string;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  accept,
  multiple = false,
  maxFiles = 20,
  maxSizeMb,
  files,
  onFilesChange,
  label,
  helperText,
}) => {
  const { t, publicConfig } = useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveLimitMb = maxSizeMb ?? publicConfig?.siteSettings?.maxClientFileSizeMb ?? 50;

  const validateAndEmit = (incomingList: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;

    const acceptTokens = accept
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const valid: File[] = [];
    for (const file of incoming) {
      if (file.size === 0) {
        setError(t('corruptedFileError'));
        continue;
      }
      if (file.size > effectiveLimitMb * 1024 * 1024) {
        setError(t('oversizedFileError', { limit: effectiveLimitMb }));
        continue;
      }
      const ext = '.' + (file.name.split('.').pop()?.toLowerCase() || '');
      const mime = file.type.toLowerCase();
      const matches =
        acceptTokens.length === 0 ||
        acceptTokens.some((tok) => {
          if (tok === '*/*') return true;
          if (tok.endsWith('/*')) return mime.startsWith(tok.slice(0, -1));
          if (tok.startsWith('.')) return ext === tok;
          return mime === tok;
        });

      if (!matches) {
        setError(`${t('unsupportedFileError')} (${file.name})`);
        continue;
      }
      valid.push(file);
    }

    if (valid.length === 0) return;
    if (multiple) {
      const merged = [...files, ...valid].slice(0, maxFiles);
      onFilesChange(merged);
    } else {
      onFilesChange([valid[0]]);
    }
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files) validateAndEmit(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
          dragActive
            ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-500/10'
            : 'border-slate-300 dark:border-white/[0.14] bg-slate-50/70 dark:bg-[#0D0C18]/75 hover:border-violet-400 dark:hover:border-violet-400/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) validateAndEmit(e.target.files);
            e.target.value = '';
          }}
        />
        <Upload className="mx-auto h-8 w-8 text-slate-500 dark:text-slate-400" />
        <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
          {label || (multiple ? t('uploadAreaMultiple') : t('uploadAreaTitle'))}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {helperText || `Max ${effectiveLimitMb} MB per file · Accepted: ${accept}`}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((file, idx) => (
            <div
              key={`${file.name}-${file.size}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D0C18] px-3.5 py-2 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                  {file.name}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              </div>
              <button
                type="button"
                onClick={() => onFilesChange(files.filter((_, i) => i !== idx))}
                aria-label="Remove file"
                className="rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
