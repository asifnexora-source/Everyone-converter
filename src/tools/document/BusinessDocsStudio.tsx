import React, { useCallback, useEffect, useState } from 'react';
import { Download, FolderOpen, Loader2, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/apiClient';
import { deleteLocalDraft, getLocalDrafts, LocalDocumentDraft, saveLocalDraft } from '../../lib/indexedDb';
import {
  canvasToPdfBlob,
  downloadBlob,
  formatMoney,
  loadImageElement,
  printHtmlDocument,
  roundMoney,
} from '../../utils/documentPdfExport';

export interface BusinessLineItem {
  description: string;
  hsnOrCategory: string;
  qty: number;
  unitPrice: number;
}

export interface SalaryRow {
  label: string;
  amount: number;
}

export function calculateInvoiceTotals(params: {
  items: Array<{ qty: number; unitPrice: number }>;
  discountType: 'percent' | 'flat';
  discountValue: number;
  taxPct: number;
  gstMode?: 'cgst_sgst' | 'igst';
}) {
  const safeTaxPct = Math.max(0, Math.min(100, Number.isFinite(params.taxPct) ? params.taxPct : 0));
  const subtotal = roundMoney(
    params.items.reduce((sum, item) => {
      const q = Math.max(0, Number.isFinite(item.qty) ? item.qty : 0);
      const p = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
      return roundMoney(sum + roundMoney(q * p));
    }, 0),
  );
  const rawDisc = Math.max(0, Number.isFinite(params.discountValue) ? params.discountValue : 0);
  const discountAmount =
    params.discountType === 'percent'
      ? roundMoney((subtotal * Math.min(100, rawDisc)) / 100)
      : roundMoney(Math.min(subtotal, rawDisc));
  const taxableAmount = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxAmount = roundMoney((taxableAmount * safeTaxPct) / 100);
  const cgst = params.gstMode === 'cgst_sgst' ? roundMoney(taxAmount / 2) : 0;
  const sgst = params.gstMode === 'cgst_sgst' ? roundMoney(taxAmount - cgst) : 0;
  const igst = params.gstMode === 'igst' ? taxAmount : 0;
  const grandTotal = roundMoney(taxableAmount + taxAmount);
  return { subtotal, discountAmount, taxableAmount, taxAmount, cgst, sgst, igst, grandTotal };
}

interface BusinessDocsStudioProps {
  slug: string;
}

interface BusinessDocState {
  docTitle: string;
  bizName: string;
  bizDetails: string;
  bizTaxId: string;
  clientLabel: string;
  clientName: string;
  clientDetails: string;
  clientTaxId: string;
  docNumber: string;
  docDate: string;
  dueDate: string;
  paymentMethod: string;
  paymentRef: string;
  currency: string;
  accentColor: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  taxPct: number;
  gstMode: 'cgst_sgst' | 'igst';
  notes: string;
  logoDataUrl: string | null;
  items: BusinessLineItem[];
  earnings: SalaryRow[];
  deductions: SalaryRow[];
}

function getBusinessPreset(slug: string): BusinessDocState {
  const today = new Date().toISOString().slice(0, 10);
  const base: BusinessDocState = {
    docTitle: 'INVOICE',
    bizName: '[Your Business Name]',
    bizDetails: '[Street Address, City, Country]\n[contact@business.example] · [+1 555-000-0000]',
    bizTaxId: '',
    clientLabel: 'Bill To',
    clientName: '[Customer / Client Name]',
    clientDetails: '[Client Address]\n[client@example.com]',
    clientTaxId: '',
    docNumber: 'INV-2026-001',
    docDate: today,
    dueDate: today,
    paymentMethod: 'Bank Transfer',
    paymentRef: 'TXN-000000',
    currency: '$',
    accentColor: '#1d4ed8',
    discountType: 'percent',
    discountValue: 0,
    taxPct: 10,
    gstMode: 'cgst_sgst',
    notes: 'Thank you for your business. Please reference the document number on payments.',
    logoDataUrl: null,
    items: [
      { description: '[Service or Product Item 1]', hsnOrCategory: 'General', qty: 1, unitPrice: 500 },
      { description: '[Service or Product Item 2]', hsnOrCategory: 'General', qty: 2, unitPrice: 125 },
    ],
    earnings: [
      { label: 'Basic Salary', amount: 3000 },
      { label: 'House Rent Allowance (HRA)', amount: 900 },
      { label: 'Transport & Medical Allowance', amount: 350 },
    ],
    deductions: [
      { label: 'Provident Fund (PF)', amount: 240 },
      { label: 'Income Tax (TDS)', amount: 210 },
    ],
  };

  if (slug === 'gst-invoice-maker') {
    return {
      ...base,
      docTitle: 'TAX INVOICE (GST)',
      bizTaxId: 'GSTIN: [22AAAAA0000A1Z5]',
      clientTaxId: 'Buyer GSTIN: [27BBBBB0000B1Z2]',
      docNumber: 'GST-2026-001',
      currency: '₹',
      taxPct: 18,
      items: [
        { description: '[Consulting / Software Service]', hsnOrCategory: '998314', qty: 1, unitPrice: 15000 },
        { description: '[Support Retainer]', hsnOrCategory: '998313', qty: 2, unitPrice: 4500 },
      ],
    };
  }
  if (slug === 'quotation-maker') {
    return { ...base, docTitle: 'QUOTATION / ESTIMATE', docNumber: 'QTN-2026-001', notes: 'Valid for 30 days from quotation date.' };
  }
  if (slug === 'receipt-maker' || slug === 'payment-receipt-maker') {
    return {
      ...base,
      docTitle: slug === 'payment-receipt-maker' ? 'PAYMENT RECEIPT' : 'RECEIPT',
      clientLabel: 'Received From',
      docNumber: 'RCP-2026-001',
      taxPct: 0,
      notes: 'Payment received in full with thanks.',
    };
  }
  if (slug === 'purchase-bill-maker') {
    return { ...base, docTitle: 'PURCHASE BILL', clientLabel: 'Vendor / Supplier', docNumber: 'PO-2026-001' };
  }
  if (slug === 'sales-invoice-maker') {
    return { ...base, docTitle: 'SALES INVOICE', docNumber: 'SLS-2026-001' };
  }
  if (slug === 'salary-slip-maker') {
    return {
      ...base,
      docTitle: 'EMPLOYEE SALARY SLIP',
      clientLabel: 'Employee Details',
      clientName: '[Employee Full Name]',
      clientDetails: 'Employee ID: [EMP-104] · Department: [Engineering]\nPay Period: [December 2026]',
      docNumber: 'PAY-2026-12',
      notes: 'System-generated pay slip. Contact HR/Payroll for any discrepancy.',
    };
  }
  if (slug === 'expense-report-maker') {
    return {
      ...base,
      docTitle: 'EXPENSE REPORT',
      clientLabel: 'Submitted By',
      clientName: '[Employee / Project Lead]',
      docNumber: 'EXP-2026-001',
      taxPct: 0,
      items: [
        { description: '[Client Travel & Transit]', hsnOrCategory: 'Travel', qty: 1, unitPrice: 145.5 },
        { description: '[Team Working Lunch]', hsnOrCategory: 'Meals', qty: 3, unitPrice: 24.25 },
      ],
      notes: 'All original receipts attached for reimbursement approval.',
    };
  }
  return base;
}

export const BusinessDocsStudio: React.FC<BusinessDocsStudioProps> = ({ slug }) => {
  const { user, recordToolUsage } = useApp();
  const [state, setState] = useState<BusinessDocState>(() => getBusinessPreset(slug));
  const [drafts, setDrafts] = useState<LocalDocumentDraft[]>([]);
  const [cloudDrafts, setCloudDrafts] = useState<LocalDocumentDraft[]>([]);
  const [draftName, setDraftName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const isSalary = slug === 'salary-slip-maker';
  const isGst = slug === 'gst-invoice-maker';
  const isReceipt = slug === 'payment-receipt-maker' || slug === 'receipt-maker';
  const isExpense = slug === 'expense-report-maker';

  useEffect(() => {
    setState(getBusinessPreset(slug));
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

  const totals = calculateInvoiceTotals({
    items: state.items,
    discountType: state.discountType,
    discountValue: state.discountValue,
    taxPct: state.taxPct,
    gstMode: isGst ? state.gstMode : undefined,
  });

  const grossEarnings = roundMoney(state.earnings.reduce((s, r) => roundMoney(s + Math.max(0, r.amount || 0)), 0));
  const totalDeductions = roundMoney(state.deductions.reduce((s, r) => roundMoney(s + Math.max(0, r.amount || 0)), 0));
  const netPay = roundMoney(grossEarnings - totalDeductions);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setState((p) => ({ ...p, logoDataUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const renderCanvas = async (): Promise<HTMLCanvasElement> => {
    const scale = 3.7795275591 * 2; // 192 DPI A4
    const pageWmm = 210;
    const pageHmm = 297;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pageWmm * scale);
    canvas.height = Math.round(pageHmm * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const m = 15 * scale;
    const contentW = canvas.width - m * 2;
    let y = m;

    // Header
    ctx.fillStyle = state.accentColor;
    ctx.fillRect(m, y, contentW, 5 * scale);
    y += 14 * scale;

    if (state.logoDataUrl) {
      try {
        const img = await loadImageElement(state.logoDataUrl);
        const h = 18 * scale;
        const w = h * (img.width / img.height);
        ctx.drawImage(img, m, y - 6, w, h);
      } catch {
        // ignore
      }
    }

    ctx.font = '700 44px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = state.accentColor;
    ctx.textAlign = 'right';
    ctx.fillText(state.docTitle, canvas.width - m, y + 28);

    ctx.font = '400 22px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(`No: ${state.docNumber}  |  Date: ${state.docDate}`, canvas.width - m, y + 60);
    if (slug === 'quotation-maker') {
      ctx.fillText(`Valid Until: ${state.dueDate}`, canvas.width - m, y + 90);
    } else if (isReceipt) {
      ctx.fillText(`Method: ${state.paymentMethod} (${state.paymentRef})`, canvas.width - m, y + 90);
    }

    ctx.textAlign = 'left';
    const bizX = state.logoDataUrl ? m + 34 * scale : m;
    ctx.font = '700 30px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(state.bizName, bizX, y + 18);
    y += 48;
    ctx.font = '400 21px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = '#475569';
    for (const line of [state.bizDetails, state.bizTaxId].filter(Boolean).join('\n').split('\n')) {
      ctx.fillText(line, bizX, y);
      y += 28;
    }

    y = Math.max(y + 20, m + 42 * scale);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(m, y, contentW, 24 * scale);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(m, y, contentW, 24 * scale);

    ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = state.accentColor;
    ctx.fillText(state.clientLabel.toUpperCase(), m + 18, y + 32);
    ctx.font = '700 25px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(state.clientName, m + 18, y + 66);
    ctx.font = '400 20px Plus Jakarta Sans, sans-serif';
    ctx.fillStyle = '#475569';
    let cy = y + 96;
    for (const line of [state.clientDetails, state.clientTaxId].filter(Boolean).join('\n').split('\n')) {
      ctx.fillText(line, m + 18, cy);
      cy += 26;
    }

    y += 24 * scale + 28;

    if (isSalary) {
      const halfW = (contentW - 24) / 2;
      const drawHalf = (title: string, rows: SalaryRow[], ox: number, color: string) => {
        let ry = y;
        ctx.fillStyle = color;
        ctx.fillRect(ox, ry, halfW, 44);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 22px Plus Jakarta Sans, sans-serif';
        ctx.fillText(title, ox + 14, ry + 29);
        ry += 44;
        for (const row of rows) {
          ctx.strokeStyle = '#e2e8f0';
          ctx.strokeRect(ox, ry, halfW, 44);
          ctx.fillStyle = '#0f172a';
          ctx.font = '400 21px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(row.label, ox + 14, ry + 29, halfW - 160);
          ctx.textAlign = 'right';
          ctx.fillText(formatMoney(row.amount, state.currency), ox + halfW - 14, ry + 29);
          ry += 44;
        }
        ctx.textAlign = 'left';
        return ry;
      };
      const y1 = drawHalf('EARNINGS', state.earnings, m, state.accentColor);
      const y2 = drawHalf('DEDUCTIONS', state.deductions, m + halfW + 24, '#334155');
      y = Math.max(y1, y2) + 34;

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(m, y, contentW, 110);
      ctx.strokeStyle = state.accentColor;
      ctx.strokeRect(m, y, contentW, 110);
      ctx.font = '600 22px Plus Jakarta Sans, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(`Gross Earnings: ${formatMoney(grossEarnings, state.currency)}`, m + 20, y + 40);
      ctx.fillText(`Total Deductions: ${formatMoney(totalDeductions, state.currency)}`, m + 20, y + 78);
      ctx.textAlign = 'right';
      ctx.font = '700 34px Plus Jakarta Sans, sans-serif';
      ctx.fillStyle = state.accentColor;
      ctx.fillText(`Net Pay: ${formatMoney(netPay, state.currency)}`, canvas.width - m - 20, y + 66);
      ctx.textAlign = 'left';
      y += 145;
    } else {
      // Table header
      ctx.fillStyle = state.accentColor;
      ctx.fillRect(m, y, contentW, 46);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
      ctx.fillText('Description', m + 16, y + 30);
      if (isGst || isExpense) {
        ctx.fillText(isGst ? 'HSN' : 'Category', m + contentW * 0.48, y + 30);
      }
      ctx.textAlign = 'right';
      ctx.fillText('Qty', m + contentW * 0.67, y + 30);
      ctx.fillText('Rate', m + contentW * 0.83, y + 30);
      ctx.fillText('Total', canvas.width - m - 14, y + 30);
      ctx.textAlign = 'left';
      y += 46;

      for (const item of state.items) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.strokeRect(m, y, contentW, 44);
        ctx.fillStyle = '#0f172a';
        ctx.font = '400 21px Plus Jakarta Sans, sans-serif';
        ctx.fillText(item.description, m + 16, y + 29, contentW * 0.45);
        if (isGst || isExpense) {
          ctx.fillStyle = '#64748b';
          ctx.fillText(item.hsnOrCategory, m + contentW * 0.48, y + 29, contentW * 0.14);
          ctx.fillStyle = '#0f172a';
        }
        ctx.textAlign = 'right';
        ctx.fillText(String(item.qty), m + contentW * 0.67, y + 29);
        ctx.fillText(formatMoney(item.unitPrice, state.currency), m + contentW * 0.83, y + 29);
        ctx.fillText(formatMoney(roundMoney(item.qty * item.unitPrice), state.currency), canvas.width - m - 14, y + 29);
        ctx.textAlign = 'left';
        y += 44;
      }

      y += 28;
      const sumX = canvas.width - m - 420;
      const addSumLine = (label: string, val: string, bold = false) => {
        ctx.font = `${bold ? '700 28px' : '400 22px'} Plus Jakarta Sans, sans-serif`;
        ctx.fillStyle = bold ? state.accentColor : '#334155';
        ctx.textAlign = 'left';
        ctx.fillText(label, sumX, y);
        ctx.textAlign = 'right';
        ctx.fillText(val, canvas.width - m - 10, y);
        ctx.textAlign = 'left';
        y += bold ? 40 : 32;
      };
      addSumLine('Subtotal', formatMoney(totals.subtotal, state.currency));
      if (totals.discountAmount > 0) {
        addSumLine('Discount', `-${formatMoney(totals.discountAmount, state.currency)}`);
      }
      if (isGst) {
        if (state.gstMode === 'cgst_sgst') {
          addSumLine(`CGST (${(state.taxPct / 2).toFixed(1)}%)`, formatMoney(totals.cgst, state.currency));
          addSumLine(`SGST (${(state.taxPct / 2).toFixed(1)}%)`, formatMoney(totals.sgst, state.currency));
        } else {
          addSumLine(`IGST (${state.taxPct}%)`, formatMoney(totals.igst, state.currency));
        }
      } else if (state.taxPct > 0) {
        addSumLine(`Tax (${state.taxPct}%)`, formatMoney(totals.taxAmount, state.currency));
      }
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(sumX, y - 18, 420, 2);
      y += 10;
      addSumLine('Grand Total', formatMoney(totals.grandTotal, state.currency), true);
    }

    if (state.notes.trim()) {
      y += 24;
      ctx.font = '700 20px Plus Jakarta Sans, sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText('Notes & Terms', m, y);
      y += 28;
      ctx.font = '400 20px Plus Jakarta Sans, sans-serif';
      ctx.fillText(state.notes, m, y, contentW);
    }

    return canvas;
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const canvas = await renderCanvas();
      const blob = await canvasToPdfBlob([canvas], 210, 297);
      downloadBlob(blob, `${state.docNumber || slug}.pdf`);
      void recordToolUsage(slug, 'Exported Business Document PDF');
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>');
    const body = isSalary
      ? `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:20px;">
        <table style="width:100%; border-collapse:collapse; font-size:10pt;">
          <thead><tr style="background:${state.accentColor}; color:#fff;"><th style="padding:8px; text-align:left;">Earnings</th><th style="padding:8px; text-align:right;">Amount</th></tr></thead>
          <tbody>${state.earnings.map((r) => `<tr><td style="padding:7px; border:1px solid #e2e8f0;">${esc(r.label)}</td><td style="padding:7px; border:1px solid #e2e8f0; text-align:right;">${formatMoney(r.amount, state.currency)}</td></tr>`).join('')}</tbody>
        </table>
        <table style="width:100%; border-collapse:collapse; font-size:10pt;">
          <thead><tr style="background:#334155; color:#fff;"><th style="padding:8px; text-align:left;">Deductions</th><th style="padding:8px; text-align:right;">Amount</th></tr></thead>
          <tbody>${state.deductions.map((r) => `<tr><td style="padding:7px; border:1px solid #e2e8f0;">${esc(r.label)}</td><td style="padding:7px; border:1px solid #e2e8f0; text-align:right;">${formatMoney(r.amount, state.currency)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div style="padding:14px; border:1px solid ${state.accentColor}; background:#f8fafc; display:flex; justify-content:space-between; align-items:center;">
        <div>Gross: <strong>${formatMoney(grossEarnings, state.currency)}</strong> · Deductions: <strong>${formatMoney(totalDeductions, state.currency)}</strong></div>
        <div style="font-size:14pt; font-weight:700; color:${state.accentColor};">Net Pay: ${formatMoney(netPay, state.currency)}</div>
      </div>`
      : `
      <table style="width:100%; border-collapse:collapse; font-size:10pt; margin-bottom:18px;">
        <thead><tr style="background:${state.accentColor}; color:#fff;">
          <th style="padding:8px; text-align:left;">Description</th>
          ${isGst || isExpense ? `<th style="padding:8px; text-align:left;">${isGst ? 'HSN' : 'Category'}</th>` : ''}
          <th style="padding:8px; text-align:right;">Qty</th>
          <th style="padding:8px; text-align:right;">Rate</th>
          <th style="padding:8px; text-align:right;">Total</th>
        </tr></thead>
        <tbody>${state.items.map((it) => `<tr>
          <td style="padding:7px; border:1px solid #e2e8f0;">${esc(it.description)}</td>
          ${isGst || isExpense ? `<td style="padding:7px; border:1px solid #e2e8f0;">${esc(it.hsnOrCategory)}</td>` : ''}
          <td style="padding:7px; border:1px solid #e2e8f0; text-align:right;">${it.qty}</td>
          <td style="padding:7px; border:1px solid #e2e8f0; text-align:right;">${formatMoney(it.unitPrice, state.currency)}</td>
          <td style="padding:7px; border:1px solid #e2e8f0; text-align:right;">${formatMoney(roundMoney(it.qty * it.unitPrice), state.currency)}</td>
        </tr>`).join('')}</tbody>
      </table>
      <div style="max-width:260px; margin-left:auto; font-size:10.5pt;">
        <div style="display:flex; justify-content:space-between; padding:3px 0;"><span>Subtotal</span><span>${formatMoney(totals.subtotal, state.currency)}</span></div>
        ${totals.discountAmount > 0 ? `<div style="display:flex; justify-content:space-between; padding:3px 0;"><span>Discount</span><span>-${formatMoney(totals.discountAmount, state.currency)}</span></div>` : ''}
        ${isGst ? (state.gstMode === 'cgst_sgst' ? `<div style="display:flex; justify-content:space-between; padding:3px 0;"><span>CGST (${(state.taxPct / 2).toFixed(1)}%)</span><span>${formatMoney(totals.cgst, state.currency)}</span></div><div style="display:flex; justify-content:space-between; padding:3px 0;"><span>SGST (${(state.taxPct / 2).toFixed(1)}%)</span><span>${formatMoney(totals.sgst, state.currency)}</span></div>` : `<div style="display:flex; justify-content:space-between; padding:3px 0;"><span>IGST (${state.taxPct}%)</span><span>${formatMoney(totals.igst, state.currency)}</span></div>`) : state.taxPct > 0 ? `<div style="display:flex; justify-content:space-between; padding:3px 0;"><span>Tax (${state.taxPct}%)</span><span>${formatMoney(totals.taxAmount, state.currency)}</span></div>` : ''}
        <div style="display:flex; justify-content:space-between; padding:8px 0 0; margin-top:6px; border-top:2px solid #cbd5e1; font-weight:700; font-size:13pt; color:${state.accentColor};"><span>Grand Total</span><span>${formatMoney(totals.grandTotal, state.currency)}</span></div>
      </div>`;

    const html = `
      <div style="width:210mm; min-height:297mm; padding:15mm; font-family:Plus Jakarta Sans,sans-serif; color:#0f172a; border-top:5px solid ${state.accentColor};">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:18px;">
          <div style="display:flex; gap:12px; align-items:flex-start;">
            ${state.logoDataUrl ? `<img src="${state.logoDataUrl}" style="height:16mm; width:auto; object-fit:contain;" />` : ''}
            <div>
              <div style="font-size:14pt; font-weight:700;">${esc(state.bizName)}</div>
              <div style="font-size:9.5pt; color:#475569; margin-top:4px;">${esc(state.bizDetails)}</div>
              ${state.bizTaxId ? `<div style="font-size:9pt; font-family:monospace; margin-top:3px;">${esc(state.bizTaxId)}</div>` : ''}
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:18pt; font-weight:700; color:${state.accentColor};">${esc(state.docTitle)}</div>
            <div style="font-size:9.5pt; font-family:monospace; margin-top:4px;">No: ${esc(state.docNumber)}</div>
            <div style="font-size:9.5pt; color:#475569;">Date: ${esc(state.docDate)}</div>
          </div>
        </div>
        <div style="background:#f8fafc; border:1px solid #e2e8f0; padding:10px 14px; margin-bottom:18px;">
          <div style="font-size:8.5pt; font-weight:700; color:${state.accentColor}; text-transform:uppercase;">${esc(state.clientLabel)}</div>
          <div style="font-size:11pt; font-weight:700; margin-top:2px;">${esc(state.clientName)}</div>
          <div style="font-size:9.5pt; color:#475569; margin-top:3px;">${esc(state.clientDetails)}</div>
          ${state.clientTaxId ? `<div style="font-size:9pt; font-family:monospace; margin-top:3px;">${esc(state.clientTaxId)}</div>` : ''}
        </div>
        ${body}
        ${state.notes ? `<div style="margin-top:24px; font-size:9.5pt; color:#475569; border-top:1px solid #e2e8f0; padding-top:10px;"><strong>Notes:</strong> ${esc(state.notes)}</div>` : ''}
      </div>`;
    printHtmlDocument(state.docNumber || slug, html, '210mm 297mm');
    void recordToolUsage(slug, 'Printed Business Document');
  };

  const handleSaveLocal = async () => {
    await saveLocalDraft({
      toolSlug: slug,
      title: draftName.trim() || `${state.docNumber} · ${state.clientName}`,
      data: state as unknown as Record<string, unknown>,
    });
    setStatusMsg('Saved draft locally.');
    await loadDrafts();
  };

  const handleSaveCloud = async () => {
    if (!user) return;
    try {
      await apiFetch('/api/user/drafts', {
        method: 'POST',
        body: JSON.stringify({
          toolSlug: slug,
          title: draftName.trim() || `${state.docNumber} · ${state.clientName}`,
          data: state,
        }),
      });
      setStatusMsg('Saved draft to your account.');
      await loadDrafts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-6 space-y-4">
        {/* Header & Branding */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder="Document Header"
              value={state.docTitle}
              onChange={(e) => setState((p) => ({ ...p, docTitle: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold sm:col-span-2"
            />
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Accent color"
                value={state.accentColor}
                onChange={(e) => setState((p) => ({ ...p, accentColor: e.target.value }))}
                className="w-8 h-8 rounded cursor-pointer border-0"
              />
              <select
                aria-label="Currency"
                value={state.currency}
                onChange={(e) => setState((p) => ({ ...p, currency: e.target.value }))}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
              >
                <option value="$">$ USD</option>
                <option value="৳">৳ BDT</option>
                <option value="₹">₹ INR</option>
                <option value="€">€ EUR</option>
                <option value="£">£ GBP</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>Business / Employer Info</span>
                <label className="text-blue-600 cursor-pointer">
                  <span>{state.logoDataUrl ? 'Change Logo' : 'Add Logo'}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="sr-only" />
                </label>
              </div>
              <input
                type="text"
                placeholder="Business Name"
                value={state.bizName}
                onChange={(e) => setState((p) => ({ ...p, bizName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Address & Contact"
                value={state.bizDetails}
                onChange={(e) => setState((p) => ({ ...p, bizDetails: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Tax / GSTIN ID (optional)"
                value={state.bizTaxId}
                onChange={(e) => setState((p) => ({ ...p, bizTaxId: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium">{state.clientLabel}</div>
              <input
                type="text"
                placeholder="Name"
                value={state.clientName}
                onChange={(e) => setState((p) => ({ ...p, clientName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Details / Address"
                value={state.clientDetails}
                onChange={(e) => setState((p) => ({ ...p, clientDetails: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Client Tax ID (optional)"
                value={state.clientTaxId}
                onChange={(e) => setState((p) => ({ ...p, clientTaxId: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Document #</label>
              <input
                type="text"
                value={state.docNumber}
                onChange={(e) => setState((p) => ({ ...p, docNumber: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">Date</label>
              <input
                type="date"
                value={state.docDate}
                onChange={(e) => setState((p) => ({ ...p, docDate: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
            </div>
            {isReceipt ? (
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Payment Method</label>
                <input
                  type="text"
                  value={state.paymentMethod}
                  onChange={(e) => setState((p) => ({ ...p, paymentMethod: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">
                  {slug === 'quotation-maker' ? 'Valid Until' : 'Due Date'}
                </label>
                <input
                  type="date"
                  value={state.dueDate}
                  onChange={(e) => setState((p) => ({ ...p, dueDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Line Items OR Salary Slip Rows */}
        {isSalary ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Earnings</span>
                <button
                  type="button"
                  onClick={() => setState((p) => ({ ...p, earnings: [...p.earnings, { label: 'Bonus', amount: 0 }] }))}
                  className="inline-flex items-center gap-1 text-blue-600"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {state.earnings.map((row, idx) => (
                <div key={idx} className="flex gap-1.5 items-center">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        earnings: p.earnings.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)),
                      }))
                    }
                    className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.amount}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        earnings: p.earnings.map((r, i) =>
                          i === idx ? { ...r, amount: Math.max(0, Number(e.target.value) || 0) } : r,
                        ),
                      }))
                    }
                    className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums text-right"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({ ...p, earnings: p.earnings.filter((_, i) => i !== idx) }))
                    }
                    className="text-red-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Deductions</span>
                <button
                  type="button"
                  onClick={() => setState((p) => ({ ...p, deductions: [...p.deductions, { label: 'Other Deduction', amount: 0 }] }))}
                  className="inline-flex items-center gap-1 text-blue-600"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {state.deductions.map((row, idx) => (
                <div key={idx} className="flex gap-1.5 items-center">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        deductions: p.deductions.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)),
                      }))
                    }
                    className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.amount}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        deductions: p.deductions.map((r, i) =>
                          i === idx ? { ...r, amount: Math.max(0, Number(e.target.value) || 0) } : r,
                        ),
                      }))
                    }
                    className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums text-right"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({ ...p, deductions: p.deductions.filter((_, i) => i !== idx) }))
                    }
                    className="text-red-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Line Items</span>
              <button
                type="button"
                onClick={() =>
                  setState((p) => ({
                    ...p,
                    items: [...p.items, { description: 'New Item', hsnOrCategory: 'General', qty: 1, unitPrice: 100 }],
                  }))
                }
                className="inline-flex items-center gap-1 text-blue-600"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>
            <div className="space-y-2">
              {state.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        items: p.items.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)),
                      }))
                    }
                    className={`${isGst || isExpense ? 'col-span-5' : 'col-span-6'} rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs`}
                  />
                  {(isGst || isExpense) && (
                    <input
                      type="text"
                      placeholder={isGst ? 'HSN' : 'Category'}
                      value={item.hsnOrCategory}
                      onChange={(e) =>
                        setState((p) => ({
                          ...p,
                          items: p.items.map((it, i) => (i === idx ? { ...it, hsnOrCategory: e.target.value } : it)),
                        }))
                      }
                      className="col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                    />
                  )}
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.qty}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        items: p.items.map((it, i) =>
                          i === idx ? { ...it, qty: Math.max(0, Number(e.target.value) || 0) } : it,
                        ),
                      }))
                    }
                    className="col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums text-right"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) =>
                      setState((p) => ({
                        ...p,
                        items: p.items.map((it, i) =>
                          i === idx ? { ...it, unitPrice: Math.max(0, Number(e.target.value) || 0) } : it,
                        ),
                      }))
                    }
                    className={`${isGst || isExpense ? 'col-span-2' : 'col-span-3'} rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums text-right`}
                  />
                  <button
                    type="button"
                    aria-label="Remove item"
                    onClick={() => setState((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))}
                    className="col-span-1 text-red-500 p-1 flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Discount Type</label>
                <select
                  value={state.discountType}
                  onChange={(e) => setState((p) => ({ ...p, discountType: e.target.value as 'percent' | 'flat' }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                >
                  <option value="percent">% Percent</option>
                  <option value="flat">Flat ({state.currency})</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Discount Value</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={state.discountValue}
                  onChange={(e) => setState((p) => ({ ...p, discountValue: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Tax %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={state.taxPct}
                  onChange={(e) =>
                    setState((p) => ({ ...p, taxPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))
                  }
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums"
                />
              </div>
              {isGst && (
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">GST Split</label>
                  <select
                    value={state.gstMode}
                    onChange={(e) => setState((p) => ({ ...p, gstMode: e.target.value as 'cgst_sgst' | 'igst' }))}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  >
                    <option value="cgst_sgst">CGST + SGST</option>
                    <option value="igst">IGST</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        <textarea
          rows={2}
          placeholder="Notes / Payment Instructions"
          value={state.notes}
          onChange={(e) => setState((p) => ({ ...p, notes: e.target.value }))}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download A4 PDF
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

        {/* Drafts */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Draft label..."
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
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {drafts.map((d) => (
              <div key={d.id} className="flex items-center justify-between text-xs border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, ...(d.data as Partial<BusinessDocState>) }))}
                  className="flex items-center gap-1.5 truncate hover:text-blue-600"
                >
                  <FolderOpen className="w-3 h-3 shrink-0" />
                  <span className="truncate">{d.title}</span>
                </button>
                <button
                  type="button"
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
                  onClick={() => setState((prev) => ({ ...prev, ...(d.data as Partial<BusinessDocState>) }))}
                  className="flex items-center gap-1.5 truncate hover:text-blue-600"
                >
                  <FolderOpen className="w-3 h-3 shrink-0 text-blue-600" />
                  <span className="truncate">{d.title} · Account</span>
                </button>
                <button
                  type="button"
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
      <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-4 sm:p-6 overflow-auto">
        <div className="mx-auto bg-white text-slate-900 shadow-md border border-slate-300 p-6 text-xs space-y-5" style={{ maxWidth: '580px', borderTop: `5px solid ${state.accentColor}` }}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {state.logoDataUrl && (
                <img src={state.logoDataUrl} alt="Logo" referrerPolicy="no-referrer" className="h-12 w-auto object-contain shrink-0" />
              )}
              <div>
                <div className="text-base font-bold">{state.bizName}</div>
                <div className="text-[11px] text-slate-500 whitespace-pre-wrap">{state.bizDetails}</div>
                {state.bizTaxId && <div className="font-mono text-[10px] mt-0.5">{state.bizTaxId}</div>}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-base font-bold" style={{ color: state.accentColor }}>
                {state.docTitle}
              </div>
              <div className="font-mono text-[11px]">#{state.docNumber}</div>
              <div className="text-slate-500 text-[11px]">{state.docDate}</div>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div className="text-[10px] font-bold uppercase" style={{ color: state.accentColor }}>
              {state.clientLabel}
            </div>
            <div className="font-semibold text-sm mt-0.5">{state.clientName}</div>
            <div className="text-[11px] text-slate-600 whitespace-pre-wrap">{state.clientDetails}</div>
            {state.clientTaxId && <div className="font-mono text-[10px] mt-0.5">{state.clientTaxId}</div>}
          </div>

          {isSalary ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <table className="w-full border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: state.accentColor }} className="text-white">
                      <th className="p-2 text-left">Earnings</th>
                      <th className="p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.earnings.map((r, i) => (
                      <tr key={i} className="border-b border-slate-200">
                        <td className="p-2">{r.label}</td>
                        <td className="p-2 text-right font-mono tabular-nums">{formatMoney(r.amount, state.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-slate-700 text-white">
                      <th className="p-2 text-left">Deductions</th>
                      <th className="p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.deductions.map((r, i) => (
                      <tr key={i} className="border-b border-slate-200">
                        <td className="p-2">{r.label}</td>
                        <td className="p-2 text-right font-mono tabular-nums">{formatMoney(r.amount, state.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-[11px] text-slate-600">
                  Gross: <strong className="font-mono tabular-nums">{formatMoney(grossEarnings, state.currency)}</strong> · Deductions:{' '}
                  <strong className="font-mono tabular-nums">{formatMoney(totalDeductions, state.currency)}</strong>
                </div>
                <div className="text-sm font-bold font-mono tabular-nums" style={{ color: state.accentColor }}>
                  Net Pay: {formatMoney(netPay, state.currency)}
                </div>
              </div>
            </div>
          ) : (
            <>
              <table className="w-full border-collapse">
                <thead>
                  <tr style={{ backgroundColor: state.accentColor }} className="text-white">
                    <th className="p-2 text-left">Description</th>
                    {(isGst || isExpense) && <th className="p-2 text-left">{isGst ? 'HSN' : 'Cat'}</th>}
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Rate</th>
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((it, i) => (
                    <tr key={i} className="border-b border-slate-200">
                      <td className="p-2">{it.description}</td>
                      {(isGst || isExpense) && <td className="p-2 text-slate-500">{it.hsnOrCategory}</td>}
                      <td className="p-2 text-right font-mono tabular-nums">{it.qty}</td>
                      <td className="p-2 text-right font-mono tabular-nums">{formatMoney(it.unitPrice, state.currency)}</td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {formatMoney(roundMoney(it.qty * it.unitPrice), state.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="max-w-xs ml-auto space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-mono tabular-nums">{formatMoney(totals.subtotal, state.currency)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Discount</span>
                    <span className="font-mono tabular-nums">-{formatMoney(totals.discountAmount, state.currency)}</span>
                  </div>
                )}
                {isGst ? (
                  state.gstMode === 'cgst_sgst' ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500">CGST ({(state.taxPct / 2).toFixed(1)}%)</span>
                        <span className="font-mono tabular-nums">{formatMoney(totals.cgst, state.currency)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">SGST ({(state.taxPct / 2).toFixed(1)}%)</span>
                        <span className="font-mono tabular-nums">{formatMoney(totals.sgst, state.currency)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-slate-500">IGST ({state.taxPct}%)</span>
                      <span className="font-mono tabular-nums">{formatMoney(totals.igst, state.currency)}</span>
                    </div>
                  )
                ) : (
                  state.taxPct > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Tax ({state.taxPct}%)</span>
                      <span className="font-mono tabular-nums">{formatMoney(totals.taxAmount, state.currency)}</span>
                    </div>
                  )
                )}
                <div className="flex justify-between border-t border-slate-300 pt-1.5 font-bold text-sm" style={{ color: state.accentColor }}>
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatMoney(totals.grandTotal, state.currency)}</span>
                </div>
              </div>
            </>
          )}

          {state.notes && (
            <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-600">{state.notes}</div>
          )}
        </div>
      </div>
    </div>
  );
};
