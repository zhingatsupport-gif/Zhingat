import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { compressImageFile } from '../lib/media';
import {
  buildSampleMenuCsv,
  createDraftId,
  extractTextLinesFromPdf,
  parseAddonsText,
  parseCsvMenuText,
  parseMenuLines,
  type ParsedMenuDraft,
} from '../lib/pdfMenuParser';
import { IMAGES } from '../lib/seed';
import { useZhingat } from '../lib/store';
import type { Restaurant } from '../types/zhingat';
import { VegMark } from './VegMark';

interface BulkMenuImportModalProps {
  open: boolean;
  onClose: () => void;
  restaurants: Restaurant[];
  defaultRestaurantId?: string;
}

export function BulkMenuImportModal({
  open,
  onClose,
  restaurants,
  defaultRestaurantId,
}: BulkMenuImportModalProps) {
  const { bulkAddMenuItems } = useZhingat();

  const [targetRestId, setTargetRestId] = useState<string>(
    defaultRestaurantId || restaurants[0]?.id || ''
  );
  const [defaultCategory, setDefaultCategory] = useState('Main Course');
  const [defaultImage, setDefaultImage] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [drafts, setDrafts] = useState<ParsedMenuDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const nextId =
      defaultRestaurantId && restaurants.some((r) => r.id === defaultRestaurantId)
        ? defaultRestaurantId
        : restaurants[0]?.id || '';
    setTargetRestId(nextId);
    const chosen = restaurants.find((r) => r.id === nextId);
    setDefaultCategory(chosen?.menuCategories?.[0] || 'Main Course');
    setErrorMsg('');
    setStatusMsg('');
  }, [open, defaultRestaurantId, restaurants]);

  if (!open) return null;

  const targetRestaurant = restaurants.find((r) => r.id === targetRestId);

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLoading(true);
    setErrorMsg('');
    setStatusMsg(`Reading "${file.name}"...`);
    try {
      const { lines, pageCount, isScannedLikely } = await extractTextLinesFromPdf(file);
      if (isScannedLikely) {
        setErrorMsg(
          'This PDF looks like a scanned photo (no selectable text). Use Quick Paste below or upload a CSV/text-based PDF.'
        );
        setStatusMsg('');
        return;
      }
      const parsed = parseMenuLines(lines, defaultCategory);
      if (parsed.length === 0) {
        setErrorMsg(
          `Found text across ${pageCount} page(s), but could not detect Dish + Price rows. Try Quick Paste (e.g. "Chicken Biryani - 240").`
        );
        setPasteText(lines.slice(0, 60).join('\n'));
        setStatusMsg('');
      } else {
        setDrafts((prev) => [...prev, ...parsed]);
        const uniqueCats = new Set(parsed.map((p) => p.category));
        setStatusMsg(
          `Extracted ${parsed.length} items across ${uniqueCats.size} ${uniqueCats.size === 1 ? 'category' : 'categories'} from ${pageCount} page(s). Review & click Import below!`
        );
      }
    } catch {
      setErrorMsg('Could not read this PDF file. Try uploading a CSV or pasting menu items below.');
      setStatusMsg('');
    } finally {
      setLoading(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    const text = await file.text();
    const parsed = parseCsvMenuText(text, defaultCategory);
    if (parsed.length === 0) {
      setErrorMsg('No valid Name + Price rows found in this CSV. Download the sample CSV format to match columns.');
      return;
    }
    setDrafts((prev) => [...prev, ...parsed]);
    setStatusMsg(`Loaded ${parsed.length} items from "${file.name}". Review & edit before importing.`);
  };

  const handleParsePaste = () => {
    setErrorMsg('');
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setErrorMsg('Paste menu lines first (one dish per line with price).');
      return;
    }
    const parsed = parseMenuLines(lines, defaultCategory);
    if (parsed.length === 0) {
      setErrorMsg(
        'Could not find items with prices. Example: "Chicken Biryani - 240" or "Paneer Tikka | 220 | Starters".'
      );
      return;
    }
    setDrafts((prev) => [...prev, ...parsed]);
    setStatusMsg(`Parsed ${parsed.length} items from text. Edit details & click Import below.`);
    setPasteText('');
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob(['\uFEFF' + buildSampleMenuCsv()], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zhingat-menu-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDefaultImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await compressImageFile(file, { maxWidth: 600, maxHeight: 600, targetMaxKb: 35 });
    setDefaultImage(res.dataUrl);
  };

  const handleDraftImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    draftId: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await compressImageFile(file, { maxWidth: 600, maxHeight: 600, targetMaxKb: 35 });
    setDrafts((prev) =>
      prev.map((d) => (d.id === draftId ? { ...d, imageUrl: res.dataUrl } : d))
    );
  };

  const updateDraft = (id: string, patch: Partial<ParsedMenuDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const addBlankRow = () => {
    setDrafts((prev) => [
      ...prev,
      {
        id: createDraftId(),
        name: '',
        category: defaultCategory || 'Main Course',
        price: 150,
        isVeg: true,
        description: '',
        imageUrl: '',
        addonsText: '',
        prepTimeMins: 20,
      },
    ]);
  };

  const handleCommitImport = () => {
    if (!targetRestaurant) {
      setErrorMsg('Select a target restaurant first.');
      return;
    }
    const valid = drafts.filter((d) => d.name.trim().length > 0 && Number(d.price) > 0);
    if (valid.length === 0) {
      setErrorMsg('Add at least one item with a valid name and price before importing.');
      return;
    }
    bulkAddMenuItems(
      targetRestaurant.id,
      valid.map((d) => ({
        name: d.name.trim(),
        category: d.category.trim() || defaultCategory || 'Main Course',
        price: Math.max(1, Math.round(Number(d.price))),
        isVeg: d.isVeg,
        description: d.description.trim() || `Freshly prepared ${d.name.trim()}.`,
        imageUrl:
          d.imageUrl.trim() || defaultImage || targetRestaurant.coverImage || IMAGES.biryani,
        isAvailable: true,
        isBestseller: false,
        prepTimeMins: Math.max(5, Number(d.prepTimeMins) || 20),
        includes: [],
        addons: parseAddonsText(d.addonsText).map((a) => ({ ...a, isVeg: d.isVeg })),
      }))
    );
    setDrafts([]);
    setPasteText('');
    setStatusMsg('');
    setErrorMsg('');
    onClose();
  };

  const validCount = drafts.filter((d) => d.name.trim() && Number(d.price) > 0).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E6E2DC] px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#141210]">
              <FileText className="h-5 w-5 text-[#D92B3A]" />
              <span>Admin Bulk Menu Importer (PDF / CSV / Text)</span>
            </h3>
            <p className="mt-0.5 text-xs text-[#6B655E]">
              Upload any restaurant&apos;s menu PDF or CSV on their behalf. Items auto-detect category, price &amp; veg/non-veg.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B655E] hover:bg-[#F4F1EC] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto space-y-4 p-5">
          {/* Restaurant + Default Category + Default Photo */}
          <div className="grid gap-3 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-4 sm:grid-cols-3">
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#141210]">Target Restaurant *</span>
              <select
                value={targetRestId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTargetRestId(id);
                  const found = restaurants.find((r) => r.id === id);
                  if (found?.menuCategories?.[0]) setDefaultCategory(found.menuCategories[0]);
                }}
                className="w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-semibold text-[#141210]"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.city})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-[#141210]">Default Category (fallback)</span>
              <input
                type="text"
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value)}
                placeholder="e.g. Main Course"
                className="w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs"
              />
            </label>
            <div className="space-y-1 text-xs">
              <span className="block font-bold text-[#141210]">Default Dish Image (optional)</span>
              <div className="flex items-center gap-2">
                {defaultImage && (
                  <img
                    src={defaultImage}
                    alt="Default dish"
                    className="h-8 w-8 rounded-md border border-[#E6E2DC] object-cover"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-[11px] font-semibold text-[#141210] hover:bg-[#EFECE5]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{defaultImage ? 'Change' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleDefaultImageUpload}
                    className="hidden"
                  />
                </label>
                {defaultImage && (
                  <button
                    type="button"
                    onClick={() => setDefaultImage('')}
                    className="text-[11px] font-semibold text-[#D92B3A] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Upload Buttons Row */}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#D92B3A]/35 bg-[#FEF2F2]/50 p-4 text-center transition hover:bg-[#FEF2F2]">
              {loading ? (
                <Loader2 className="h-6 w-6 animate-spin text-[#D92B3A]" />
              ) : (
                <Upload className="h-6 w-6 text-[#D92B3A]" />
              )}
              <span className="text-xs font-bold text-[#141210]">Upload Menu PDF</span>
              <span className="text-[11px] text-[#6B655E]">Auto-extracts categories &amp; prices</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={handlePdfUpload}
                className="hidden"
                disabled={loading}
              />
            </label>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#15803D]/35 bg-[#F0FDF4]/60 p-4 text-center transition hover:bg-[#F0FDF4]">
              <FileSpreadsheet className="h-6 w-6 text-[#15803D]" />
              <span className="text-xs font-bold text-[#141210]">Upload CSV File</span>
              <span className="text-[11px] text-[#6B655E]">Name, Category, Price, Veg, Add-ons</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
            </label>

            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E6E2DC] bg-[#FAF9F7] p-4 text-center">
              <Download className="h-5 w-5 text-[#141210]" />
              <span className="text-xs font-bold text-[#141210]">Need a Template?</span>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="rounded-lg bg-[#141210] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2A2622] cursor-pointer"
              >
                Download Sample CSV
              </button>
            </div>
          </div>

          {/* Quick Paste Text Box */}
          <div className="rounded-xl border border-[#E6E2DC] bg-white p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#141210]">
                Quick Paste Menu Text (if PDF is scanned or copied from WhatsApp)
              </p>
              <button
                type="button"
                onClick={handleParsePaste}
                className="rounded-lg bg-[#141210] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2A2622] cursor-pointer"
              >
                Extract Items
              </button>
            </div>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`STARTERS\nPaneer Tikka - 220\nChicken Tandoori - 340\n\nMAIN COURSE\nButter Chicken | 290 | Creamy tomato gravy`}
              className="w-full rounded-lg border border-[#E6E2DC] px-3 py-2 font-mono text-xs focus:border-[#D92B3A] focus:outline-none"
            />
          </div>

          {/* Status & Error Messages */}
          {statusMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Review Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B655E]">
                Preview &amp; Edit Items ({drafts.length})
              </h4>
              <div className="flex gap-2">
                {drafts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDrafts([])}
                    className="rounded-lg border border-[#E6E2DC] px-2.5 py-1 text-[11px] font-semibold text-[#D92B3A] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={addBlankRow}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141210] hover:bg-[#FAF9F7] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Add Row
                </button>
              </div>
            </div>

            {drafts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E6E2DC] bg-[#FAF9F7] p-8 text-center text-xs text-[#6B655E]">
                Upload a menu PDF, CSV file, or paste text above — all items will appear here for editing before saving.
              </div>
            ) : (
              <div className="space-y-2.5">
                {drafts.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-[#E6E2DC] bg-white p-3 space-y-2.5"
                  >
                    <div className="grid gap-2 sm:grid-cols-12 items-center">
                      <div className="sm:col-span-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateDraft(d.id, { isVeg: !d.isVeg })}
                          title="Toggle Veg / Non-Veg"
                          className="shrink-0 rounded border border-[#E6E2DC] p-1 hover:bg-[#FAF9F7] cursor-pointer"
                        >
                          <VegMark isVeg={d.isVeg} />
                        </button>
                        <input
                          type="text"
                          value={d.name}
                          onChange={(e) => updateDraft(d.id, { name: e.target.value })}
                          placeholder="Dish name *"
                          className="w-full rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs font-semibold"
                        />
                      </div>
                      <input
                        type="text"
                        value={d.category}
                        onChange={(e) => updateDraft(d.id, { category: e.target.value })}
                        placeholder="Category"
                        className="sm:col-span-3 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs"
                      />
                      <div className="sm:col-span-2 relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#847D73]">
                          ₹
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={d.price}
                          onChange={(e) =>
                            updateDraft(d.id, { price: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded-lg border border-[#E6E2DC] py-1.5 pl-6 pr-2 text-xs font-mono font-bold"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E6E2DC] bg-[#FAF9F7] px-2 py-1.5 text-[11px] font-semibold text-[#141210] hover:bg-[#EFECE5]">
                          {d.imageUrl ? (
                            <img
                              src={d.imageUrl}
                              alt=""
                              className="h-4 w-4 rounded object-cover"
                            />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5" />
                          )}
                          <span>{d.imageUrl ? 'Photo' : 'Img'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleDraftImageUpload(e, d.id)}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setDrafts((prev) => prev.filter((x) => x.id !== d.id))}
                          className="rounded-lg border border-[#D92B3A]/30 p-1.5 text-[#D92B3A] hover:bg-[#FEF2F2] cursor-pointer"
                          title="Remove row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={d.description}
                        onChange={(e) => updateDraft(d.id, { description: e.target.value })}
                        placeholder="Short description (optional)"
                        className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-[11px]"
                      />
                      <input
                        type="text"
                        value={d.addonsText}
                        onChange={(e) => updateDraft(d.id, { addonsText: e.target.value })}
                        placeholder="Add-ons (e.g. Extra Cheese:30, Mayo:20)"
                        className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E2DC] bg-[#FAF9F7] px-5 py-3.5">
          <p className="text-xs text-[#6B655E]">
            Importing into:{' '}
            <strong className="text-[#141210]">
              {targetRestaurant?.name || 'Select restaurant'}
            </strong>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E6E2DC] bg-white px-4 py-2 text-xs font-semibold text-[#141210] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCommitImport}
              disabled={validCount === 0 || !targetRestaurant}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D92B3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91E2C] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import {validCount} {validCount === 1 ? 'Item' : 'Items'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
