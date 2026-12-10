let pdfjsInitialized = false;

export async function getPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjsInitialized) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
    pdfjsInitialized = true;
  }
  return pdfjs;
}

export async function renderPdfPageThumbnails(
  file: File,
  maxPages = 40,
  scale = 0.4,
): Promise<{ pageCount: number; thumbnails: string[] }> {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pageCount = doc.numPages;
  const limit = Math.min(pageCount, maxPages);
  const thumbnails: string[] = [];

  for (let i = 1; i <= limit; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      thumbnails.push(canvas.toDataURL('image/jpeg', 0.75));
    }
  }
  return { pageCount, thumbnails };
}
