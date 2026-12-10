import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  RotateCcw,
  Loader2,
  AlertCircle,
  XCircle,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  Printer,
  Pipette,
} from 'lucide-react';
import { FileDropZone } from '../components/FileDropZone';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode } from '../context/WorkspaceModeContext';
import {
  inspectImageBinary,
  InspectedImageInfo,
  processImageWithWorker,
} from '../lib/imageProcessor';

interface ImageToolsWorkspaceProps {
  slug: string;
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

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function formatSizeKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

const INSPECTION_SLUGS = new Set([
  'image-dpi-info',
  'image-metadata-viewer',
  'image-format-info',
  'image-dimension-checker',
]);

export const ImageToolsWorkspace: React.FC<ImageToolsWorkspaceProps> = ({ slug }) => {
  const { t, recordToolUsage } = useApp();
  const { mode: workspaceMode } = useWorkspaceMode();
  const [liveCompareView, setLiveCompareView] = useState<'split' | 'after' | 'before'>('split');
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [inspected, setInspected] = useState<InspectedImageInfo | null>(null);

  // Output state
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputMeta, setOutputMeta] = useState<{ width?: number; height?: number; name: string } | null>(null);

  // Processing state
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Resize controls
  const [targetW, setTargetW] = useState<number>(800);
  const [targetH, setTargetH] = useState<number>(600);
  const [lockAspect, setLockAspect] = useState(true);
  const [resizeScalePct, setResizeScalePct] = useState<number>(100);
  const [resizePreset, setResizePreset] = useState<string>('custom');

  // Quality & format controls
  const [quality, setQuality] = useState<number>(82);
  const [targetFormat, setTargetFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/webp');
  const [compressFormat, setCompressFormat] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');
  const [effectFormat, setEffectFormat] = useState<'auto' | 'image/jpeg' | 'image/png' | 'image/webp'>('auto');
  const [bgHex, setBgHex] = useState<string>('#ffffff');
  const [rotateDeg, setRotateDeg] = useState<number>(90);
  const [flipH, setFlipH] = useState<boolean>(true);
  const [flipV, setFlipV] = useState<boolean>(false);

  // Crop bounds
  const [cropX, setCropX] = useState<number>(0);
  const [cropY, setCropY] = useState<number>(0);
  const [cropW, setCropW] = useState<number>(400);
  const [cropH, setCropH] = useState<number>(400);

  // Effects: Blur, Border, Watermark
  const [blurRadius, setBlurRadius] = useState<number>(6);
  const [borderSizePx, setBorderSizePx] = useState<number>(24);
  const [borderColor, setBorderColor] = useState<string>('#0f172a');
  const [borderMatPx, setBorderMatPx] = useState<number>(0);
  const [borderMatColor, setBorderMatColor] = useState<string>('#ffffff');
  const [wmText, setWmText] = useState<string>('© Everything Converter');
  const [wmOpacity, setWmOpacity] = useState<number>(0.45);
  const [wmSizePx, setWmSizePx] = useState<number>(36);
  const [wmColor, setWmColor] = useState<string>('#ffffff');
  const [wmPosition, setWmPosition] = useState<'center' | 'diagonal' | 'bottom-right' | 'bottom-left' | 'top-left' | 'tiled'>('bottom-right');

  // PDF page settings
  const [pdfPageMode, setPdfPageMode] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [pdfMarginMm, setPdfMarginMm] = useState<number>(10);

  // Passport & Signature Sheet settings
  const [photoPreset, setPhotoPreset] = useState<'35x45' | '2x2in' | '35x35' | 'custom'>('35x45');
  const [customPhotoWmm, setCustomPhotoWmm] = useState<number>(40);
  const [customPhotoHmm, setCustomPhotoHmm] = useState<number>(50);
  const [sheetSize, setSheetSize] = useState<'a4' | '4x6in' | 'letter' | 'custom'>('a4');
  const [customPaperWmm, setCustomPaperWmm] = useState<number>(210);
  const [customPaperHmm, setCustomPaperHmm] = useState<number>(297);
  const [photoCopies, setPhotoCopies] = useState<number>(8);
  const [sheetGapMm, setSheetGapMm] = useState<number>(4);
  const [sheetMarginMm, setSheetMarginMm] = useState<number>(10);
  const [showPrintPreview, setShowPrintPreview] = useState<boolean>(false);
  const [sigWidthMm, setSigWidthMm] = useState<number>(50);
  const [sigHeightMm, setSigHeightMm] = useState<number>(20);
  const [sigCopies, setSigCopies] = useState<number>(10);

  // Color Picker state
  const colorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pickedColor, setPickedColor] = useState<{ hex: string; rgb: string; hsl: string; x: number; y: number } | null>(null);
  const [colorPalette, setColorPalette] = useState<string[]>([]);

  // Collage Maker state
  const [collageLayout, setCollageLayout] = useState<'auto' | '2x1' | '1x2' | '2x2' | '3x2' | '3x3'>('2x2');
  const [collageWidthPx, setCollageWidthPx] = useState<number>(1600);
  const [collageGapPx, setCollageGapPx] = useState<number>(16);
  const [collageBgHex, setCollageBgHex] = useState<string>('#ffffff');
  const [collageFit, setCollageFit] = useState<'cover' | 'contain'>('cover');
  const [collageFormat, setCollageFormat] = useState<'image/png' | 'image/jpeg'>('image/jpeg');

  const isMultiFile = slug === 'multi-image-to-pdf' || slug === 'image-collage-maker';
  const isInspectionTool = INSPECTION_SLUGS.has(slug);

  useEffect(() => {
    setFiles([]);
    resetOutput();
    setError(null);
    setPickedColor(null);
    setColorPalette([]);
    setShowPrintPreview(false);
    if (slug === 'image-compress') {
      setCompressFormat('image/jpeg');
      setQuality(75);
    } else if (slug === 'webp-to-jpg' || slug === 'png-to-jpg') {
      setQuality(88);
    } else if (slug === 'jpg-to-webp' || slug === 'png-to-webp') {
      setQuality(85);
    }
  }, [slug]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  // Populate interactive Color Picker canvas when image loads
  useEffect(() => {
    if (slug !== 'image-color-picker' || !previewUrl || !naturalSize.w) return;
    const canvas = colorCanvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0);
      }
    };
    img.src = previewUrl;
  }, [slug, previewUrl, naturalSize]);

  const resetOutput = () => {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setOutputBlob(null);
    setOutputUrl(null);
    setOutputMeta(null);
    setProgressText('');
  };

  const getAcceptForSlug = (): string => {
    if (slug === 'jpg-to-png' || slug === 'jpg-to-webp') return 'image/jpeg,.jpg,.jpeg';
    if (slug === 'png-to-jpg' || slug === 'png-to-webp') return 'image/png,.png';
    if (slug === 'webp-to-jpg') return 'image/webp,.webp';
    return 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
  };

  const handleFilesChange = async (next: File[]) => {
    setFiles(next);
    resetOutput();
    setError(null);
    setPickedColor(null);

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (next.length === 0) {
      setPreviewUrl(null);
      setNaturalSize({ w: 0, h: 0 });
      setInspected(null);
      return;
    }

    const first = next[0];
    const url = URL.createObjectURL(first);
    setPreviewUrl(url);

    const img = new Image();
    img.onload = () => {
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      setTargetW(img.naturalWidth);
      setTargetH(img.naturalHeight);
      setResizeScalePct(100);
      setResizePreset('custom');
      setCropX(0);
      setCropY(0);
      setCropW(Math.max(10, Math.round(img.naturalWidth * 0.8)));
      setCropH(Math.max(10, Math.round(img.naturalHeight * 0.8)));
      if (slug === 'image-compress') {
        if (first.type === 'image/webp') setCompressFormat('image/webp');
        else setCompressFormat('image/jpeg');
      }
    };
    img.onerror = () => {
      setError(t('corruptedFileError'));
    };
    img.src = url;

    if (INSPECTION_SLUGS.has(slug)) {
      const info = await inspectImageBinary(first);
      setInspected(info);
      void recordToolUsage(slug, `Inspected ${first.name}`);
    }
  };

  const applyAspectCrop = (ratioW: number, ratioH: number) => {
    if (!naturalSize.w || !naturalSize.h) return;
    const maxW = naturalSize.w;
    const maxH = naturalSize.h;
    let w = maxW;
    let h = Math.round((w * ratioH) / ratioW);
    if (h > maxH) {
      h = maxH;
      w = Math.round((h * ratioW) / ratioH);
    }
    setCropW(w);
    setCropH(h);
    setCropX(Math.round((maxW - w) / 2));
    setCropY(Math.round((maxH - h) / 2));
  };

  const applyResizePreset = (preset: string) => {
    setResizePreset(preset);
    const presets: Record<string, [number, number]> = {
      'ig-square': [1080, 1080],
      'hd-720': [1280, 720],
      'fhd-1080': [1920, 1080],
      'story-916': [1080, 1920],
      'thumb-640': [640, 360],
      'a4-150dpi': [1240, 1754],
    };
    const dims = presets[preset];
    if (dims) {
      setTargetW(dims[0]);
      setTargetH(dims[1]);
      setLockAspect(false);
    } else if (naturalSize.w > 0) {
      setTargetW(naturalSize.w);
      setTargetH(naturalSize.h);
    }
  };

  const resolveSheetMm = (): { wMm: number; hMm: number } => {
    if (slug === 'signature-sheet') return { wMm: 210, hMm: 297 };
    if (sheetSize === '4x6in') return { wMm: 152.4, hMm: 101.6 };
    if (sheetSize === 'letter') return { wMm: 215.9, hMm: 279.4 };
    if (sheetSize === 'custom') {
      return {
        wMm: Math.max(50, Math.min(600, customPaperWmm || 210)),
        hMm: Math.max(50, Math.min(600, customPaperHmm || 297)),
      };
    }
    return { wMm: 210, hMm: 297 };
  };

  const resolveOutputMimeForEffect = (first: File): 'image/jpeg' | 'image/png' | 'image/webp' => {
    if (effectFormat !== 'auto') return effectFormat;
    if (first.type === 'image/png') return 'image/png';
    if (first.type === 'image/webp') return 'image/webp';
    return 'image/jpeg';
  };

  const handleSamplePixel = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = colorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height)));
    const pixel = ctx.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
    const rgb = `rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`;
    const hsl = rgbToHsl(pixel[0], pixel[1], pixel[2]);
    setPickedColor({ hex, rgb, hsl, x, y });
    setColorPalette((prev) => (prev[0] === hex ? prev : [hex, ...prev.filter((c) => c !== hex)].slice(0, 12)));
    void recordToolUsage(slug, `Picked color ${hex}`);
  };

  const copyText = (key: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleRun = async (runOptions?: { silent?: boolean }) => {
    if (files.length === 0) {
      if (!runOptions?.silent) setError(t('noFileError'));
      return;
    }

    abortRef.current?.abort();
    setError(null);
    if (!runOptions?.silent) {
      resetOutput();
    }
    setProcessing(true);
    setProgressText(t('processing'));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const first = files[0];
      const baseName = first.name.replace(/\.[^.]+$/, '');

      if (slug === 'image-resize') {
        if (targetW <= 0 || targetH <= 0 || targetW > 12000 || targetH > 12000) {
          throw new Error(t('invalidDimensionsError'));
        }
        const mime =
          first.type === 'image/png' ? 'image/png' : first.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          width: targetW,
          height: targetH,
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-${res.width}x${res.height}.${ext}` });
      } else if (slug === 'image-compress') {
        const res = await processImageWithWorker(first, {
          outputMime: compressFormat,
          quality: quality / 100,
          backgroundHex: compressFormat === 'image/jpeg' ? '#ffffff' : undefined,
          signal: controller.signal,
        });
        const ext = compressFormat === 'image/png' ? 'png' : compressFormat === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-compressed.${ext}` });
      } else if (slug === 'image-crop') {
        if (cropW <= 0 || cropH <= 0) throw new Error(t('invalidDimensionsError'));
        const mime = first.type === 'image/png' ? 'image/png' : first.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          crop: { x: cropX, y: cropY, width: cropW, height: cropH },
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-cropped.${ext}` });
      } else if (slug === 'jpg-to-png') {
        const res = await processImageWithWorker(first, {
          outputMime: 'image/png',
          quality: 1,
          signal: controller.signal,
        });
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}.png` });
      } else if (slug === 'png-to-jpg' || slug === 'webp-to-jpg') {
        const res = await processImageWithWorker(first, {
          outputMime: 'image/jpeg',
          quality: quality / 100,
          backgroundHex: bgHex,
          signal: controller.signal,
        });
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}.jpg` });
      } else if (slug === 'jpg-to-webp' || slug === 'png-to-webp') {
        const res = await processImageWithWorker(first, {
          outputMime: 'image/webp',
          quality: quality / 100,
          signal: controller.signal,
        });
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}.webp` });
      } else if (slug === 'webp-converter') {
        const res = await processImageWithWorker(first, {
          outputMime: targetFormat,
          quality: quality / 100,
          backgroundHex: targetFormat === 'image/jpeg' ? '#ffffff' : undefined,
          signal: controller.signal,
        });
        const ext = targetFormat === 'image/png' ? 'png' : targetFormat === 'image/jpeg' ? 'jpg' : 'webp';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}.${ext}` });
      } else if (slug === 'image-rotate') {
        const mime = first.type === 'image/png' ? 'image/png' : first.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          rotateDeg,
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-rotated.${ext}` });
      } else if (slug === 'image-flip') {
        const mime = first.type === 'image/png' ? 'image/png' : first.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          flipH,
          flipV,
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-flipped.${ext}` });
      } else if (slug === 'image-grayscale') {
        const mime = resolveOutputMimeForEffect(first);
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          grayscale: true,
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-grayscale.${ext}` });
      } else if (slug === 'image-blur') {
        const mime = resolveOutputMimeForEffect(first);
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          blurRadius,
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-blur.${ext}` });
      } else if (slug === 'image-border-maker') {
        const mime = resolveOutputMimeForEffect(first);
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          border: {
            sizePx: borderSizePx,
            color: borderColor,
            innerPaddingPx: borderMatPx,
            innerColor: borderMatColor,
          },
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-bordered.${ext}` });
      } else if (slug === 'image-watermark') {
        if (!wmText.trim()) throw new Error('Please enter watermark text.');
        const mime = resolveOutputMimeForEffect(first);
        const res = await processImageWithWorker(first, {
          outputMime: mime,
          quality: 0.92,
          watermark: {
            text: wmText,
            opacity: wmOpacity,
            sizePx: wmSizePx,
            color: wmColor,
            position: wmPosition,
          },
          signal: controller.signal,
        });
        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        setOutputBlob(res.blob);
        setOutputUrl(URL.createObjectURL(res.blob));
        setOutputMeta({ width: res.width, height: res.height, name: `${baseName}-watermarked.${ext}` });
      } else if (slug === 'image-collage-maker') {
        if (files.length < 2) throw new Error('Please upload at least 2 images to build a collage.');
        setProgressText('Composing collage grid...');

        const loaded: HTMLImageElement[] = [];
        for (const f of files) {
          const url = URL.createObjectURL(f);
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error(`Could not decode ${f.name}`));
              el.src = url;
            });
            loaded.push(img);
          } finally {
            URL.revokeObjectURL(url);
          }
        }

        let cols = 2;
        let rows = Math.ceil(loaded.length / 2);
        if (collageLayout === '2x1') {
          cols = 2;
          rows = 1;
        } else if (collageLayout === '1x2') {
          cols = 1;
          rows = 2;
        } else if (collageLayout === '2x2') {
          cols = 2;
          rows = 2;
        } else if (collageLayout === '3x2') {
          cols = 3;
          rows = 2;
        } else if (collageLayout === '3x3') {
          cols = 3;
          rows = 3;
        } else {
          cols = Math.ceil(Math.sqrt(loaded.length));
          rows = Math.ceil(loaded.length / cols);
        }

        const outW = collageWidthPx;
        const cellW = Math.floor((outW - collageGapPx * (cols + 1)) / cols);
        const cellH = Math.round(cellW * 0.78);
        const outH = collageGapPx * (rows + 1) + cellH * rows;

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        ctx.fillStyle = collageBgHex;
        ctx.fillRect(0, 0, outW, outH);

        const maxCells = Math.min(loaded.length, cols * rows);
        for (let i = 0; i < maxCells; i++) {
          const img = loaded[i];
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = collageGapPx + col * (cellW + collageGapPx);
          const y = collageGapPx + row * (cellH + collageGapPx);

          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, cellW, cellH);
          ctx.clip();

          const scale =
            collageFit === 'cover'
              ? Math.max(cellW / img.naturalWidth, cellH / img.naturalHeight)
              : Math.min(cellW / img.naturalWidth, cellH / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          ctx.drawImage(img, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
          ctx.restore();
        }

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Collage export failed'))),
            collageFormat,
            collageFormat === 'image/jpeg' ? 0.92 : undefined,
          );
        });
        setOutputBlob(blob);
        setOutputUrl(URL.createObjectURL(blob));
        setOutputMeta({
          width: outW,
          height: outH,
          name: `collage-${cols}x${rows}.${collageFormat === 'image/png' ? 'png' : 'jpg'}`,
        });
      } else if (slug === 'image-to-pdf' || slug === 'multi-image-to-pdf') {
        setProgressText('Loading PDF engine...');
        const { PDFDocument } = await import('@cantoo/pdf-lib');
        const pdfDoc = await PDFDocument.create();
        const ptPerMm = 72 / 25.4;
        const marginPt = pdfMarginMm * ptPerMm;

        for (let idx = 0; idx < files.length; idx++) {
          if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
          const f = files[idx];
          setProgressText(`Embedding image ${idx + 1} of ${files.length}...`);

          let imgBytes: ArrayBuffer;
          let isPng = f.type === 'image/png';
          if (f.type === 'image/jpeg' || f.type === 'image/png') {
            imgBytes = await f.arrayBuffer();
          } else {
            const converted = await processImageWithWorker(f, {
              outputMime: 'image/png',
              quality: 1,
              signal: controller.signal,
            });
            imgBytes = await converted.blob.arrayBuffer();
            isPng = true;
          }

          const embedded = isPng ? await pdfDoc.embedPng(imgBytes) : await pdfDoc.embedJpg(imgBytes);
          const dims = embedded.scale(1);

          let pageW = dims.width + marginPt * 2;
          let pageH = dims.height + marginPt * 2;
          if (pdfPageMode === 'a4') {
            pageW = 595.28;
            pageH = 841.89;
          } else if (pdfPageMode === 'letter') {
            pageW = 612;
            pageH = 792;
          }

          const page = pdfDoc.addPage([pageW, pageH]);
          const availW = Math.max(10, pageW - marginPt * 2);
          const availH = Math.max(10, pageH - marginPt * 2);
          const scale = Math.min(availW / dims.width, availH / dims.height, 1);
          const drawW = dims.width * scale;
          const drawH = dims.height * scale;

          page.drawImage(embedded, {
            x: (pageW - drawW) / 2,
            y: (pageH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        }

        const pdfBytes = await pdfDoc.save();
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        setOutputBlob(blob);
        setOutputUrl(URL.createObjectURL(blob));
        setOutputMeta({ name: `${baseName}.pdf` });
      } else if (slug === 'passport-photo-sheet' || slug === 'signature-sheet') {
        const dpi = 300;
        const mmToPx = (mm: number) => Math.round((mm / 25.4) * dpi);
        const { wMm: sheetWmm, hMm: sheetHmm } = resolveSheetMm();

        const itemWmm =
          slug === 'signature-sheet'
            ? sigWidthMm
            : photoPreset === 'custom'
            ? Math.max(15, Math.min(120, customPhotoWmm))
            : photoPreset === '2x2in'
            ? 50.8
            : 35;
        const itemHmm =
          slug === 'signature-sheet'
            ? sigHeightMm
            : photoPreset === 'custom'
            ? Math.max(15, Math.min(150, customPhotoHmm))
            : photoPreset === '2x2in'
            ? 50.8
            : photoPreset === '35x35'
            ? 35
            : 45;

        const canvasW = mmToPx(sheetWmm);
        const canvasH = mmToPx(sheetHmm);
        const itemW = mmToPx(itemWmm);
        const itemH = mmToPx(itemHmm);
        const gapPx = mmToPx(sheetGapMm);
        const marginPx = mmToPx(sheetMarginMm);

        const canvas = document.createElement('canvas');
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasW, canvasH);

        const img = new Image();
        const srcUrl = URL.createObjectURL(first);
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Could not decode uploaded image.'));
          img.src = srcUrl;
        });

        const totalCopies = slug === 'signature-sheet' ? sigCopies : photoCopies;
        const cols = Math.max(1, Math.floor((canvasW - marginPx * 2 + gapPx) / (itemW + gapPx)));

        for (let i = 0; i < totalCopies; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = marginPx + col * (itemW + gapPx);
          const y = marginPx + row * (itemH + gapPx);
          if (x + itemW > canvasW - marginPx + 4 || y + itemH > canvasH - marginPx + 4) break;

          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, itemW, itemH);
          ctx.clip();

          if (slug === 'passport-photo-sheet') {
            const scale = Math.max(itemW / img.naturalWidth, itemH / img.naturalHeight);
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            ctx.drawImage(img, x + (itemW - dw) / 2, y + (itemH - dh) / 2, dw, dh);
          } else {
            const scale = Math.min(itemW / img.naturalWidth, itemH / img.naturalHeight);
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            ctx.drawImage(img, x + (itemW - dw) / 2, y + (itemH - dh) / 2, dw, dh);
          }
          ctx.restore();

          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, itemW, itemH);
        }
        URL.revokeObjectURL(srcUrl);

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Sheet export failed'))), 'image/png');
        });
        setOutputBlob(pngBlob);
        setOutputUrl(URL.createObjectURL(pngBlob));
        setOutputMeta({ width: canvasW, height: canvasH, name: `${baseName}-sheet-300dpi.png` });
      }

      if (!runOptions?.silent) {
        void recordToolUsage(slug, `Processed ${first.name}`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!runOptions?.silent) setError('Processing cancelled.');
      } else {
        setError(err instanceof Error ? err.message : t('genericError'));
      }
    } finally {
      if (abortRef.current === controller) {
        setProcessing(false);
        setProgressText('');
        abortRef.current = null;
      }
    }
  };

  // Real-time debounced Live Preview execution when workspaceMode === 'live'
  useEffect(() => {
    if (workspaceMode !== 'live') return;
    if (files.length === 0 || isInspectionTool || slug === 'image-color-picker') return;
    if (slug === 'image-collage-maker' && files.length < 2) return;
    if (slug === 'image-watermark' && !wmText.trim()) return;
    if (slug === 'image-resize' && (targetW <= 0 || targetH <= 0)) return;
    if (slug === 'image-crop' && (cropW <= 0 || cropH <= 0)) return;

    const timer = window.setTimeout(() => {
      void handleRun({ silent: true });
    }, 260);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspaceMode,
    slug,
    files,
    targetW,
    targetH,
    quality,
    compressFormat,
    targetFormat,
    effectFormat,
    bgHex,
    rotateDeg,
    flipH,
    flipV,
    cropX,
    cropY,
    cropW,
    cropH,
    blurRadius,
    borderSizePx,
    borderColor,
    borderMatPx,
    borderMatColor,
    wmText,
    wmOpacity,
    wmSizePx,
    wmColor,
    wmPosition,
    pdfPageMode,
    pdfMarginMm,
    photoPreset,
    customPhotoWmm,
    customPhotoHmm,
    sheetSize,
    customPaperWmm,
    customPaperHmm,
    photoCopies,
    sheetGapMm,
    sheetMarginMm,
    sigWidthMm,
    sigHeightMm,
    sigCopies,
    collageLayout,
    collageWidthPx,
    collageGapPx,
    collageBgHex,
    collageFit,
    collageFormat,
  ]);

  const exportSheetAsPdf = async () => {
    if (!outputBlob) return;
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const pdfDoc = await PDFDocument.create();
    const ptPerMm = 72 / 25.4;
    const { wMm, hMm } = resolveSheetMm();
    const page = pdfDoc.addPage([wMm * ptPerMm, hMm * ptPerMm]);
    const pngBytes = await outputBlob.arrayBuffer();
    const embedded = await pdfDoc.embedPng(pngBytes);
    page.drawImage(embedded, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    const bytes = await pdfDoc.save();
    downloadBlob(
      new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      `${outputMeta?.name.replace('.png', '') || 'sheet'}.pdf`,
    );
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setFiles([]);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setNaturalSize({ w: 0, h: 0 });
    setInspected(null);
    setPickedColor(null);
    setColorPalette([]);
    setShowPrintPreview(false);
    resetOutput();
    setError(null);
  };

  const moveFile = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= files.length) return;
    const copy = [...files];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setFiles(copy);
  };

  // Estimate resize output bytes heuristically based on pixel ratio
  const estimatedResizeBytes =
    slug === 'image-resize' && files[0] && naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(
          1024,
          Math.round(files[0].size * ((targetW * targetH) / (naturalSize.w * naturalSize.h))),
        )
      : null;

  // Compression comparison helper (honest: never claims fake reduction)
  const compressionSummary = (() => {
    if (!outputBlob || !files[0]) return null;
    const orig = files[0].size;
    const next = outputBlob.size;
    const diff = next - orig;
    const pct = ((Math.abs(diff) / orig) * 100).toFixed(1);
    if (diff < 0) {
      return {
        reduced: true,
        text: `Reduced by ${pct}% (${formatSizeKb(orig)} → ${formatSizeKb(next)})`,
      };
    }
    if (diff === 0) {
      return {
        reduced: false,
        text: `Output size is unchanged (${formatSizeKb(next)}). Try a lower quality or WEBP output.`,
      };
    }
    return {
      reduced: false,
      text: `Output is ${pct}% larger (${formatSizeKb(orig)} → ${formatSizeKb(next)}). Lower quality or choose JPG/WEBP for smaller file size.`,
    };
  })();

  const ratioDiv = naturalSize.w && naturalSize.h ? gcd(naturalSize.w, naturalSize.h) : 1;

  const isLiveStudio = workspaceMode === 'live' && !isInspectionTool && slug !== 'image-color-picker';

  const dropZoneSection = (
    <>
      <FileDropZone
        accept={getAcceptForSlug()}
        multiple={isMultiFile}
        files={files}
        onFilesChange={(next) => void handleFilesChange(next)}
      />

      {isMultiFile && files.length > 1 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Order (top to bottom)
          </p>
          <div className="space-y-1.5">
            {files.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {idx + 1}. {f.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveFile(idx, -1)}
                    className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === files.length - 1}
                    onClick={() => moveFile(idx, 1)}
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

      {/* Inspection Views: DPI, Metadata, Format Info, Dimension Checker */}
      {isInspectionTool && files[0] && naturalSize.w > 0 && inspected && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Pixel Dimensions</div>
              <div className="mt-1 font-semibold font-mono tabular-nums">
                {naturalSize.w} × {naturalSize.h} px
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {((naturalSize.w * naturalSize.h) / 1_000_000).toFixed(2)} MP · Aspect{' '}
                {naturalSize.w / ratioDiv}:{naturalSize.h / ratioDiv}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Detected Binary Format</div>
              <div className="mt-1 font-semibold font-mono">
                {inspected.detectedFormat} ({inspected.compressionType})
              </div>
              <div className="mt-0.5 text-xs text-slate-500 font-mono">
                Magic: {inspected.magicSignatureHex}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Embedded DPI</div>
              <div className="mt-1 font-semibold font-mono tabular-nums">
                {inspected.dpiX ? `${inspected.dpiX} × ${inspected.dpiY} DPI` : 'Not embedded'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">{inspected.dpiSource}</div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Color & Transparency</div>
              <div className="mt-1 font-semibold">{inspected.colorModel}</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {inspected.bitDepth} · Alpha: {inspected.hasAlphaSupport ? 'Supported' : 'None'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">File Size & Signature Match</div>
              <div className="mt-1 font-semibold font-mono tabular-nums">
                {formatSizeKb(files[0].size)} ({files[0].size.toLocaleString()} bytes)
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                MIME: {inspected.declaredMime} ({inspected.extensionMatchesSignature ? 'Matches signature' : 'Check extension'})
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Orientation & Print Sizes</div>
              <div className="mt-1 font-semibold">
                {naturalSize.w > naturalSize.h ? 'Landscape' : naturalSize.w < naturalSize.h ? 'Portrait' : 'Square'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                @300 DPI: {((naturalSize.w / 300) * 25.4).toFixed(1)}×{((naturalSize.h / 300) * 25.4).toFixed(1)} mm
              </div>
            </div>
          </div>

          {slug === 'image-dimension-checker' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Target DPI</th>
                    <th className="px-3 py-2 font-medium">Print Width</th>
                    <th className="px-3 py-2 font-medium">Print Height</th>
                    <th className="px-3 py-2 font-medium">Recommended Use</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {[
                    { dpi: 72, use: 'Screen / Web Preview' },
                    { dpi: 150, use: 'Draft Document Print' },
                    { dpi: 300, use: 'Photo / High-Quality Print' },
                  ].map((row) => (
                    <tr key={row.dpi}>
                      <td className="px-3 py-2">{row.dpi} DPI</td>
                      <td className="px-3 py-2">
                        {((naturalSize.w / row.dpi) * 25.4).toFixed(1)} mm ({(naturalSize.w / row.dpi).toFixed(2)} in)
                      </td>
                      <td className="px-3 py-2">
                        {((naturalSize.h / row.dpi) * 25.4).toFixed(1)} mm ({(naturalSize.h / row.dpi).toFixed(2)} in)
                      </td>
                      <td className="px-3 py-2 font-sans">{row.use}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(inspected.exifTags.length > 0 || inspected.pngChunks.length > 0) && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Embedded EXIF / Header Metadata Tags
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'meta-json',
                      JSON.stringify({ file: files[0].name, dimensions: naturalSize, ...inspected }, null, 2),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium"
                >
                  {copiedKey === 'meta-json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'meta-json' ? 'Copied JSON' : 'Copy JSON'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {inspected.exifTags.map((item, idx) => (
                  <div key={`${item.tag}-${idx}`} className="rounded bg-slate-50 dark:bg-slate-950 px-3 py-2">
                    <span className="text-slate-500">{item.tag}: </span>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{item.value}</span>
                  </div>
                ))}
                {inspected.pngChunks.map((chunk, idx) => (
                  <div key={`${chunk.key}-${idx}`} className="rounded bg-slate-50 dark:bg-slate-950 px-3 py-2">
                    <span className="text-slate-500">PNG tEXt [{chunk.key}]: </span>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100 break-all">{chunk.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {slug === 'image-metadata-viewer' &&
            inspected.exifTags.length === 0 &&
            inspected.pngChunks.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No camera EXIF or PNG tEXt metadata chunks found in this image (many web/messaging platforms strip EXIF tags automatically).
              </p>
            )}
        </div>
      )}

      {/* Interactive Image Color Picker */}
      {slug === 'image-color-picker' && previewUrl && naturalSize.w > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Pipette className="w-3.5 h-3.5 text-blue-600" />
              Click anywhere on the image to sample exact pixel color ({naturalSize.w}×{naturalSize.h})
            </p>
            <div className="flex justify-center overflow-auto max-h-[440px]">
              <canvas
                ref={colorCanvasRef}
                onClick={handleSamplePixel}
                className="max-h-[400px] w-auto cursor-crosshair rounded border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <h4 className="text-sm font-semibold">Sampled Color</h4>
            {pickedColor ? (
              <div className="space-y-3">
                <div
                  className="h-16 w-full rounded-lg border border-slate-200 dark:border-slate-700"
                  style={{ backgroundColor: pickedColor.hex }}
                />
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Pixel coordinate: ({pickedColor.x}, {pickedColor.y})
                </div>
                {[
                  { label: 'HEX', val: pickedColor.hex },
                  { label: 'RGB', val: pickedColor.rgb },
                  { label: 'HSL', val: pickedColor.hsl },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="text-slate-500 mr-2">{item.label}</span>
                      <span className="font-mono font-semibold">{item.val}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.label, item.val)}
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium"
                    >
                      {copiedKey === item.label ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === item.label ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Click any point on the uploaded image to inspect its color.</p>
            )}

            {colorPalette.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="text-xs font-medium text-slate-500">Recent Swatches</div>
                <div className="flex flex-wrap gap-2">
                  {colorPalette.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={`Copy ${hex}`}
                      onClick={() => copyText(hex, hex)}
                      className="h-7 w-7 rounded border border-slate-300 dark:border-slate-700"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tool-specific processing controls */}
      {files.length > 0 && !isInspectionTool && slug !== 'image-color-picker' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-4">
          {slug === 'image-resize' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Preset Sizes
                  </label>
                  <select
                    value={resizePreset}
                    onChange={(e) => applyResizePreset(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="custom">Custom Dimensions</option>
                    <option value="ig-square">Instagram Square (1080×1080)</option>
                    <option value="hd-720">HD 720p (1280×720)</option>
                    <option value="fhd-1080">Full HD 1080p (1920×1080)</option>
                    <option value="story-916">Story / Reel (1080×1920)</option>
                    <option value="thumb-640">Thumbnail (640×360)</option>
                    <option value="a4-150dpi">A4 @ 150 DPI (1240×1754)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Width (px)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12000}
                    value={targetW}
                    onChange={(e) => {
                      const w = Math.max(1, Number(e.target.value));
                      setTargetW(w);
                      setResizePreset('custom');
                      if (lockAspect && naturalSize.w > 0) {
                        setTargetH(Math.max(1, Math.round((w * naturalSize.h) / naturalSize.w)));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Height (px)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12000}
                    value={targetH}
                    onChange={(e) => {
                      const h = Math.max(1, Number(e.target.value));
                      setTargetH(h);
                      setResizePreset('custom');
                      if (lockAspect && naturalSize.h > 0) {
                        setTargetW(Math.max(1, Math.round((h * naturalSize.w) / naturalSize.h)));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Scale (%)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={400}
                    value={resizeScalePct}
                    onChange={(e) => {
                      const pct = Math.max(5, Math.min(400, Number(e.target.value)));
                      setResizeScalePct(pct);
                      setResizePreset('custom');
                      if (naturalSize.w > 0) {
                        setTargetW(Math.max(1, Math.round((naturalSize.w * pct) / 100)));
                        setTargetH(Math.max(1, Math.round((naturalSize.h * pct) / 100)));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 pb-2">
                  <input
                    type="checkbox"
                    checked={lockAspect}
                    onChange={(e) => setLockAspect(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Lock aspect ratio
                </label>
              </div>
              {estimatedResizeBytes && (
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Original: {naturalSize.w}×{naturalSize.h} ({formatSizeKb(files[0].size)}) → Target:{' '}
                  {targetW}×{targetH} (Est. ~{formatSizeKb(estimatedResizeBytes)})
                </p>
              )}
            </div>
          )}

          {(slug === 'image-compress' ||
            slug === 'png-to-jpg' ||
            slug === 'webp-to-jpg' ||
            slug === 'jpg-to-webp' ||
            slug === 'png-to-webp' ||
            slug === 'webp-converter') && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Quality: <span className="font-mono tabular-nums">{quality}%</span>
                </label>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              {slug === 'image-compress' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Output Format
                  </label>
                  <select
                    value={compressFormat}
                    onChange={(e) =>
                      setCompressFormat(e.target.value as 'image/jpeg' | 'image/webp' | 'image/png')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="image/jpeg">JPG (Best for photos)</option>
                    <option value="image/webp">WEBP (Smallest web size)</option>
                    <option value="image/png">PNG (Lossless)</option>
                  </select>
                </div>
              )}
              {slug === 'webp-converter' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Output Format
                  </label>
                  <select
                    value={targetFormat}
                    onChange={(e) =>
                      setTargetFormat(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="image/webp">WEBP</option>
                    <option value="image/png">PNG</option>
                    <option value="image/jpeg">JPG</option>
                  </select>
                </div>
              )}
              {(slug === 'png-to-jpg' || slug === 'webp-to-jpg') && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Transparency Fill Color
                  </label>
                  <input
                    type="color"
                    value={bgHex}
                    onChange={(e) => setBgHex(e.target.value)}
                    className="h-9 w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1"
                  />
                </div>
              )}
            </div>
          )}

          {slug === 'image-crop' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => applyAspectCrop(1, 1)} className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">1:1 Square</button>
                <button type="button" onClick={() => applyAspectCrop(4, 3)} className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">4:3</button>
                <button type="button" onClick={() => applyAspectCrop(16, 9)} className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">16:9</button>
                <button type="button" onClick={() => applyAspectCrop(35, 45)} className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800">Passport (35:45)</button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">X (px)</label>
                  <input type="number" min={0} max={Math.max(0, naturalSize.w - 1)} value={cropX} onChange={(e) => setCropX(Math.max(0, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Y (px)</label>
                  <input type="number" min={0} max={Math.max(0, naturalSize.h - 1)} value={cropY} onChange={(e) => setCropY(Math.max(0, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Width (px)</label>
                  <input type="number" min={1} max={naturalSize.w || 9999} value={cropW} onChange={(e) => setCropW(Math.max(1, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Height (px)</label>
                  <input type="number" min={1} max={naturalSize.h || 9999} value={cropH} onChange={(e) => setCropH(Math.max(1, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm tabular-nums" />
                </div>
              </div>
            </div>
          )}

          {slug === 'image-rotate' && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                {[90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRotateDeg(deg)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums ${
                      rotateDeg === deg
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium">Custom Angle:</label>
                <input
                  type="number"
                  min={-360}
                  max={360}
                  value={rotateDeg}
                  onChange={(e) => setRotateDeg(Number(e.target.value))}
                  className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
            </div>
          )}

          {slug === 'image-flip' && (
            <div className="flex flex-wrap gap-6">
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} />
                Flip Horizontal (Mirror)
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} />
                Flip Vertical
              </label>
            </div>
          )}

          {(slug === 'image-grayscale' || slug === 'image-blur') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              {slug === 'image-blur' && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Blur Radius: <span className="font-mono tabular-nums">{blurRadius} px</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={blurRadius}
                    onChange={(e) => setBlurRadius(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Output Format</label>
                <select
                  value={effectFormat}
                  onChange={(e) =>
                    setEffectFormat(e.target.value as 'auto' | 'image/jpeg' | 'image/png' | 'image/webp')
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="auto">Keep Source Format</option>
                  <option value="image/jpeg">JPG</option>
                  <option value="image/png">PNG</option>
                  <option value="image/webp">WEBP</option>
                </select>
              </div>
            </div>
          )}

          {slug === 'image-border-maker' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">Outer Border (px)</label>
                <input
                  type="number"
                  min={2}
                  max={300}
                  value={borderSizePx}
                  onChange={(e) => setBorderSizePx(Math.max(0, Math.min(300, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Border Color</label>
                <input
                  type="color"
                  value={borderColor}
                  onChange={(e) => setBorderColor(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Inner Mat (px)</label>
                <input
                  type="number"
                  min={0}
                  max={150}
                  value={borderMatPx}
                  onChange={(e) => setBorderMatPx(Math.max(0, Math.min(150, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Mat Color</label>
                <input
                  type="color"
                  value={borderMatColor}
                  onChange={(e) => setBorderMatColor(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Output Format</label>
                <select
                  value={effectFormat}
                  onChange={(e) =>
                    setEffectFormat(e.target.value as 'auto' | 'image/jpeg' | 'image/png' | 'image/webp')
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="auto">Keep Source</option>
                  <option value="image/jpeg">JPG</option>
                  <option value="image/png">PNG</option>
                </select>
              </div>
            </div>
          )}

          {slug === 'image-watermark' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Watermark Text</label>
                <input
                  type="text"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Position</label>
                <select
                  value={wmPosition}
                  onChange={(e) =>
                    setWmPosition(
                      e.target.value as 'center' | 'diagonal' | 'bottom-right' | 'bottom-left' | 'top-left' | 'tiled',
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-left">Top Left</option>
                  <option value="center">Center</option>
                  <option value="diagonal">Center Diagonal</option>
                  <option value="tiled">Tiled Pattern</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Opacity ({Math.round(wmOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-medium mb-1">Size (px)</label>
                  <input
                    type="number"
                    min={12}
                    max={200}
                    value={wmSizePx}
                    onChange={(e) => setWmSizePx(Math.max(12, Math.min(200, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Color</label>
                  <input
                    type="color"
                    value={wmColor}
                    onChange={(e) => setWmColor(e.target.value)}
                    className="h-9 w-11 rounded border border-slate-300 dark:border-slate-700 p-0.5"
                  />
                </div>
              </div>
            </div>
          )}

          {slug === 'image-collage-maker' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">Grid Layout</label>
                <select
                  value={collageLayout}
                  onChange={(e) =>
                    setCollageLayout(e.target.value as 'auto' | '2x1' | '1x2' | '2x2' | '3x2' | '3x3')
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="auto">Auto Grid</option>
                  <option value="2x1">2 × 1 Side-by-Side</option>
                  <option value="1x2">1 × 2 Stacked</option>
                  <option value="2x2">2 × 2 Quad</option>
                  <option value="3x2">3 × 2 Grid</option>
                  <option value="3x3">3 × 3 Grid</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Canvas Width</label>
                <select
                  value={collageWidthPx}
                  onChange={(e) => setCollageWidthPx(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value={1200}>1200 px (Web)</option>
                  <option value={1600}>1600 px (HD)</option>
                  <option value={2400}>2400 px (Print)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Spacing (px)</label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={collageGapPx}
                  onChange={(e) => setCollageGapPx(Math.max(0, Math.min(80, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Photo Fit</label>
                <select
                  value={collageFit}
                  onChange={(e) => setCollageFit(e.target.value as 'cover' | 'contain')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="cover">Fill Cell (Cover)</option>
                  <option value="contain">Fit Whole Photo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Format</label>
                <select
                  value={collageFormat}
                  onChange={(e) => setCollageFormat(e.target.value as 'image/png' | 'image/jpeg')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="image/jpeg">JPG</option>
                  <option value="image/png">PNG</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Background</label>
                <input
                  type="color"
                  value={collageBgHex}
                  onChange={(e) => setCollageBgHex(e.target.value)}
                  className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5"
                />
              </div>
            </div>
          )}

          {(slug === 'image-to-pdf' || slug === 'multi-image-to-pdf') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Page Size</label>
                <select
                  value={pdfPageMode}
                  onChange={(e) => setPdfPageMode(e.target.value as 'a4' | 'letter' | 'fit')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="letter">US Letter (8.5 × 11 in)</option>
                  <option value="fit">Fit to Image Dimensions</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Margin (mm)</label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={pdfMarginMm}
                  onChange={(e) => setPdfMarginMm(Math.max(0, Math.min(40, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          )}

          {slug === 'passport-photo-sheet' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Photo Standard</label>
                  <select
                    value={photoPreset}
                    onChange={(e) =>
                      setPhotoPreset(e.target.value as '35x45' | '2x2in' | '35x35' | 'custom')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="35x45">35 × 45 mm (EU / Asia)</option>
                    <option value="2x2in">2 × 2 in (US / India)</option>
                    <option value="35x35">35 × 35 mm</option>
                    <option value="custom">Custom Dimensions (mm)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Paper Size</label>
                  <select
                    value={sheetSize}
                    onChange={(e) =>
                      setSheetSize(e.target.value as 'a4' | '4x6in' | 'letter' | 'custom')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="a4">A4 (210 × 297 mm)</option>
                    <option value="4x6in">4 × 6 inch (152.4 × 101.6 mm)</option>
                    <option value="letter">US Letter (215.9 × 279.4 mm)</option>
                    <option value="custom">Custom Paper (mm)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Copies</label>
                  <input
                    type="number"
                    min={1}
                    max={48}
                    value={photoCopies}
                    onChange={(e) => setPhotoCopies(Math.max(1, Math.min(48, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Spacing (mm)</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={sheetGapMm}
                    onChange={(e) => setSheetGapMm(Math.max(0, Math.min(20, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Margins (mm)</label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={sheetMarginMm}
                    onChange={(e) => setSheetMarginMm(Math.max(2, Math.min(30, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              {(photoPreset === 'custom' || sheetSize === 'custom') && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
                  {photoPreset === 'custom' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium mb-1">Photo Width (mm)</label>
                        <input
                          type="number"
                          min={15}
                          max={120}
                          value={customPhotoWmm}
                          onChange={(e) => setCustomPhotoWmm(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Photo Height (mm)</label>
                        <input
                          type="number"
                          min={15}
                          max={150}
                          value={customPhotoHmm}
                          onChange={(e) => setCustomPhotoHmm(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </>
                  )}
                  {sheetSize === 'custom' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium mb-1">Paper Width (mm)</label>
                        <input
                          type="number"
                          min={50}
                          max={600}
                          value={customPaperWmm}
                          onChange={(e) => setCustomPaperWmm(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Paper Height (mm)</label>
                        <input
                          type="number"
                          min={50}
                          max={600}
                          value={customPaperHmm}
                          onChange={(e) => setCustomPaperHmm(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {slug === 'signature-sheet' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Signature Width (mm)</label>
                <input
                  type="number"
                  min={20}
                  max={150}
                  value={sigWidthMm}
                  onChange={(e) => setSigWidthMm(Math.max(20, Math.min(150, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Signature Height (mm)</label>
                <input
                  type="number"
                  min={10}
                  max={80}
                  value={sigHeightMm}
                  onChange={(e) => setSigHeightMm(Math.max(10, Math.min(80, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Copies on A4</label>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={sigCopies}
                  onChange={(e) => setSigCopies(Math.max(1, Math.min(36, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Spacing (mm)</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={sheetGapMm}
                  onChange={(e) => setSheetGapMm(Math.max(1, Math.min(20, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Margins (mm)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={sheetMarginMm}
                  onChange={(e) => setSheetMarginMm(Math.max(2, Math.min(30, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      {!isInspectionTool && slug !== 'image-color-picker' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={processing || files.length === 0}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {processing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{processing ? progressText || t('processing') : t('processBtn')}</span>
          </button>

          {processing && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <XCircle className="w-4 h-4" />
              Cancel
            </button>
          )}

      {outputBlob && outputMeta && (
            <button
              type="button"
              onClick={() => {
                downloadBlob(outputBlob, outputMeta.name);
                if (files[0]) void recordToolUsage(slug, `Downloaded ${outputMeta.name}`);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{t('downloadBtn')}</span>
            </button>
          )}

          {outputBlob && (slug === 'passport-photo-sheet' || slug === 'signature-sheet') && (
            <>
              <button
                type="button"
                onClick={() => void exportSheetAsPdf()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2.5 text-sm font-medium text-white dark:text-slate-900 hover:opacity-90"
              >
                <Download className="w-4 h-4" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintPreview((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Printer className="w-4 h-4" />
                <span>{showPrintPreview ? 'Hide Print Preview' : 'Print Preview'}</span>
              </button>
            </>
          )}

          {(files.length > 0 || outputBlob) && (
            <button
              type="button"
              onClick={handleReset}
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

      {/* Honest File Size Comparison Banner */}
      {outputBlob && files[0] && compressionSummary && slug === 'image-compress' && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            compressionSummary.reduced
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
          }`}
        >
          {compressionSummary.text}
        </div>
      )}

      {/* Print Preview Drawer for Passport & Signature Sheet */}
      {showPrintPreview && outputUrl && (
        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold">Print Sheet Preview ({resolveSheetMm().wMm} × {resolveSheetMm().hMm} mm @ 300 DPI)</h4>
              <p className="text-xs text-slate-500">Print at 100% scale ("Actual Size") without fit-to-page margins for exact millimeter sizing.</p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Printer className="w-4 h-4" />
              Print Now
            </button>
          </div>
          <div className="flex justify-center rounded-lg bg-slate-200 dark:bg-slate-950 p-4">
            <img
              src={outputUrl}
              alt="Printable photo sheet preview"
              className="max-h-[540px] w-auto bg-white shadow-md border border-slate-300"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      )}
    </>
  );

  const previewNode =
    slug !== 'image-color-picker' && (previewUrl || outputUrl) ? (
      isLiveStudio ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span
                className={`h-2 w-2 rounded-full ${
                  processing ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                }`}
              />
              <span>{processing ? 'Updating live preview...' : 'Live Output Preview'}</span>
            </div>
            {previewUrl && outputUrl && (
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 text-xs">
                {(['split', 'after', 'before'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLiveCompareView(tab)}
                    className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors whitespace-nowrap ${
                      liveCompareView === tab
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab === 'split' ? 'Compare' : tab === 'after' ? 'Output' : 'Original'}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            className={`grid gap-4 ${
              liveCompareView === 'split' && previewUrl && outputUrl ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {previewUrl && (liveCompareView === 'split' || liveCompareView === 'before' || !outputUrl) && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{t('beforePreview')}</span>
                  <span className="font-mono tabular-nums">
                    {naturalSize.w}×{naturalSize.h} · {formatSizeKb(files[0]?.size || 0)}
                  </span>
                </div>
                <div className="flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-3 min-h-[240px]">
                  <img
                    src={previewUrl}
                    alt="Original upload preview"
                    className="max-h-72 w-auto object-contain rounded"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            )}

            {outputUrl && outputBlob && (liveCompareView === 'split' || liveCompareView === 'after') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <span>{t('afterPreview')}</span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {outputMeta?.width ? `${outputMeta.width}×${outputMeta.height} · ` : ''}
                    {formatSizeKb(outputBlob.size)}
                  </span>
                </div>
                {outputBlob.type === 'application/pdf' ? (
                  <div className="flex flex-col items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-6 min-h-[240px] text-center">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      PDF ready: {outputMeta?.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                      {formatSizeKb(outputBlob.size)}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-3 min-h-[240px]">
                    <img
                      src={outputUrl}
                      alt="Processed output preview"
                      className="max-h-72 w-auto object-contain rounded"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {previewUrl && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{t('beforePreview')}</span>
                <span className="font-mono tabular-nums">
                  {naturalSize.w}×{naturalSize.h} · {formatSizeKb(files[0]?.size || 0)}
                </span>
              </div>
              <div className="flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-3 min-h-[220px]">
                <img
                  src={previewUrl}
                  alt="Original upload preview"
                  className="max-h-72 w-auto object-contain rounded"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          )}

          {outputUrl && outputBlob && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{t('afterPreview')}</span>
                <span className="font-mono tabular-nums">
                  {outputMeta?.width ? `${outputMeta.width}×${outputMeta.height} · ` : ''}
                  {formatSizeKb(outputBlob.size)}
                </span>
              </div>
              {outputBlob.type === 'application/pdf' ? (
                <div className="flex flex-col items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-6 min-h-[220px] text-center">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                    PDF ready: {outputMeta?.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    {formatSizeKb(outputBlob.size)}
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-950 p-3 min-h-[220px]">
                  <img
                    src={outputUrl}
                    alt="Processed output preview"
                    className="max-h-72 w-auto object-contain rounded"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )
    ) : null;

  if (isLiveStudio) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-6">{dropZoneSection}</div>
        <div className="lg:col-span-6 lg:sticky lg:top-20 space-y-4">
          {previewNode ? (
            previewNode
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Live Preview Ready
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Upload an image to see real-time adjustments, dimensions, and downloadable output side by side.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {dropZoneSection}
      {previewNode}
    </div>
  );
};
