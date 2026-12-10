export type PhysicalUnit = 'mm' | 'cm' | 'in';

export function toMm(value: number, unit: PhysicalUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (unit === 'cm') return value * 10;
  if (unit === 'in') return value * 25.4;
  return value;
}

export function fromMm(mm: number, unit: PhysicalUnit): number {
  if (unit === 'cm') return Number((mm / 10).toFixed(2));
  if (unit === 'in') return Number((mm / 25.4).toFixed(3));
  return Number(mm.toFixed(1));
}

export function isWinAnsiSafe(text: string): boolean {
  // Standard Type1 Helvetica/Times fonts only encode Windows-1252 / Latin-1 printable range safely
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 10 || code === 13 || code === 9) continue;
    if (code >= 32 && code <= 126) continue;
    if (code >= 160 && code <= 255) continue;
    return false;
  }
  return true;
}

export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function formatMoney(val: number, symbol = '$'): string {
  const rounded = roundMoney(val);
  return `${symbol}${rounded.toFixed(2)}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Print an HTML string cleanly inside a sandboxed hidden iframe without popups (`window.open`).
 * Caller must ensure only controlled/sanitized markup is passed.
 */
export function printHtmlDocument(title: string, bodyHtml: string, pageSizeCss = 'A4 portrait'): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const safeTitle = title.replace(/[<>&"']/g, '');
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: ${pageSizeCss}; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const trigger = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 1200);
    }
  };

  setTimeout(trigger, 150);
}

export async function canvasToPdfBlob(
  canvases: HTMLCanvasElement[],
  pageWidthMm: number,
  pageHeightMm: number,
): Promise<Blob> {
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const doc = await PDFDocument.create();
  const ptPerMm = 72 / 25.4;
  const wPt = pageWidthMm * ptPerMm;
  const hPt = pageHeightMm * ptPerMm;

  for (const canvas of canvases) {
    const pngBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (!b) return reject(new Error('Failed to encode canvas page'));
        b.arrayBuffer().then(resolve).catch(reject);
      }, 'image/png');
    });
    const img = await doc.embedPng(pngBytes);
    const page = doc.addPage([wPt, hPt]);
    page.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt });
  }
  const bytes = await doc.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}
