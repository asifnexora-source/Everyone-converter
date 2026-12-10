import type { ImageBorderOption, ImageWatermarkOption } from '../workers/imageWorker';

export interface ImageProcessOptions {
  outputMime: 'image/jpeg' | 'image/png' | 'image/webp';
  quality: number;
  width?: number;
  height?: number;
  rotateDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
  crop?: { x: number; y: number; width: number; height: number };
  backgroundHex?: string;
  grayscale?: boolean;
  blurRadius?: number;
  border?: ImageBorderOption;
  watermark?: ImageWatermarkOption;
  signal?: AbortSignal;
}

export interface ImageProcessResult {
  blob: Blob;
  width: number;
  height: number;
}

export interface InspectedImageInfo {
  detectedFormat: 'JPEG' | 'PNG' | 'WEBP' | 'GIF' | 'BMP' | 'Unknown';
  magicSignatureHex: string;
  declaredMime: string;
  extensionMatchesSignature: boolean;
  bitDepth: string;
  colorModel: string;
  hasAlphaSupport: boolean;
  compressionType: string;
  dpiX: number | null;
  dpiY: number | null;
  dpiSource: string;
  exifTags: Array<{ tag: string; value: string }>;
  pngChunks: Array<{ key: string; value: string }>;
}

export async function processImageWithWorker(
  file: File,
  options: ImageProcessOptions,
): Promise<ImageProcessResult> {
  if (options.signal?.aborted) {
    throw new DOMException('Cancelled', 'AbortError');
  }

  const canUseWorker =
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap !== 'undefined';

  if (canUseWorker) {
    try {
      const buffer = await file.arrayBuffer();
      return await new Promise<ImageProcessResult>((resolve, reject) => {
        const worker = new Worker(new URL('../workers/imageWorker.ts', import.meta.url), {
          type: 'module',
        });
        const id = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

        const onAbort = () => {
          worker.terminate();
          reject(new DOMException('Cancelled', 'AbortError'));
        };

        options.signal?.addEventListener('abort', onAbort, { once: true });

        worker.onmessage = (
          e: MessageEvent<{ id: string; buffer?: ArrayBuffer; mime?: string; width?: number; height?: number; error?: string }>,
        ) => {
          options.signal?.removeEventListener('abort', onAbort);
          worker.terminate();
          if (e.data.error || !e.data.buffer) {
            reject(new Error(e.data.error || 'Worker processing failed'));
            return;
          }
          resolve({
            blob: new Blob([e.data.buffer], { type: e.data.mime || options.outputMime }),
            width: e.data.width || 0,
            height: e.data.height || 0,
          });
        };

        worker.onerror = (err) => {
          options.signal?.removeEventListener('abort', onAbort);
          worker.terminate();
          reject(new Error(err.message || 'Image worker crashed'));
        };

        worker.postMessage(
          {
            id,
            buffer,
            mimeType: file.type || 'image/png',
            outputMime: options.outputMime,
            quality: options.quality,
            width: options.width,
            height: options.height,
            rotateDeg: options.rotateDeg,
            flipH: options.flipH,
            flipV: options.flipV,
            crop: options.crop,
            backgroundHex: options.backgroundHex,
            grayscale: options.grayscale,
            blurRadius: options.blurRadius,
            border: options.border,
            watermark: options.watermark,
          },
          [buffer],
        );
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
    }
  }

  return processImageFallback(file, options);
}

function drawWatermarkCanvas(ctx: CanvasRenderingContext2D, w: number, h: number, wm: ImageWatermarkOption) {
  const text = wm.text.trim();
  if (!text) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, wm.opacity));
  ctx.fillStyle = wm.color || '#ffffff';
  ctx.font = `700 ${Math.max(10, wm.sizePx)}px system-ui, -apple-system, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 4;

  const pad = Math.max(16, Math.round(wm.sizePx * 0.6));
  if (wm.position === 'tiled') {
    const metrics = ctx.measureText(text);
    const stepX = Math.max(140, metrics.width + 70);
    const stepY = Math.max(90, wm.sizePx * 3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = -h; y < h * 2; y += stepY) {
      for (let x = -w; x < w * 2; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((-28 * Math.PI) / 180);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  } else if (wm.position === 'diagonal') {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((-32 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
  } else if (wm.position === 'center') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
  } else if (wm.position === 'bottom-left') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(text, pad, h - pad);
  } else if (wm.position === 'top-left') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(text, pad, pad);
  } else {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(text, w - pad, h - pad);
  }
  ctx.restore();
}

async function processImageFallback(
  file: File,
  options: ImageProcessOptions,
): Promise<ImageProcessResult> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = url;
    });

    const sx = options.crop ? Math.max(0, Math.round(options.crop.x)) : 0;
    const sy = options.crop ? Math.max(0, Math.round(options.crop.y)) : 0;
    const sw = options.crop
      ? Math.max(1, Math.min(img.naturalWidth - sx, Math.round(options.crop.width)))
      : img.naturalWidth;
    const sh = options.crop
      ? Math.max(1, Math.min(img.naturalHeight - sy, Math.round(options.crop.height)))
      : img.naturalHeight;

    const targetW = options.width && options.width > 0 ? Math.round(options.width) : sw;
    const targetH = options.height && options.height > 0 ? Math.round(options.height) : sh;

    const rad = ((options.rotateDeg || 0) * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const innerW = Math.max(1, Math.round(targetW * absCos + targetH * absSin));
    const innerH = Math.max(1, Math.round(targetW * absSin + targetH * absCos));

    const innerCanvas = document.createElement('canvas');
    innerCanvas.width = innerW;
    innerCanvas.height = innerH;
    const innerCtx = innerCanvas.getContext('2d');
    if (!innerCtx) throw new Error('Canvas 2D context unavailable');

    if (options.outputMime === 'image/jpeg' || options.backgroundHex) {
      innerCtx.fillStyle = options.backgroundHex || '#ffffff';
      innerCtx.fillRect(0, 0, innerW, innerH);
    }

    const filterParts: string[] = [];
    if (options.grayscale) filterParts.push('grayscale(100%)');
    if (options.blurRadius && options.blurRadius > 0) filterParts.push(`blur(${options.blurRadius}px)`);
    const supportsFilter = typeof innerCtx.filter === 'string';

    innerCtx.save();
    if (filterParts.length > 0 && supportsFilter) {
      innerCtx.filter = filterParts.join(' ');
    }
    innerCtx.translate(innerW / 2, innerH / 2);
    if (rad !== 0) innerCtx.rotate(rad);
    innerCtx.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);
    innerCtx.drawImage(img, sx, sy, sw, sh, -targetW / 2, -targetH / 2, targetW, targetH);
    innerCtx.restore();

    if (options.grayscale && !supportsFilter) {
      const imgData = innerCtx.getImageData(0, 0, innerW, innerH);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
        d[i] = lum;
        d[i + 1] = lum;
        d[i + 2] = lum;
      }
      innerCtx.putImageData(imgData, 0, 0);
    }

    if (options.watermark?.text) {
      drawWatermarkCanvas(innerCtx, innerW, innerH, options.watermark);
    }

    let finalCanvas = innerCanvas;
    if (options.border && (options.border.sizePx > 0 || (options.border.innerPaddingPx || 0) > 0)) {
      const bSize = Math.max(0, Math.round(options.border.sizePx));
      const pad = Math.max(0, Math.round(options.border.innerPaddingPx || 0));
      const outW = innerW + (bSize + pad) * 2;
      const outH = innerH + (bSize + pad) * 2;
      const framed = document.createElement('canvas');
      framed.width = outW;
      framed.height = outH;
      const fCtx = framed.getContext('2d');
      if (fCtx) {
        fCtx.fillStyle = options.border.color || '#0f172a';
        fCtx.fillRect(0, 0, outW, outH);
        if (pad > 0) {
          fCtx.fillStyle = options.border.innerColor || '#ffffff';
          fCtx.fillRect(bSize, bSize, innerW + pad * 2, innerH + pad * 2);
        }
        fCtx.drawImage(innerCanvas, bSize + pad, bSize + pad);
        finalCanvas = framed;
      }
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      finalCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image export failed.'))),
        options.outputMime,
        options.outputMime === 'image/png' ? undefined : options.quality,
      );
    });

    return { blob, width: finalCanvas.width, height: finalCanvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function parseImageDpi(file: File): Promise<{ dpiX: number | null; dpiY: number | null; source: string }> {
  const info = await inspectImageBinary(file);
  return { dpiX: info.dpiX, dpiY: info.dpiY, source: info.dpiSource };
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < bytes.length; i++) {
    const c = bytes[start + i];
    if (c === 0) break;
    if (c >= 32 && c <= 126) out += String.fromCharCode(c);
  }
  return out.trim();
}

function parseExifBlock(bytes: Uint8Array, tiffStart: number): Array<{ tag: string; value: string }> {
  const tags: Array<{ tag: string; value: string }> = [];
  if (tiffStart + 8 > bytes.length) return tags;

  const endian = String.fromCharCode(bytes[tiffStart], bytes[tiffStart + 1]);
  const le = endian === 'II';
  if (!le && endian !== 'MM') return tags;

  const u16 = (off: number) =>
    off + 2 > bytes.length
      ? 0
      : le
      ? bytes[off] | (bytes[off + 1] << 8)
      : (bytes[off] << 8) | bytes[off + 1];

  const u32 = (off: number) =>
    off + 4 > bytes.length
      ? 0
      : (le
          ? bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)
          : (bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;

  const tagNames: Record<number, string> = {
    0x010f: 'Camera Make',
    0x0110: 'Camera Model',
    0x0112: 'Orientation',
    0x011a: 'X Resolution',
    0x011b: 'Y Resolution',
    0x0131: 'Software',
    0x0132: 'Date / Time',
    0x829a: 'Exposure Time',
    0x829d: 'F-Number (Aperture)',
    0x8827: 'ISO Speed',
    0x9003: 'Date Taken (Original)',
    0x920a: 'Focal Length',
  };

  const readIfd = (ifdOffsetRel: number): number | null => {
    const abs = tiffStart + ifdOffsetRel;
    if (abs + 2 > bytes.length) return null;
    const count = Math.min(80, u16(abs));
    let exifSubIfd: number | null = null;

    for (let idx = 0; idx < count; idx++) {
      const entry = abs + 2 + idx * 12;
      if (entry + 12 > bytes.length) break;
      const tagId = u16(entry);
      const type = u16(entry + 2);
      const numValues = u32(entry + 4);
      const valOffset = u32(entry + 8);

      if (tagId === 0x8769) {
        exifSubIfd = valOffset;
        continue;
      }

      const name = tagNames[tagId];
      if (!name) continue;

      if (type === 2 && numValues > 0 && numValues < 256) {
        const strOff = numValues <= 4 ? entry + 8 : tiffStart + valOffset;
        const txt = readAscii(bytes, strOff, numValues);
        if (txt) tags.push({ tag: name, value: txt });
      } else if (type === 3 && numValues === 1) {
        const val = u16(entry + 8);
        tags.push({ tag: name, value: String(val) });
      } else if (type === 5 && numValues === 1) {
        const ratOff = tiffStart + valOffset;
        if (ratOff + 8 <= bytes.length) {
          const num = u32(ratOff);
          const den = u32(ratOff + 4);
          if (den > 0) {
            const v = tagId === 0x829a && num < den ? `1/${Math.round(den / num)}s` : (num / den).toFixed(2).replace(/\.00$/, '');
            tags.push({ tag: name, value: tagId === 0x829d ? `f/${v}` : tagId === 0x920a ? `${v} mm` : v });
          }
        }
      }
    }
    return exifSubIfd;
  };

  const firstIfdOffset = u32(tiffStart + 4);
  const subIfd = readIfd(firstIfdOffset);
  if (subIfd) readIfd(subIfd);
  return tags;
}

export async function inspectImageBinary(file: File): Promise<InspectedImageInfo> {
  const slice = await file.slice(0, 131072).arrayBuffer();
  const bytes = new Uint8Array(slice);
  const magicSignatureHex = Array.from(bytes.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const declaredMime = file.type || 'unknown';

  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    let bitDepth = '8-bit';
    let colorModel = 'Unknown';
    let hasAlphaSupport = false;
    let compressionType = 'Deflate (Lossless ZIP)';
    let dpiX: number | null = null;
    let dpiY: number | null = null;
    let dpiSource = 'No embedded pHYs DPI chunk (standard screen 72/96 DPI)';
    const pngChunks: Array<{ key: string; value: string }> = [];

    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const len =
        ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
      const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
      const dataOff = offset + 8;

      if (type === 'IHDR' && len >= 13 && dataOff + 13 <= bytes.length) {
        const bd = bytes[dataOff + 8];
        const ct = bytes[dataOff + 9];
        const interlace = bytes[dataOff + 12];
        bitDepth = `${bd}-bit per channel`;
        const ctMap: Record<number, string> = {
          0: 'Grayscale',
          2: 'RGB (Truecolor)',
          3: 'Indexed Color Palette',
          4: 'Grayscale + Alpha',
          6: 'RGBA (Truecolor + Alpha)',
        };
        colorModel = ctMap[ct] || `Color Type ${ct}`;
        hasAlphaSupport = ct === 4 || ct === 6;
        compressionType = interlace === 1 ? 'Deflate Lossless (Adam7 Interlaced)' : 'Deflate Lossless';
      } else if (type === 'pHYs' && len === 9 && dataOff + 9 <= bytes.length) {
        const ppux = ((bytes[dataOff] << 24) | (bytes[dataOff + 1] << 16) | (bytes[dataOff + 2] << 8) | bytes[dataOff + 3]) >>> 0;
        const ppuy = ((bytes[dataOff + 4] << 24) | (bytes[dataOff + 5] << 16) | (bytes[dataOff + 6] << 8) | bytes[dataOff + 7]) >>> 0;
        const unit = bytes[dataOff + 8];
        if (unit === 1 && ppux > 0 && ppuy > 0) {
          dpiX = Math.round(ppux * 0.0254);
          dpiY = Math.round(ppuy * 0.0254);
          dpiSource = 'PNG pHYs metadata';
        }
      } else if (type === 'tEXt' && len > 0 && dataOff + len <= bytes.length) {
        const raw = bytes.slice(dataOff, dataOff + Math.min(len, 240));
        const nullIdx = raw.indexOf(0);
        if (nullIdx > 0) {
          const k = readAscii(raw, 0, nullIdx);
          const v = readAscii(raw, nullIdx + 1, raw.length - nullIdx - 1);
          if (k && v) pngChunks.push({ key: k, value: v });
        }
      }

      if (type === 'IEND') break;
      offset += 12 + len;
    }

    return {
      detectedFormat: 'PNG',
      magicSignatureHex,
      declaredMime,
      extensionMatchesSignature: ext === 'png' && declaredMime === 'image/png',
      bitDepth,
      colorModel,
      hasAlphaSupport,
      compressionType,
      dpiX,
      dpiY,
      dpiSource,
      exifTags: [],
      pngChunks,
    };
  }

  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let dpiX: number | null = null;
    let dpiY: number | null = null;
    let dpiSource = 'No embedded DPI header (camera/web default)';
    let bitDepth = '8-bit per channel';
    let colorModel = 'YCbCr (3 channels)';
    let compressionType = 'JPEG DCT (Lossy)';
    let exifTags: Array<{ tag: string; value: string }> = [];

    let i = 2;
    while (i + 4 < bytes.length) {
      if (bytes[i] !== 0xff) break;
      const marker = bytes[i + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
      if (segLen < 2) break;

      if (marker === 0xe0 && i + 16 < bytes.length) {
        const jfif = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
        if (jfif === 'JFIF') {
          const units = bytes[i + 11];
          const xDen = (bytes[i + 12] << 8) | bytes[i + 13];
          const yDen = (bytes[i + 14] << 8) | bytes[i + 15];
          if (units === 1 && xDen > 0 && yDen > 0) {
            dpiX = xDen;
            dpiY = yDen;
            dpiSource = 'JPEG JFIF header (DPI)';
          } else if (units === 2 && xDen > 0 && yDen > 0) {
            dpiX = Math.round(xDen * 2.54);
            dpiY = Math.round(yDen * 2.54);
            dpiSource = 'JPEG JFIF header (DPC converted to DPI)';
          }
        }
      } else if (marker === 0xe1 && i + 12 < bytes.length) {
        const exifHeader = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
        if (exifHeader === 'Exif') {
          exifTags = parseExifBlock(bytes, i + 10);
        }
      } else if ((marker === 0xc0 || marker === 0xc2) && i + 10 < bytes.length) {
        const precision = bytes[i + 4];
        const comps = bytes[i + 9];
        bitDepth = `${precision}-bit per channel`;
        colorModel = comps === 1 ? 'Grayscale (1 channel)' : comps === 4 ? 'CMYK (4 channels)' : 'YCbCr (3 channels)';
        compressionType = marker === 0xc2 ? 'JPEG Progressive DCT' : 'JPEG Baseline DCT';
      }

      i += 2 + segLen;
    }

    return {
      detectedFormat: 'JPEG',
      magicSignatureHex,
      declaredMime,
      extensionMatchesSignature: (ext === 'jpg' || ext === 'jpeg') && declaredMime === 'image/jpeg',
      bitDepth,
      colorModel,
      hasAlphaSupport: false,
      compressionType,
      dpiX,
      dpiY,
      dpiSource,
      exifTags,
      pngChunks: [],
    };
  }

  // WEBP (RIFF....WEBP)
  if (
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF' &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WEBP'
  ) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    let compressionType = 'WEBP';
    let hasAlphaSupport = false;
    if (chunk === 'VP8 ') {
      compressionType = 'WEBP Lossy (VP8)';
    } else if (chunk === 'VP8L') {
      compressionType = 'WEBP Lossless (VP8L)';
      hasAlphaSupport = true;
    } else if (chunk === 'VP8X') {
      const flags = bytes[20] || 0;
      hasAlphaSupport = (flags & 0x10) !== 0;
      const isAnim = (flags & 0x02) !== 0;
      compressionType = `WEBP Extended (VP8X${isAnim ? ', Animated' : ''})`;
    }

    return {
      detectedFormat: 'WEBP',
      magicSignatureHex,
      declaredMime,
      extensionMatchesSignature: ext === 'webp' && declaredMime === 'image/webp',
      bitDepth: '8-bit per channel',
      colorModel: hasAlphaSupport ? 'YUV/RGBA + Alpha' : 'YUV (3 channels)',
      hasAlphaSupport,
      compressionType,
      dpiX: null,
      dpiY: null,
      dpiSource: 'WEBP RIFF container (no standard DPI header)',
      exifTags: [],
      pngChunks: [],
    };
  }

  return {
    detectedFormat: 'Unknown',
    magicSignatureHex,
    declaredMime,
    extensionMatchesSignature: false,
    bitDepth: 'Unknown',
    colorModel: 'Unknown',
    hasAlphaSupport: false,
    compressionType: 'Unknown',
    dpiX: null,
    dpiY: null,
    dpiSource: 'Unknown image format',
    exifTags: [],
    pngChunks: [],
  };
}
