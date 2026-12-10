import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Copy,
  Check,
  Download,
  AlertCircle,
  Upload,
  ExternalLink,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode } from '../context/WorkspaceModeContext';

interface QrBarcodeWorkspaceProps {
  slug: string;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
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

function downloadSvgString(svg: string, filename: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, filename);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(fgHex);
  const l2 = lum(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function isHttpUrl(val: string): boolean {
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

async function verifyQrDataUrlScannable(dataUrl: string): Promise<boolean> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Load failed'));
      el.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const jsQR = (await import('jsqr')).default;
    const decoded = jsQR(imgData.data, imgData.width, imgData.height);
    return Boolean(decoded?.data);
  } catch {
    return false;
  }
}

export const QrBarcodeWorkspace: React.FC<QrBarcodeWorkspaceProps> = ({ slug }) => {
  const { recordToolUsage } = useApp();
  const { mode: workspaceMode } = useWorkspaceMode();
  const isScanner = slug === 'qr-scanner' || slug === 'barcode-scanner';
  const isBarcodeGen =
    slug === 'barcode-generator' || slug === 'ean13-generator' || slug === 'code128-generator';
  const isBulkQr = slug === 'bulk-qr-generator';

  // Common QR states
  const [textVal, setTextVal] = useState('https://everythingconverter.app');
  const [wifiSsid, setWifiSsid] = useState('Office_WiFi');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiAuth, setWifiAuth] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);

  const [contactName, setContactName] = useState('Alex Rahman');
  const [contactPhone, setContactPhone] = useState('+8801700000000');
  const [contactEmail, setContactEmail] = useState('alex@example.com');
  const [contactOrg, setContactOrg] = useState('Everything Converter');
  const [contactUrl, setContactUrl] = useState('https://example.com');

  // Phone, Email, WhatsApp, Location, UPI states
  const [phoneInput, setPhoneInput] = useState('+8801700000000');
  const [emailTo, setEmailTo] = useState('hello@example.com');
  const [emailSubject, setEmailSubject] = useState('Inquiry');
  const [emailBody, setEmailBody] = useState('Hello, I would like to connect.');
  const [waNumber, setWaNumber] = useState('8801700000000');
  const [waMessage, setWaMessage] = useState('Hi! Reaching out via QR code.');
  const [locLat, setLocLat] = useState('23.8103');
  const [locLng, setLocLng] = useState('90.4125');
  const [locLabel, setLocLabel] = useState('Dhaka Center');
  const [locFormat, setLocFormat] = useState<'geo' | 'maps'>('geo');
  const [upiId, setUpiId] = useState('merchant@upi');
  const [upiName, setUpiName] = useState('Store Payee');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiNote, setUpiNote] = useState('Payment');

  // Visual QR Customization & Logo states
  const [qrSize, setQrSize] = useState(320);
  const [qrMargin, setQrMargin] = useState(2);
  const [qrFg, setQrFg] = useState('#0f172a');
  const [qrBg, setQrBg] = useState('#ffffff');
  const [qrEcc, setQrEcc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [qrSvg, setQrSvg] = useState('');
  const [qrVerified, setQrVerified] = useState<boolean | null>(null);

  // Logo overlay states (for qr-logo-maker)
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');
  const [logoScalePct, setLogoScalePct] = useState<number>(18);
  const [logoBgPadding, setLogoBgPadding] = useState<boolean>(true);
  const [logoShape, setLogoShape] = useState<'rounded' | 'square'>('rounded');

  // Bulk QR Generator states
  const [bulkInput, setBulkInput] = useState(
    'Item-101, https://example.com/101\nItem-102, https://example.com/102\nItem-103, https://example.com/103',
  );
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState('');
  const [bulkResults, setBulkResults] = useState<
    Array<{ id: string; label: string; payload: string; pngUrl: string; verified: boolean }>
  >([]);

  // Barcode generator states
  const [barcodeFormat, setBarcodeFormat] = useState<'CODE128' | 'EAN13' | 'CODE39' | 'UPC'>(
    slug === 'ean13-generator' ? 'EAN13' : 'CODE128',
  );
  const [barcodeValue, setBarcodeValue] = useState(
    slug === 'ean13-generator' ? '590123412345' : 'EC-2026-1001',
  );
  const [barcodeWidth, setBarcodeWidth] = useState(2);
  const [barcodeHeight, setBarcodeHeight] = useState(90);
  const [barcodeShowText, setBarcodeShowText] = useState(true);
  const barcodeSvgRef = useRef<SVGSVGElement | null>(null);
  const [barcodeSvgString, setBarcodeSvgString] = useState('');

  // Scanner states
  const [scanResult, setScanResult] = useState('');
  const [linkConfirmOpen, setLinkConfirmOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setScanResult('');
    setLinkConfirmOpen(false);
    setQrVerified(null);
    setBulkResults([]);

    if (slug === 'ean13-generator') {
      setBarcodeFormat('EAN13');
      setBarcodeValue('590123412345');
    } else if (slug === 'code128-generator') {
      setBarcodeFormat('CODE128');
      setBarcodeValue('EC-2026-1001');
    } else if (slug === 'barcode-generator') {
      setBarcodeFormat('CODE128');
      setBarcodeValue('1234567890');
    } else if (slug === 'text-to-qr') {
      setTextVal('Hello from Everything Converter');
    } else if (slug === 'url-to-qr' || slug === 'qr-color-customizer' || slug === 'qr-logo-maker') {
      setTextVal('https://example.com');
    }
    if (slug === 'qr-logo-maker') {
      setQrEcc('H');
    } else {
      setQrEcc('M');
    }
    return () => stopCamera();
  }, [slug]);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // Compute QR payload for single-QR tools
  const getQrPayload = (): string => {
    if (slug === 'wifi-qr') {
      const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
      return `WIFI:T:${wifiAuth};S:${esc(wifiSsid)};P:${wifiAuth === 'nopass' ? '' : esc(wifiPass)};H:${wifiHidden ? 'true' : 'false'};;`;
    }
    if (slug === 'contact-qr') {
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${contactName}`,
        contactOrg ? `ORG:${contactOrg}` : '',
        contactPhone ? `TEL:${contactPhone}` : '',
        contactEmail ? `EMAIL:${contactEmail}` : '',
        contactUrl ? `URL:${contactUrl}` : '',
        'END:VCARD',
      ]
        .filter(Boolean)
        .join('\n');
    }
    if (slug === 'phone-qr') {
      const cleaned = phoneInput.replace(/[^+\d]/g, '');
      return cleaned ? `tel:${cleaned}` : '';
    }
    if (slug === 'email-qr') {
      if (!emailTo.trim()) return '';
      const params = new URLSearchParams();
      if (emailSubject.trim()) params.set('subject', emailSubject.trim());
      if (emailBody.trim()) params.set('body', emailBody.trim());
      const q = params.toString();
      return `mailto:${emailTo.trim()}${q ? `?${q}` : ''}`;
    }
    if (slug === 'whatsapp-qr') {
      const digits = waNumber.replace(/[^\d]/g, '');
      if (!digits) return '';
      const q = waMessage.trim() ? `?text=${encodeURIComponent(waMessage.trim())}` : '';
      return `https://wa.me/${digits}${q}`;
    }
    if (slug === 'location-qr') {
      const lat = Number(locLat);
      const lng = Number(locLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return '';
      }
      if (locFormat === 'maps') {
        return `https://maps.google.com/?q=${lat},${lng}`;
      }
      return locLabel.trim()
        ? `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(locLabel.trim())})`
        : `geo:${lat},${lng}`;
    }
    if (slug === 'upi-payment-qr') {
      if (!upiId.trim() || !upiId.includes('@')) return '';
      const params = new URLSearchParams();
      params.set('pa', upiId.trim());
      if (upiName.trim()) params.set('pn', upiName.trim());
      if (upiAmount.trim() && Number(upiAmount) > 0) params.set('am', Number(upiAmount).toFixed(2));
      params.set('cu', 'INR');
      if (upiNote.trim()) params.set('tn', upiNote.trim());
      return `upi://pay?${params.toString()}`;
    }
    return textVal;
  };

  // Generate QR dynamically + verify readability via jsQR
  useEffect(() => {
    if (isScanner || isBarcodeGen || isBulkQr) return;
    const payload = getQrPayload();
    if (!payload.trim()) {
      setQrPngUrl('');
      setQrSvg('');
      setQrVerified(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        setError(null);
        const QRCode = (await import('qrcode')).default;
        const effectiveEcc = slug === 'qr-logo-maker' && logoDataUrl ? 'H' : qrEcc;
        const [rawPng, svg] = await Promise.all([
          QRCode.toDataURL(payload, {
            width: qrSize,
            margin: qrMargin,
            errorCorrectionLevel: effectiveEcc,
            color: { dark: qrFg, light: qrBg },
          }),
          QRCode.toString(payload, {
            type: 'svg',
            width: qrSize,
            margin: qrMargin,
            errorCorrectionLevel: effectiveEcc,
            color: { dark: qrFg, light: qrBg },
          }),
        ]);

        let finalPng = rawPng;
        if (slug === 'qr-logo-maker' && logoDataUrl) {
          const [qrImg, logoImg] = await Promise.all([
            new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('QR render error'));
              el.src = rawPng;
            }),
            new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Logo decode error'));
              el.src = logoDataUrl;
            }),
          ]);

          const canvas = document.createElement('canvas');
          canvas.width = qrSize;
          canvas.height = qrSize;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(qrImg, 0, 0, qrSize, qrSize);
            const boxSize = Math.round((qrSize * logoScalePct) / 100);
            const bx = Math.round((qrSize - boxSize) / 2);
            const by = Math.round((qrSize - boxSize) / 2);

            if (logoBgPadding) {
              const pad = Math.max(4, Math.round(boxSize * 0.14));
              ctx.fillStyle = qrBg;
              if (logoShape === 'rounded') {
                const r = Math.min(14, Math.round(boxSize * 0.2));
                const rx = bx - pad;
                const ry = by - pad;
                const rw = boxSize + pad * 2;
                const rh = boxSize + pad * 2;
                ctx.beginPath();
                ctx.moveTo(rx + r, ry);
                ctx.lineTo(rx + rw - r, ry);
                ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
                ctx.lineTo(rx + rw, ry + rh - r);
                ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
                ctx.lineTo(rx + r, ry + rh);
                ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
                ctx.lineTo(rx, ry + r);
                ctx.quadraticCurveTo(rx, ry, rx + r, ry);
                ctx.closePath();
                ctx.fill();
              } else {
                ctx.fillRect(bx - pad, by - pad, boxSize + pad * 2, boxSize + pad * 2);
              }
            }

            const ratio = Math.min(boxSize / logoImg.width, boxSize / logoImg.height);
            const dw = logoImg.width * ratio;
            const dh = logoImg.height * ratio;
            ctx.drawImage(logoImg, (qrSize - dw) / 2, (qrSize - dh) / 2, dw, dh);
            finalPng = canvas.toDataURL('image/png');
          }
        }

        const readable = await verifyQrDataUrlScannable(finalPng);
        if (!cancelled) {
          setQrPngUrl(finalPng);
          setQrSvg(slug === 'qr-logo-maker' && logoDataUrl ? '' : svg);
          setQrVerified(readable);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'QR generation failed.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    slug,
    textVal,
    wifiSsid,
    wifiPass,
    wifiAuth,
    wifiHidden,
    contactName,
    contactPhone,
    contactEmail,
    contactOrg,
    contactUrl,
    phoneInput,
    emailTo,
    emailSubject,
    emailBody,
    waNumber,
    waMessage,
    locLat,
    locLng,
    locLabel,
    locFormat,
    upiId,
    upiName,
    upiAmount,
    upiNote,
    qrSize,
    qrMargin,
    qrFg,
    qrBg,
    qrEcc,
    logoDataUrl,
    logoScalePct,
    logoBgPadding,
    logoShape,
    isScanner,
    isBarcodeGen,
    isBulkQr,
  ]);

  // Bulk QR Generator batch handler
  const handleRunBulkQr = async () => {
    setError(null);
    const lines = bulkInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setError('Enter at least one line of text or "label, content" pair.');
      return;
    }
    if (lines.length > 100) {
      setError('Safe batch limit is 100 QR codes per run to keep the browser responsive.');
      return;
    }

    setBulkProcessing(true);
    setBulkResults([]);
    try {
      const QRCode = (await import('qrcode')).default;
      const out: Array<{ id: string; label: string; payload: string; pngUrl: string; verified: boolean }> = [];

      for (let i = 0; i < lines.length; i++) {
        setBulkProgress(`Generating ${i + 1} of ${lines.length}...`);
        const raw = lines[i];
        let label = `qr-${i + 1}`;
        let payload = raw;
        const commaIdx = raw.indexOf(',');
        if (commaIdx > 0 && commaIdx < 60) {
          const left = raw.slice(0, commaIdx).trim();
          const right = raw.slice(commaIdx + 1).trim();
          if (left && right) {
            label = left.replace(/[^a-zA-Z0-9_-]+/g, '-');
            payload = right;
          }
        }

        const pngUrl = await QRCode.toDataURL(payload, {
          width: qrSize,
          margin: qrMargin,
          errorCorrectionLevel: qrEcc,
          color: { dark: qrFg, light: qrBg },
        });
        const verified = await verifyQrDataUrlScannable(pngUrl);
        out.push({ id: `${i}-${label}`, label, payload, pngUrl, verified });

        // Yield to UI loop every 8 items so page never freezes
        if (i % 8 === 7) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      setBulkResults(out);
      void recordToolUsage(slug, `Generated ${out.length} bulk QR codes`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk QR generation failed.');
    } finally {
      setBulkProcessing(false);
      setBulkProgress('');
    }
  };

  const downloadBulkZip = async () => {
    if (bulkResults.length === 0) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    for (const item of bulkResults) {
      const base64 = item.pngUrl.split(',')[1] || '';
      zip.file(`${item.label}.png`, base64, { base64: true });
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, 'bulk-qr-codes.zip');
  };

  // Generate Barcode dynamically
  useEffect(() => {
    if (!isBarcodeGen) return;
    if (!barcodeValue.trim()) {
      setBarcodeSvgString('');
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        setError(null);
        const JsBarcode = (await import('jsbarcode')).default;
        const svgEl = barcodeSvgRef.current;
        if (!svgEl) return;

        let val = barcodeValue.trim();
        if (barcodeFormat === 'EAN13' && /^\d{12}$/.test(val)) {
          let sum = 0;
          for (let i = 0; i < 12; i++) {
            sum += Number(val[i]) * (i % 2 === 0 ? 1 : 3);
          }
          const check = (10 - (sum % 10)) % 10;
          val = `${val}${check}`;
        }

        JsBarcode(svgEl, val, {
          format: barcodeFormat,
          width: barcodeWidth,
          height: barcodeHeight,
          displayValue: barcodeShowText,
          background: '#ffffff',
          lineColor: '#0f172a',
          margin: 12,
        });

        if (!cancelled) {
          setBarcodeSvgString(svgEl.outerHTML);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Invalid input for the selected barcode format.',
          );
          setBarcodeSvgString('');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isBarcodeGen, barcodeFormat, barcodeValue, barcodeWidth, barcodeHeight, barcodeShowText]);

  const downloadBarcodePng = () => {
    if (!barcodeSvgString) return;
    const svgBlob = new Blob([barcodeSvgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width * 2;
      canvas.height = img.height * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        downloadDataUrl(canvas.toDataURL('image/png'), `${slug}.png`);
        void recordToolUsage(slug, `Exported ${barcodeFormat} barcode`);
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const scanImageFile = async (file: File) => {
    setError(null);
    setScanResult('');
    setLinkConfirmOpen(false);
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image file.'));
        el.src = url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);

      if (slug === 'qr-scanner') {
        const jsQR = (await import('jsqr')).default;
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (code?.data) {
          setScanResult(code.data);
          void recordToolUsage(slug, 'Decoded QR from image');
          return;
        }
      }

      const { BrowserMultiFormatReader } = await import('@zxing/library');
      const reader = new BrowserMultiFormatReader();
      try {
        const res = await reader.decodeFromImageUrl(url);
        setScanResult(res.getText());
        void recordToolUsage(slug, 'Decoded code from image');
      } catch {
        setError('No readable QR code or barcode detected in this image.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const startCamera = async () => {
    setError(null);
    setScanResult('');
    setLinkConfirmOpen(false);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera API is unavailable in this browser or context. Please upload an image to scan instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const jsQR = slug === 'qr-scanner' ? (await import('jsqr')).default : null;
      const zxing = slug === 'barcode-scanner' ? await import('@zxing/library') : null;
      const zxingReader = zxing ? new zxing.BrowserMultiFormatReader() : null;

      const scanFrame = () => {
        const vid = videoRef.current;
        if (!vid || !streamRef.current) return;
        if (vid.readyState === vid.HAVE_ENOUGH_DATA && vid.videoWidth > 0) {
          const canvas = document.createElement('canvas');
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            if (jsQR) {
              const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const found = jsQR(data.data, data.width, data.height);
              if (found?.data) {
                setScanResult(found.data);
                void recordToolUsage(slug, 'Decoded QR via camera');
                stopCamera();
                return;
              }
            } else if (zxingReader && zxing) {
              try {
                const lumSource = new zxing.HTMLCanvasElementLuminanceSource(canvas);
                const bitmap = new zxing.BinaryBitmap(new zxing.HybridBinarizer(lumSource));
                const res = zxingReader.decodeBitmap(bitmap);
                if (res?.getText()) {
                  setScanResult(res.getText());
                  void recordToolUsage(slug, 'Decoded barcode via camera');
                  stopCamera();
                  return;
                }
              } catch {
                // continue scanning next frame
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setError('Camera permission denied or camera unavailable on this device. You can still scan from an uploaded image.');
      stopCamera();
    }
  };

  if (isScanner) {
    const resultIsUrl = isHttpUrl(scanResult);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700">
            <Upload className="w-4 h-4" />
            <span>Upload Image to Scan</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void scanImageFile(f);
                e.target.value = '';
              }}
            />
          </label>

          {!cameraActive ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Camera className="w-4 h-4" />
              <span>Start Camera Scanner</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-300"
            >
              <CameraOff className="w-4 h-4" />
              <span>Stop Camera</span>
            </button>
          )}
        </div>

        {cameraActive && (
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-black max-w-lg">
            <video ref={videoRef} className="w-full h-auto" muted playsInline />
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {scanResult && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Decoded Result
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(scanResult);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-xs font-medium"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>

                {resultIsUrl && !linkConfirmOpen && (
                  <button
                    type="button"
                    onClick={() => setLinkConfirmOpen(true)}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Link...
                  </button>
                )}
              </div>
            </div>
            <pre className="whitespace-pre-wrap break-all rounded-lg bg-white dark:bg-slate-900 p-3 text-sm font-mono">
              {scanResult}
            </pre>

            {resultIsUrl && linkConfirmOpen && (
              <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs space-y-2">
                <p className="font-medium text-amber-900 dark:text-amber-200">
                  Confirm destination before opening external website:
                </p>
                <p className="font-mono break-all text-slate-800 dark:text-slate-200">{scanResult.trim()}</p>
                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={scanResult.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Confirm & Visit Site
                  </a>
                  <button
                    type="button"
                    onClick={() => setLinkConfirmOpen(false)}
                    className="rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (isBarcodeGen) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          {slug === 'barcode-generator' && (
            <div>
              <label className="block text-xs font-medium mb-1">Barcode Symbology</label>
              <select
                value={barcodeFormat}
                onChange={(e) => setBarcodeFormat(e.target.value as 'CODE128' | 'EAN13' | 'CODE39' | 'UPC')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="CODE128">Code 128 (Alphanumeric)</option>
                <option value="EAN13">EAN-13 (12 or 13 digits)</option>
                <option value="CODE39">Code 39</option>
                <option value="UPC">UPC-A (11 or 12 digits)</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">
              {barcodeFormat === 'EAN13'
                ? 'Digits (12 digits auto-computes check digit, or 13 digits)'
                : 'Barcode Value'}
            </label>
            <input
              type="text"
              value={barcodeValue}
              onChange={(e) => setBarcodeValue(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Bar Width ({barcodeWidth}px)</label>
              <input
                type="range"
                min={1}
                max={4}
                step={0.5}
                value={barcodeWidth}
                onChange={(e) => setBarcodeWidth(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Height ({barcodeHeight}px)</label>
              <input
                type="range"
                min={40}
                max={160}
                value={barcodeHeight}
                onChange={(e) => setBarcodeHeight(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={barcodeShowText}
              onChange={(e) => setBarcodeShowText(e.target.checked)}
            />
            Show human-readable text below bars
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 space-y-4">
          {workspaceMode === 'live' && (
            <div className="w-full flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Live {barcodeFormat} Preview
              </span>
              <span className="font-mono font-normal text-slate-500">{barcodeValue.length} chars</span>
            </div>
          )}
          <div className="rounded-lg bg-white p-4 border border-slate-200 max-w-full overflow-x-auto">
            <svg ref={barcodeSvgRef} />
          </div>
          {barcodeSvgString && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={downloadBarcodePng}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadSvgString(barcodeSvgString, `${slug}.svg`);
                  void recordToolUsage(slug, `Exported ${barcodeFormat} SVG`);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Download SVG
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isBulkQr) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Enter one entry per line (optionally use <span className="font-mono">label, content</span> CSV format — max 100 entries)
          </label>
          <textarea
            rows={7}
            value={bulkInput}
            onChange={(e) => setBulkInput(e.target.value)}
            placeholder={'Item-101, https://example.com/101\nhttps://example.com/102'}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Size ({qrSize}px)</label>
              <input type="number" min={128} max={1024} step={32} value={qrSize} onChange={(e) => setQrSize(Math.max(128, Math.min(1024, Number(e.target.value))))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Correction</label>
              <select value={qrEcc} onChange={(e) => setQrEcc(e.target.value as 'L' | 'M' | 'Q' | 'H')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm">
                <option value="L">L (7%)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Foreground</label>
              <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Background</label>
              <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={bulkProcessing}
              onClick={() => void handleRunBulkQr()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {bulkProcessing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{bulkProcessing ? bulkProgress || 'Generating...' : 'Generate Bulk QR Codes'}</span>
            </button>

            {bulkResults.length > 0 && (
              <button
                type="button"
                onClick={() => void downloadBulkZip()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Download className="w-4 h-4" />
                <span>Download All ({bulkResults.length}) as ZIP</span>
              </button>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {bulkResults.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {bulkResults.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-center"
              >
                <img
                  src={item.pngUrl}
                  alt={item.label}
                  className="mx-auto h-36 w-36 rounded bg-white p-1 border border-slate-100"
                  referrerPolicy="no-referrer"
                />
                <div className="text-xs font-semibold truncate">{item.label}</div>
                <div className="text-[11px] text-slate-500 truncate font-mono">{item.payload}</div>
                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <span className={item.verified ? 'text-emerald-600' : 'text-amber-600'}>
                    {item.verified ? 'Scan Verified' : 'Check Contrast'}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadDataUrl(item.pngUrl, `${item.label}.png`)}
                    className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    PNG
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const ratio = contrastRatio(qrFg, qrBg);
  const lowContrast = ratio < 3.0;

  // Single QR Generator Views
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        {(slug === 'text-to-qr' ||
          slug === 'url-to-qr' ||
          slug === 'qr-color-customizer' ||
          slug === 'qr-logo-maker') && (
          <div>
            <label className="block text-xs font-medium mb-1">
              {slug === 'url-to-qr' ? 'Website URL' : 'Text or URL Content'}
            </label>
            <textarea
              rows={3}
              value={textVal}
              onChange={(e) => setTextVal(e.target.value)}
              placeholder={slug === 'url-to-qr' ? 'https://example.com' : 'Enter text or URL to encode...'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
        )}

        {slug === 'wifi-qr' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Network Name (SSID)</label>
              <input type="text" value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Security</label>
                <select value={wifiAuth} onChange={(e) => setWifiAuth(e.target.value as 'WPA' | 'WEP' | 'nopass')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">None (Open)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Password</label>
                <input type="text" disabled={wifiAuth === 'nopass'} value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm disabled:opacity-50" />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={wifiHidden} onChange={(e) => setWifiHidden(e.target.checked)} />
              Hidden network
            </label>
          </div>
        )}

        {slug === 'contact-qr' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Organization</label>
              <input type="text" value={contactOrg} onChange={(e) => setContactOrg(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input type="text" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Website</label>
              <input type="url" value={contactUrl} onChange={(e) => setContactUrl(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {slug === 'phone-qr' && (
          <div>
            <label className="block text-xs font-medium mb-1">Phone Number (include country code if needed)</label>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+8801700000000"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
            />
          </div>
        )}

        {slug === 'email-qr' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Recipient Email</label>
              <input type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Subject</label>
              <input type="text" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Message Body</label>
              <textarea rows={3} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {slug === 'whatsapp-qr' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">WhatsApp Number (Country code + number, digits only)</label>
              <input type="text" value={waNumber} onChange={(e) => setWaNumber(e.target.value)} placeholder="8801700000000" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Pre-filled Message (optional)</label>
              <textarea rows={3} value={waMessage} onChange={(e) => setWaMessage(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {slug === 'location-qr' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Latitude (-90 to 90)</label>
                <input type="text" value={locLat} onChange={(e) => setLocLat(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Longitude (-180 to 180)</label>
                <input type="text" value={locLng} onChange={(e) => setLocLng(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Place Label (optional)</label>
                <input type="text" value={locLabel} onChange={(e) => setLocLabel(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">URI Format</label>
                <select value={locFormat} onChange={(e) => setLocFormat(e.target.value as 'geo' | 'maps')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                  <option value="geo">Standard GEO URI (geo:lat,lng)</option>
                  <option value="maps">Google Maps HTTPS Link</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {slug === 'upi-payment-qr' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">UPI ID (VPA, e.g. name@bank)</label>
                <input type="text" value={upiId} onChange={(e) => setUpiId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Payee / Business Name</label>
                <input type="text" value={upiName} onChange={(e) => setUpiName(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Amount INR (optional)</label>
                <input type="number" min={0} step="0.01" value={upiAmount} onChange={(e) => setUpiAmount(e.target.value)} placeholder="Leave blank for open amount" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Transaction Note</label>
                <input type="text" value={upiNote} onChange={(e) => setUpiNote(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
              </div>
            </div>
            {upiId && !upiId.includes('@') && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Enter a valid UPI ID containing &quot;@&quot; (for example, <span className="font-mono">store@okaxis</span>).
              </p>
            )}
          </div>
        )}

        {slug === 'qr-logo-maker' && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900">
                <Upload className="w-3.5 h-3.5" />
                <span>{logoDataUrl ? 'Change Center Logo' : 'Upload Center Logo (PNG/JPG/SVG)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const reader = new FileReader();
                      reader.onload = () => setLogoDataUrl(String(reader.result || ''));
                      reader.readAsDataURL(f);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setLogoDataUrl('')}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove Logo
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">Logo Size ({logoScalePct}%)</label>
                <input type="range" min={10} max={25} value={logoScalePct} onChange={(e) => setLogoScalePct(Number(e.target.value))} className="w-full accent-blue-600" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Backing Shape</label>
                <select value={logoShape} onChange={(e) => setLogoShape(e.target.value as 'rounded' | 'square')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs">
                  <option value="rounded">Rounded Backing</option>
                  <option value="square">Square Backing</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs pb-1.5">
                <input type="checkbox" checked={logoBgPadding} onChange={(e) => setLogoBgPadding(e.target.checked)} />
                Contrast Safe Padding
              </label>
            </div>
          </div>
        )}

        {/* Style & Technical QR controls */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
          <div>
            <label className="block text-xs font-medium mb-1">Size ({qrSize}px)</label>
            <input type="number" min={128} max={1024} step={32} value={qrSize} onChange={(e) => setQrSize(Math.max(128, Math.min(1024, Number(e.target.value))))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Margin</label>
            <input type="number" min={1} max={6} value={qrMargin} onChange={(e) => setQrMargin(Math.max(1, Math.min(6, Number(e.target.value))))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Correction</label>
            <select
              value={slug === 'qr-logo-maker' && logoDataUrl ? 'H' : qrEcc}
              disabled={slug === 'qr-logo-maker' && Boolean(logoDataUrl)}
              onChange={(e) => setQrEcc(e.target.value as 'L' | 'M' | 'Q' | 'H')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm disabled:opacity-60"
            >
              <option value="L">L (7%)</option>
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30%)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Foreground</label>
            <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Background</label>
            <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 p-0.5" />
          </div>
        </div>

        {lowContrast && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            Contrast ratio is {ratio.toFixed(1)}:1. Most QR scanners require dark foreground modules on a light background (at least 3.5:1 contrast).
          </div>
        )}
      </div>

      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 space-y-4">
        {workspaceMode === 'live' && (
          <div className="w-full flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live QR Preview
            </span>
            <span className="font-mono font-normal text-slate-500">{qrSize}px · ECC {slug === 'qr-logo-maker' && logoDataUrl ? 'H' : qrEcc}</span>
          </div>
        )}
        {qrPngUrl ? (
          <>
            <img
              src={qrPngUrl}
              alt="Generated QR code"
              className="h-60 w-60 rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-2"
              referrerPolicy="no-referrer"
            />
            {qrVerified !== null && (
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  qrVerified
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                {qrVerified
                  ? 'Verified Scannable Output'
                  : 'Warning: Logo size or colors could reduce scan reliability'}
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  downloadDataUrl(qrPngUrl, `${slug}.png`);
                  void recordToolUsage(slug, 'Exported QR PNG');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              {qrSvg && (
                <button
                  type="button"
                  onClick={() => {
                    downloadSvgString(qrSvg, `${slug}.svg`);
                    void recordToolUsage(slug, 'Exported QR SVG');
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download SVG
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-500">Enter valid input fields to generate a QR code.</p>
        )}
      </div>
    </div>
  );
};
