import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileText,
  Utensils,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  generateBrandedQrPdf,
  getLayoutSlotCount,
  type QrPdfLayout,
  type QrPdfPaperSize,
  type QrPdfTheme,
} from '../../lib/qrPdfGenerator';
import { buildTableQrUrl, resolvePublicQrOrigin } from '../../lib/qrUrl';
import type { DiningTable, Restaurant } from '../../types/models';

interface QrPdfSheetModuleProps {
  restaurant: Restaurant | null;
  tables: DiningTable[];
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onAddTablesClick: () => void;
}

const LAYOUT_OPTIONS: { id: QrPdfLayout; label: string; detail: string }[] = [
  { id: 'grid-6', label: '6 / page', detail: '2 × 3 Cut-out cards' },
  { id: 'tent-4', label: '4 / page', detail: '2 × 2 Table tents' },
  { id: 'poster-1', label: '1 / page', detail: 'Full-page poster' },
];

const THEME_OPTIONS: { id: QrPdfTheme; label: string; detail: string }[] = [
  { id: 'heritage-cream', label: 'Heritage Cream', detail: 'Cream paper & Forest ink' },
  { id: 'forest-signature', label: 'Forest Signature', detail: 'Forest header & Sunshine tag' },
  { id: 'clean-print', label: 'Clean Print', detail: 'White ink-saver layout' },
];

export const QrPdfSheetModule: React.FC<QrPdfSheetModuleProps> = ({
  restaurant,
  tables,
  onSuccess,
  onError,
  onAddTablesClick,
}) => {
  const [paperSize, setPaperSize] = useState<QrPdfPaperSize>('a4');
  const [layout, setLayout] = useState<QrPdfLayout>('grid-6');
  const [theme, setTheme] = useState<QrPdfTheme>('heritage-cream');
  const [headline, setHeadline] = useState('Scan to View Menu & Order');
  const [subtitle, setSubtitle] = useState('Point your phone camera at the code — no app required.');
  const [footerNote, setFooterNote] = useState('');
  const [showSeats, setShowSeats] = useState(true);
  const [showScanUrl, setShowScanUrl] = useState(false);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewPage, setPreviewPage] = useState(0);
  const [generating, setGenerating] = useState(false);

  // Sync default footer note from restaurant details once loaded
  useEffect(() => {
    if (!restaurant) return;
    setFooterNote((prev) => {
      if (prev.trim()) return prev;
      return restaurant.phone ? `${restaurant.city} · ${restaurant.phone}` : restaurant.city;
    });
  }, [restaurant]);

  // Keep selected table IDs synchronized as tables load or change
  useEffect(() => {
    const validSet = new Set(tables.map((t) => t.id));
    setSelectedIds((prev) => {
      if (prev.length === 0) return tables.map((t) => t.id);
      const filtered = prev.filter((id) => validSet.has(id));
      return filtered.length > 0 ? filtered : tables.map((t) => t.id);
    });
  }, [tables]);

  const selectedTables = useMemo(
    () => tables.filter((t) => selectedIds.includes(t.id)),
    [tables, selectedIds]
  );

  const perPage = getLayoutSlotCount(layout);
  const pageCount = Math.max(1, Math.ceil(selectedTables.length / perPage));

  useEffect(() => {
    if (previewPage >= pageCount) {
      setPreviewPage(Math.max(0, pageCount - 1));
    }
  }, [previewPage, pageCount]);

  const pageTables = useMemo(
    () => selectedTables.slice(previewPage * perPage, (previewPage + 1) * perPage),
    [selectedTables, previewPage, perPage]
  );

  const originUrl = resolvePublicQrOrigin();

  const hasNonLatinText = /[^\x20-\x7E\xA0-\xFF]/.test(
    `${headline}${subtitle}${footerNote}${restaurant?.name || ''}`
  );

  const toggleTable = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDownloadPdf = async () => {
    if (!restaurant) {
      onError('Restaurant profile is still loading.');
      return;
    }
    if (selectedTables.length === 0) {
      onError('Select at least one table to include in the PDF sheet.');
      return;
    }

    setGenerating(true);
    try {
      const res = await generateBrandedQrPdf({
        restaurant,
        tables: selectedTables,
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
      });
      onSuccess(
        `Downloaded ${res.filename} (${res.tableCount} ${
          res.tableCount === 1 ? 'table' : 'tables'
        }, ${res.pageCount} ${res.pageCount === 1 ? 'page' : 'pages'}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate PDF QR sheet.');
    } finally {
      setGenerating(false);
    }
  };

  if (tables.length === 0) {
    return (
      <section className="bg-card border border-hairline rounded-[6px] p-8 text-center space-y-3">
        <FileText className="w-6 h-6 mx-auto text-muted" />
        <h2 className="font-display text-lg font-semibold text-ink">
          No tables configured yet
        </h2>
        <p className="text-xs text-muted max-w-md mx-auto">
          Add dining tables first to generate branded printable PDF QR sheets for your floor.
        </p>
        <button type="button" onClick={onAddTablesClick} className="btn-primary text-xs">
          Go to Table Roster
        </button>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Sheet Configuration */}
      <section className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-6">
        <div className="border-b border-dashed border-hairline pb-3">
          <h2 className="font-display text-lg font-semibold text-ink">
            Branded PDF QR Sheet Studio
          </h2>
          <p className="text-xs text-muted mt-1">
            Configure print layout, restaurant branding, and tables to download a print-ready PDF.
          </p>
        </div>

        {/* Layout Preset */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-ink">Sheet layout</label>
          <div className="grid grid-cols-3 gap-2">
            {LAYOUT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayout(opt.id)}
                className={`min-h-[52px] p-2.5 text-left border rounded-[6px] transition-colors ${
                  layout === opt.id
                    ? 'border-forest bg-forest text-white'
                    : 'border-hairline bg-cream text-ink hover:border-forest'
                }`}
              >
                <div className="text-xs font-semibold whitespace-nowrap">{opt.label}</div>
                <div
                  className={`text-xs mt-0.5 leading-tight ${
                    layout === opt.id ? 'text-white/85' : 'text-muted'
                  }`}
                >
                  {opt.detail}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Paper Size & Brand Theme */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="pdf-paper-size" className="block text-xs font-semibold text-ink">
              Paper size
            </label>
            <select
              id="pdf-paper-size"
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as QrPdfPaperSize)}
              className="w-full min-h-[44px] px-3 bg-cream border border-hairline rounded-[6px] text-base sm:text-xs text-ink"
            >
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">US Letter (8.5 × 11 in)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pdf-brand-theme" className="block text-xs font-semibold text-ink">
              Brand theme
            </label>
            <select
              id="pdf-brand-theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value as QrPdfTheme)}
              className="w-full min-h-[44px] px-3 bg-cream border border-hairline rounded-[6px] text-base sm:text-xs text-ink"
            >
              {THEME_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Card Copy */}
        <div className="space-y-3 pt-1 border-t border-dashed border-hairline">
          <div className="space-y-1">
            <label htmlFor="pdf-headline" className="block text-xs font-semibold text-ink">
              Call-to-action headline
            </label>
            <input
              id="pdf-headline"
              type="text"
              maxLength={60}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Scan to View Menu & Order"
              className="w-full min-h-[44px] px-3 bg-cream border border-hairline rounded-[6px] text-base sm:text-xs text-ink"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="pdf-subtitle" className="block text-xs font-semibold text-ink">
              Guest instruction line
            </label>
            <input
              id="pdf-subtitle"
              type="text"
              maxLength={90}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Point your phone camera at the code"
              className="w-full min-h-[44px] px-3 bg-cream border border-hairline rounded-[6px] text-base sm:text-xs text-ink"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="pdf-footer" className="block text-xs font-semibold text-ink">
              Branch or Wi-Fi footer note
            </label>
            <input
              id="pdf-footer"
              type="text"
              maxLength={70}
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              placeholder="e.g. Gulberg III · Free Wi-Fi: GuestMenu"
              className="w-full min-h-[44px] px-3 bg-cream border border-hairline rounded-[6px] text-base sm:text-xs text-ink"
            />
          </div>

          {hasNonLatinText && (
            <p className="text-xs text-carrot">
              Standard PDF fonts render Latin/English characters only; non-Latin characters are omitted in the downloaded file.
            </p>
          )}
        </div>

        {/* Print Options */}
        <div className="space-y-2 pt-1 border-t border-dashed border-hairline text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showSeats}
              onChange={(e) => setShowSeats(e.target.checked)}
            />
            <span>Include seat capacity on cards</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showScanUrl}
              onChange={(e) => setShowScanUrl(e.target.checked)}
            />
            <span>Print direct menu URL below QR</span>
          </label>
          {layout !== 'poster-1' && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => setShowCutGuides(e.target.checked)}
              />
              <span>Show dashed cut guides around cards</span>
            </label>
          )}
        </div>

        {/* Table Picker */}
        <div className="space-y-2 pt-1 border-t border-dashed border-hairline">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink tabular-nums">
              Tables included ({selectedTables.length} / {tables.length})
            </span>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setSelectedIds(tables.map((t) => t.id))}
                className="text-forest dark:text-kiwi hover:underline underline-offset-4"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-muted hover:text-ink hover:underline underline-offset-4"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
            {tables.map((t) => {
              const checked = selectedIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTable(t.id)}
                  className={`min-h-[44px] px-2.5 py-1.5 border rounded-[6px] text-xs font-medium tabular-nums text-left flex items-center justify-between gap-1 ${
                    checked
                      ? 'border-forest bg-forest/10 text-ink'
                      : 'border-hairline bg-cream text-muted hover:border-forest'
                  }`}
                >
                  <span className="truncate">{t.label}</span>
                  <span className="text-xs opacity-75">{t.seats}s</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Download CTA */}
        <button
          type="button"
          disabled={generating || selectedTables.length === 0 || !restaurant}
          onClick={() => void handleDownloadPdf()}
          className="btn-primary w-full"
        >
          <FileDown className="w-4 h-4 shrink-0" />
          <span>
            {generating
              ? 'Generating PDF...'
              : `Download PDF (${selectedTables.length} ${
                  selectedTables.length === 1 ? 'table' : 'tables'
                })`}
          </span>
        </button>
      </section>

      {/* Right Column: Live Sheet Preview */}
      <section className="lg:col-span-7 bg-card border border-hairline rounded-[6px] p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-ink">
              Print Sheet Preview
            </h3>
            <p className="text-xs text-muted tabular-nums">
              {paperSize.toUpperCase()} · {LAYOUT_OPTIONS.find((l) => l.id === layout)?.detail} ·{' '}
              {pageCount} {pageCount === 1 ? 'page' : 'pages'}
            </p>
          </div>

          {selectedTables.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={previewPage === 0}
                onClick={() => setPreviewPage((p) => Math.max(0, p - 1))}
                aria-label="Previous preview page"
                className="btn-secondary min-w-[44px] px-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-ink font-medium tabular-nums px-1">
                Page {previewPage + 1} / {pageCount}
              </span>
              <button
                type="button"
                disabled={previewPage >= pageCount - 1}
                onClick={() => setPreviewPage((p) => Math.min(pageCount - 1, p + 1))}
                aria-label="Next preview page"
                className="btn-secondary min-w-[44px] px-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {selectedTables.length === 0 ? (
          <div className="border border-dashed border-hairline rounded-[6px] p-10 text-center text-xs text-muted">
            Select at least one table on the left to preview the branded QR sheet.
          </div>
        ) : (
          <div
            className={`mx-auto w-full max-w-[560px] border border-hairline rounded-[4px] p-4 sm:p-5 flex flex-col justify-between transition-colors ${
              paperSize === 'a4' ? 'aspect-[210/297]' : 'aspect-[8.5/11]'
            } ${
              theme === 'heritage-cream'
                ? 'bg-[#F3E8CC] text-[#10281A]'
                : 'bg-white text-[#10281A]'
            }`}
          >
            <div
              className={`grid flex-1 gap-3 ${
                layout === 'poster-1'
                  ? 'grid-cols-1 grid-rows-1'
                  : layout === 'tent-4'
                  ? 'grid-cols-2 grid-rows-2'
                  : 'grid-cols-2 grid-rows-3'
              }`}
            >
              {pageTables.map((table) => {
                const menuUrl = buildTableQrUrl(
                  restaurant?.slug || 'demo',
                  table.label,
                  originUrl
                );
                const isPoster = layout === 'poster-1';
                const isTent = layout === 'tent-4';

                return (
                  <div
                    key={table.id}
                    className={`rounded-[4px] flex flex-col justify-between overflow-hidden ${
                      theme === 'heritage-cream'
                        ? 'bg-[#FAF4E2] border border-[#D6C9A8]'
                        : theme === 'forest-signature'
                        ? 'bg-white border border-[#19532B]'
                        : 'bg-white border border-[#D6C9A8]'
                    } ${
                      !isPoster && showCutGuides
                        ? 'outline-1 outline-dashed outline-[#405E4A]/50 outline-offset-2'
                        : ''
                    }`}
                  >
                    {/* Card Header */}
                    <div
                      className={`flex items-center gap-2 ${
                        isPoster ? 'px-5 py-3.5' : isTent ? 'px-3 py-2' : 'px-2.5 py-1.5'
                      } ${
                        theme === 'forest-signature'
                          ? 'bg-[#19532B] text-white'
                          : 'border-b border-[#D6C9A8]'
                      }`}
                    >
                      {restaurant?.logoUrl ? (
                        <img
                          src={restaurant.logoUrl}
                          alt={restaurant.name}
                          referrerPolicy="no-referrer"
                          className={`rounded-full object-cover shrink-0 border border-[#D6C9A8] ${
                            isPoster ? 'w-9 h-9' : isTent ? 'w-6 h-6' : 'w-5 h-5'
                          }`}
                        />
                      ) : (
                        <div
                          className={`rounded-full bg-[#19532B] text-white flex items-center justify-center shrink-0 border border-white/25 ${
                            isPoster ? 'w-9 h-9' : isTent ? 'w-6 h-6' : 'w-5 h-5'
                          }`}
                        >
                          <Utensils
                            className={isPoster ? 'w-4 h-4' : isTent ? 'w-3 h-3' : 'w-2.5 h-2.5'}
                          />
                        </div>
                      )}
                      <div className="min-w-0 leading-tight">
                        <div
                          className={`font-display font-semibold truncate ${
                            isPoster ? 'text-lg' : isTent ? 'text-xs' : 'text-[11px]'
                          }`}
                        >
                          {restaurant?.name || 'Restaurant'}
                        </div>
                        {restaurant?.city && (
                          <div
                            className={`truncate ${
                              theme === 'forest-signature' ? 'text-[#F3E8CC]' : 'text-[#405E4A]'
                            } ${isPoster ? 'text-xs' : 'text-[9px]'}`}
                          >
                            {restaurant.city}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Body */}
                    <div
                      className={`flex-1 flex flex-col items-center justify-center text-center ${
                        isPoster ? 'p-6 gap-4' : isTent ? 'p-3 gap-2' : 'p-2 gap-1.5'
                      }`}
                    >
                      <div
                        className={`font-semibold tracking-wide rounded-[3px] tabular-nums ${
                          theme === 'heritage-cream'
                            ? 'bg-[#19532B] text-white'
                            : theme === 'forest-signature'
                            ? 'bg-[#FFCA26] text-[#19532B]'
                            : 'text-[#19532B]'
                        } ${
                          isPoster
                            ? 'px-5 py-1.5 text-base'
                            : isTent
                            ? 'px-3 py-0.5 text-[11px]'
                            : 'px-2.5 py-0.5 text-[10px]'
                        }`}
                      >
                        TABLE {table.label.toUpperCase()}
                      </div>

                      <div className="bg-white p-1.5 border border-[#D6C9A8] rounded-[4px]">
                        <QRCodeSVG
                          value={menuUrl}
                          size={isPoster ? 196 : isTent ? 104 : 74}
                          marginSize={2}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor={theme === 'clean-print' ? '#10281A' : '#19532B'}
                        />
                      </div>

                      <div className="space-y-0.5 max-w-full px-1">
                        <div
                          className={`font-display font-semibold leading-snug truncate ${
                            isPoster ? 'text-lg' : isTent ? 'text-xs' : 'text-[10px]'
                          }`}
                        >
                          {headline || 'Scan to View Menu & Order'}
                        </div>
                        <div
                          className={`text-[#405E4A] leading-tight line-clamp-2 ${
                            isPoster ? 'text-xs' : isTent ? 'text-[10px]' : 'text-[8px]'
                          }`}
                        >
                          {subtitle}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer */}
                    {(showSeats || footerNote || showScanUrl) && (
                      <div
                        className={`text-center text-[#405E4A] border-t border-dashed border-[#D6C9A8]/70 px-2 py-1 space-y-0.5 ${
                          isPoster ? 'text-[11px] py-2' : 'text-[8px]'
                        }`}
                      >
                        {(showSeats || footerNote) && (
                          <div className="truncate">
                            {[showSeats ? `${table.seats} seats` : '', footerNote]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {showScanUrl && (
                          <div className="truncate opacity-80">{menuUrl}</div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-2 text-center text-[10px] text-[#405E4A] tabular-nums">
              Powered by OrderWala · {restaurant?.name || ''} · Page {previewPage + 1} of{' '}
              {pageCount}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
