export interface ImageBorderOption {
  sizePx: number;
  color: string;
  innerPaddingPx?: number;
  innerColor?: string;
}

export interface ImageWatermarkOption {
  text: string;
  opacity: number;
  sizePx: number;
  color: string;
  position: 'center' | 'diagonal' | 'bottom-right' | 'bottom-left' | 'top-left' | 'tiled';
}

export interface ImageWorkerRequest {
  id: string;
  buffer: ArrayBuffer;
  mimeType: string;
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
}

function drawWatermarkOnContext(
  ctx: OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  wm: ImageWatermarkOption,
) {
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

self.onmessage = async (event: MessageEvent<ImageWorkerRequest>) => {
  const req = event.data;
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      self.postMessage({ id: req.id, error: 'OffscreenCanvas not supported' });
      return;
    }

    const blob = new Blob([req.buffer], { type: req.mimeType });
    const bitmap = await createImageBitmap(blob);

    const sx = req.crop ? Math.max(0, Math.round(req.crop.x)) : 0;
    const sy = req.crop ? Math.max(0, Math.round(req.crop.y)) : 0;
    const sw = req.crop
      ? Math.max(1, Math.min(bitmap.width - sx, Math.round(req.crop.width)))
      : bitmap.width;
    const sh = req.crop
      ? Math.max(1, Math.min(bitmap.height - sy, Math.round(req.crop.height)))
      : bitmap.height;

    const targetW = req.width && req.width > 0 ? Math.round(req.width) : sw;
    const targetH = req.height && req.height > 0 ? Math.round(req.height) : sh;

    const rad = ((req.rotateDeg || 0) * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const innerW = Math.max(1, Math.round(targetW * absCos + targetH * absSin));
    const innerH = Math.max(1, Math.round(targetW * absSin + targetH * absCos));

    const innerCanvas = new OffscreenCanvas(innerW, innerH);
    const innerCtx = innerCanvas.getContext('2d');
    if (!innerCtx) {
      bitmap.close();
      self.postMessage({ id: req.id, error: '2D context unavailable' });
      return;
    }

    if (req.outputMime === 'image/jpeg' || req.backgroundHex) {
      innerCtx.fillStyle = req.backgroundHex || '#ffffff';
      innerCtx.fillRect(0, 0, innerW, innerH);
    }

    const filterParts: string[] = [];
    if (req.grayscale) filterParts.push('grayscale(100%)');
    if (req.blurRadius && req.blurRadius > 0) filterParts.push(`blur(${req.blurRadius}px)`);
    const supportsFilter = typeof innerCtx.filter === 'string';

    innerCtx.save();
    if (filterParts.length > 0 && supportsFilter) {
      innerCtx.filter = filterParts.join(' ');
    }
    innerCtx.translate(innerW / 2, innerH / 2);
    if (rad !== 0) innerCtx.rotate(rad);
    innerCtx.scale(req.flipH ? -1 : 1, req.flipV ? -1 : 1);
    innerCtx.drawImage(bitmap, sx, sy, sw, sh, -targetW / 2, -targetH / 2, targetW, targetH);
    innerCtx.restore();
    bitmap.close();

    // Deterministic grayscale fallback if OffscreenCanvas lacks ctx.filter
    if (req.grayscale && !supportsFilter) {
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

    if (req.watermark?.text) {
      drawWatermarkOnContext(innerCtx, innerW, innerH, req.watermark);
    }

    let finalCanvas = innerCanvas;
    if (req.border && (req.border.sizePx > 0 || (req.border.innerPaddingPx || 0) > 0)) {
      const bSize = Math.max(0, Math.round(req.border.sizePx));
      const pad = Math.max(0, Math.round(req.border.innerPaddingPx || 0));
      const outW = innerW + (bSize + pad) * 2;
      const outH = innerH + (bSize + pad) * 2;
      const framed = new OffscreenCanvas(outW, outH);
      const fCtx = framed.getContext('2d');
      if (fCtx) {
        fCtx.fillStyle = req.border.color || '#0f172a';
        fCtx.fillRect(0, 0, outW, outH);
        if (pad > 0) {
          fCtx.fillStyle = req.border.innerColor || '#ffffff';
          fCtx.fillRect(bSize, bSize, innerW + pad * 2, innerH + pad * 2);
        }
        fCtx.drawImage(innerCanvas, bSize + pad, bSize + pad);
        finalCanvas = framed;
      }
    }

    const outBlob = await finalCanvas.convertToBlob({
      type: req.outputMime,
      quality: req.outputMime === 'image/png' ? undefined : req.quality,
    });
    const outBuffer = await outBlob.arrayBuffer();
    self.postMessage(
      {
        id: req.id,
        buffer: outBuffer,
        mime: req.outputMime,
        width: finalCanvas.width,
        height: finalCanvas.height,
      },
      { transfer: [outBuffer] },
    );
  } catch (err) {
    self.postMessage({
      id: req.id,
      error: err instanceof Error ? err.message : 'Image processing failed in worker.',
    });
  }
};
