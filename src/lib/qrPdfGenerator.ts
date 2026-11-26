import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { buildTableQrUrl } from './qrUrl';
import type { DiningTable, Restaurant } from '../types/models';

export type QrPdfPaperSize = 'a4' | 'letter';
export type QrPdfLayout = 'grid-6' | 'tent-4' | 'poster-1';
export type QrPdfTheme = 'heritage-cream' | 'forest-signature' | 'clean-print';

export interface QrPdfOptions {
  restaurant: Restaurant;
  tables: DiningTable[];
  originUrl: string;
  paperSize: QrPdfPaperSize;
  layout: QrPdfLayout;
  theme: QrPdfTheme;
  headline: string;
  subtitle: string;
  footerNote: string;
  showSeats: boolean;
  showScanUrl: boolean;
  showCutGuides: boolean;
}

export interface QrPdfResult {
  filename: string;
  pageCount: number;
  tableCount: number;
}

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

const PALETTE: Record<string, RgbTuple> = {
  cream: { r: 243, g: 232, b: 204 },
  card: { r: 250, g: 244, b: 226 },
  forest: { r: 25, g: 83, b: 43 },
  sunshine: { r: 255, g: 202, b: 38 },
  carrot: { r: 248, g: 96, b: 21 },
  ink: { r: 16, g: 40, b: 26 },
  muted: { r: 64, g: 94, b: 74 },
  hairline: { r: 214, g: 201, b: 168 },
  white: { r: 255, g: 255, b: 255 },
};

function setFill(doc: jsPDF, color: RgbTuple): void {
  doc.setFillColor(color.r, color.g, color.b);
}

function setDraw(doc: jsPDF, color: RgbTuple): void {
  doc.setDrawColor(color.r, color.g, color.b);
}

function setText(doc: jsPDF, color: RgbTuple): void {
  doc.setTextColor(color.r, color.g, color.b);
}

function sanitizePdfText(value: string): string {
  // Built-in jsPDF standard fonts support Latin-1; strip unsupported glyphs gracefully
  return value.replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();
}

async function loadLogoDataUrl(logoUrl?: string): Promise<string | null> {
  if (!logoUrl || !logoUrl.trim()) return null;
  return new Promise((resolve) => {
    const img = new Image();
    if (!logoUrl.trim().startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 2500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = logoUrl;
  });
}

function drawVectorEmblem(doc: jsPDF, cx: number, cy: number, radius: number): void {
  setFill(doc, PALETTE.forest);
  doc.circle(cx, cy, radius, 'F');

  // Subtle inner ring + clean stylized cutlery lines
  setDraw(doc, PALETTE.white);
  doc.setLineWidth(Math.max(0.35, radius * 0.1));
  const h = radius * 0.95;
  const xFork = cx - radius * 0.24;
  const xKnife = cx + radius * 0.24;

  // Fork handle & tines
  doc.line(xFork, cy - h * 0.15, xFork, cy + h * 0.55);
  doc.line(xFork - radius * 0.14, cy - h * 0.52, xFork - radius * 0.14, cy - h * 0.15);
  doc.line(xFork, cy - h * 0.52, xFork, cy - h * 0.15);
  doc.line(xFork + radius * 0.14, cy - h * 0.52, xFork + radius * 0.14, cy - h * 0.15);
  doc.line(xFork - radius * 0.14, cy - h * 0.15, xFork + radius * 0.14, cy - h * 0.15);

  // Knife blade & handle
  doc.line(xKnife, cy - h * 0.52, xKnife, cy + h * 0.55);
  doc.line(xKnife, cy - h * 0.52, xKnife + radius * 0.13, cy - h * 0.05);
  doc.line(xKnife + radius * 0.13, cy - h * 0.05, xKnife, cy + h * 0.05);
}

function drawVectorQrCode(
  doc: jsPDF,
  url: string,
  x: number,
  y: number,
  size: number,
  moduleColor: RgbTuple
): void {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const quiet = size * 0.08;
  const innerSize = size - quiet * 2;
  const cell = innerSize / count;

  // Crisp white quiet-zone box with hairline border
  setFill(doc, PALETTE.white);
  setDraw(doc, PALETTE.hairline);
  doc.setLineWidth(0.28);
  doc.roundedRect(x, y, size, size, 1.5, 1.5, 'FD');

  setFill(doc, moduleColor);
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.modules.get(row, col)) {
        // Slight overlap prevents hairline gaps across PDF renderers
        doc.rect(
          x + quiet + col * cell,
          y + quiet + row * cell,
          cell + 0.04,
          cell + 0.04,
          'F'
        );
      }
    }
  }
}

export function getLayoutSlotCount(layout: QrPdfLayout): number {
  if (layout === 'poster-1') return 1;
  if (layout === 'tent-4') return 4;
  return 6;
}

export async function generateBrandedQrPdf(options: QrPdfOptions): Promise<QrPdfResult> {
  const {
    restaurant,
    tables,
    originUrl,
    paperSize,
    layout,
    theme,
    headline,
    subtitle,
    footerNote,
    showSeats,
    showScanUrl,
    showCutGuides,
  } = options;

  if (tables.length === 0) {
    throw new Error('Select at least one table before generating a PDF.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = layout === 'poster-1' ? 14 : 11;
  const bottomFooterReserve = 9;
  const usableW = pageWidth - margin * 2;
  const usableH = pageHeight - margin * 2 - bottomFooterReserve;

  const cols = layout === 'poster-1' ? 1 : 2;
  const rows = layout === 'poster-1' ? 1 : layout === 'tent-4' ? 2 : 3;
  const perPage = cols * rows;
  const gap = layout === 'poster-1' ? 0 : layout === 'tent-4' ? 7 : 5.5;

  const cardW = (usableW - gap * (cols - 1)) / cols;
  const cardH = (usableH - gap * (rows - 1)) / rows;

  const logoDataUrl = await loadLogoDataUrl(restaurant.logoUrl);

  const safeName = sanitizePdfText(restaurant.name) || 'Restaurant Menu';
  const safeCity = sanitizePdfText(restaurant.city);
  const safeHeadline = sanitizePdfText(headline) || 'Scan to View Menu & Order';
  const safeSubtitle =
    sanitizePdfText(subtitle) || 'Point your phone camera at the QR code to order.';
  const safeFooter = sanitizePdfText(footerNote);

  const pageCount = Math.ceil(tables.length / perPage);

  for (let p = 0; p < pageCount; p++) {
    if (p > 0) doc.addPage(paperSize, 'portrait');

    // Page canvas background
    if (theme === 'heritage-cream') {
      setFill(doc, PALETTE.cream);
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
    } else {
      setFill(doc, PALETTE.white);
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
    }

    const pageTables = tables.slice(p * perPage, (p + 1) * perPage);

    pageTables.forEach((table, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = margin + col * (cardW + gap);
      const y = margin + row * (cardH + gap);

      const isPoster = layout === 'poster-1';
      const isTent = layout === 'tent-4';

      // Card surface
      const cardBg =
        theme === 'heritage-cream'
          ? PALETTE.card
          : theme === 'forest-signature'
          ? PALETTE.white
          : PALETTE.white;

      setFill(doc, cardBg);
      setDraw(doc, theme === 'forest-signature' ? PALETTE.forest : PALETTE.hairline);
      doc.setLineWidth(isPoster ? 0.6 : 0.35);
      doc.roundedRect(x, y, cardW, cardH, 2.2, 2.2, 'FD');

      // Optional dashed crop marks for multi-card layouts
      if (!isPoster && showCutGuides) {
        setDraw(doc, PALETTE.muted);
        doc.setLineWidth(0.2);
        doc.setLineDashPattern([1.2, 1.2], 0);
        doc.rect(x - 1, y - 1, cardW + 2, cardH + 2);
        doc.setLineDashPattern([], 0);
      }

      // Header band
      const headerH = isPoster ? 34 : isTent ? 21 : 15;
      if (theme === 'forest-signature') {
        setFill(doc, PALETTE.forest);
        doc.roundedRect(x, y, cardW, headerH, 2.2, 2.2, 'F');
        // Square off bottom corners of header band
        doc.rect(x, y + headerH - 3, cardW, 3, 'F');
      } else {
        setDraw(doc, PALETTE.hairline);
        doc.setLineWidth(0.25);
        doc.line(x + 4, y + headerH, x + cardW - 4, y + headerH);
      }

      // Logo / Vector emblem
      const logoRadius = isPoster ? 7.5 : isTent ? 5 : 3.8;
      const logoCx = x + (isPoster ? 16 : 9);
      const logoCy = y + headerH / 2;
      if (logoDataUrl) {
        try {
          doc.addImage(
            logoDataUrl,
            'PNG',
            logoCx - logoRadius,
            logoCy - logoRadius,
            logoRadius * 2,
            logoRadius * 2
          );
        } catch {
          drawVectorEmblem(doc, logoCx, logoCy, logoRadius);
        }
      } else {
        drawVectorEmblem(doc, logoCx, logoCy, logoRadius);
      }

      // Restaurant name + city in header
      const titleX = logoCx + logoRadius + (isPoster ? 5 : 3);
      doc.setFont('times', 'bold');
      doc.setFontSize(isPoster ? 20 : isTent ? 12.5 : 10);
      setText(doc, theme === 'forest-signature' ? PALETTE.white : PALETTE.ink);
      doc.text(safeName, titleX, logoCy - (safeCity ? 0.6 : -1.2), {
        maxWidth: cardW - (titleX - x) - 5,
      });

      if (safeCity) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isPoster ? 10 : isTent ? 7.5 : 6.5);
        setText(
          doc,
          theme === 'forest-signature' ? PALETTE.cream : PALETTE.muted
        );
        doc.text(safeCity, titleX, logoCy + (isPoster ? 5.2 : 3.5), {
          maxWidth: cardW - (titleX - x) - 5,
        });
      }

      // Table identifier strip
      const tableBannerY = y + headerH + (isPoster ? 14 : isTent ? 6.5 : 4.2);
      const tableLabelText = `TABLE ${sanitizePdfText(table.label).toUpperCase()}`;

      if (theme === 'heritage-cream' || theme === 'forest-signature') {
        const badgeW = isPoster ? 70 : isTent ? 44 : 34;
        const badgeH = isPoster ? 12 : isTent ? 8.2 : 6.5;
        const badgeX = x + (cardW - badgeW) / 2;
        setFill(doc, theme === 'heritage-cream' ? PALETTE.forest : PALETTE.sunshine);
        doc.roundedRect(badgeX, tableBannerY, badgeW, badgeH, 1.5, 1.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isPoster ? 16 : isTent ? 11 : 8.5);
        setText(doc, theme === 'heritage-cream' ? PALETTE.white : PALETTE.forest);
        doc.text(tableLabelText, x + cardW / 2, tableBannerY + badgeH * 0.68, {
          align: 'center',
        });
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isPoster ? 18 : isTent ? 12 : 9.5);
        setText(doc, PALETTE.forest);
        doc.text(tableLabelText, x + cardW / 2, tableBannerY + (isPoster ? 8 : 5), {
          align: 'center',
        });
      }

      // Vector QR code centered
      const qrSize = isPoster ? 96 : isTent ? 50 : 34;
      const qrX = x + (cardW - qrSize) / 2;
      const qrY =
        tableBannerY + (isPoster ? 20 : isTent ? 12 : 9.5);
      const menuUrl = buildTableQrUrl(restaurant.slug || 'demo', table.label, originUrl);

      drawVectorQrCode(
        doc,
        menuUrl,
        qrX,
        qrY,
        qrSize,
        theme === 'clean-print' ? PALETTE.ink : PALETTE.forest
      );

      // Headline + subtitle below QR
      const copyY = qrY + qrSize + (isPoster ? 13 : isTent ? 7 : 5.5);
      doc.setFont('times', 'bold');
      doc.setFontSize(isPoster ? 17 : isTent ? 10.5 : 8.5);
      setText(doc, PALETTE.ink);
      doc.text(safeHeadline, x + cardW / 2, copyY, {
        align: 'center',
        maxWidth: cardW - 10,
      });

      const subY = copyY + (isPoster ? 7 : isTent ? 4.8 : 3.8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isPoster ? 10.5 : isTent ? 7.5 : 6.2);
      setText(doc, PALETTE.muted);
      doc.text(safeSubtitle, x + cardW / 2, subY, {
        align: 'center',
        maxWidth: cardW - 12,
      });

      // Meta details (seats, footer note, URL) at bottom of card
      let metaY = y + cardH - (isPoster ? 16 : isTent ? 7.5 : 5);
      if (showScanUrl) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isPoster ? 8.5 : 5.8);
        setText(doc, PALETTE.muted);
        doc.text(menuUrl, x + cardW / 2, metaY, {
          align: 'center',
          maxWidth: cardW - 10,
        });
        metaY -= isPoster ? 6 : 3.5;
      }

      if (showSeats || safeFooter) {
        const parts: string[] = [];
        if (showSeats) parts.push(`${table.seats} seats`);
        if (safeFooter) parts.push(safeFooter);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isPoster ? 9.5 : isTent ? 7 : 5.8);
        setText(doc, PALETTE.muted);
        doc.text(parts.join('  ·  '), x + cardW / 2, metaY, {
          align: 'center',
          maxWidth: cardW - 10,
        });
      }
    });

    // Clean single-line sheet footer
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    setText(doc, PALETTE.muted);
    doc.text(
      `Powered by OrderWala  ·  ${safeName}  ·  Page ${p + 1} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 5,
      { align: 'center' }
    );
  }

  const slug = (restaurant.slug || 'restaurant').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  const filename = `${slug}-table-qr-${layout}.pdf`;
  doc.save(filename);

  return {
    filename,
    pageCount,
    tableCount: tables.length,
  };
}
