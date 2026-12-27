import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedMenuDraft {
  id: string;
  name: string;
  category: string;
  price: number;
  isVeg: boolean;
  description: string;
  imageUrl: string;
  addonsText: string; // e.g. "Extra Cheese:30, Mayo:20"
  prepTimeMins: number;
}

const KNOWN_CATEGORY_PATTERNS = [
  'STARTER',
  'APPETIZER',
  'SNACK',
  'CHAAT',
  'SOUP',
  'SALAD',
  'TANDOOR',
  'TANDOORI',
  'KEBAB',
  'KABAB',
  'TIKKA',
  'BIRYANI',
  'PULAO',
  'RICE',
  'NOODLE',
  'CHINESE',
  'MOMOS',
  'ROLL',
  'WRAP',
  'SHAWARMA',
  'BURGER',
  'PIZZA',
  'PASTA',
  'SANDWICH',
  'CURRY',
  'GRAVY',
  'MAIN COURSE',
  'MAINS',
  'VEG MAIN',
  'NON-VEG MAIN',
  'NON VEG MAIN',
  'DAL',
  'PANEER',
  'CHICKEN',
  'MUTTON',
  'SEAFOOD',
  'FISH',
  'EGG',
  'BREAD',
  'ROTI',
  'NAAN',
  'PARATHA',
  'KULCHA',
  'THALI',
  'COMBO',
  'MEAL',
  'SOUTH INDIAN',
  'DOSA',
  'IDLI',
  'NORTH INDIAN',
  'CONTINENTAL',
  'FAST FOOD',
  'STREET FOOD',
  'BEVERAGE',
  'DRINK',
  'SHAKE',
  'JUICE',
  'LASSI',
  'MOCKTAIL',
  'TEA',
  'COFFEE',
  'CHAI',
  'DESSERT',
  'SWEET',
  'ICE CREAM',
  'CAKE',
  'PASTRY',
  'SIDES',
  'ACCOMPANIMENT',
  'RAITA',
  'EXTRAS',
  'SPECIAL',
  'SIGNATURE',
  'RECOMMENDED',
  'BESTSELLER',
];

const NON_VEG_KEYWORDS = [
  'chicken',
  'mutton',
  'lamb',
  'goat',
  'gosht',
  'keema',
  'kheema',
  'fish',
  'prawn',
  'shrimp',
  'crab',
  'lobster',
  'squid',
  'egg',
  'anda',
  'omelette',
  'omlette',
  'beef',
  'pork',
  'bacon',
  'ham',
  'sausage',
  'salami',
  'pepperoni',
  'seekh',
  'resha',
  'tangdi',
  'lollipop',
  'wings',
  'non-veg',
  'non veg',
];

const VEG_EXPLICIT_KEYWORDS = [
  'veg ',
  '(veg)',
  '[veg]',
  'paneer',
  'mushroom',
  'gobi',
  'aloo',
  'dal ',
  'chana',
  'rajma',
  'soya',
  'tofu',
  'corn',
  'palak',
  'bhindi',
  'baingan',
  'mix veg',
  'veg.',
];

let draftCounter = 0;
export function createDraftId(): string {
  draftCounter += 1;
  return `draft-${Date.now()}-${draftCounter}`;
}

export function toTitleCase(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function guessIsVeg(text: string): boolean {
  const lower = text.toLowerCase();
  if (/\bnon[\s-]?veg\b/.test(lower)) return false;
  if (NON_VEG_KEYWORDS.some((kw) => lower.includes(kw))) return false;
  if (VEG_EXPLICIT_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  return true;
}

export function parseAddonsText(text: string): { id: string; name: string; price: number }[] {
  if (!text.trim()) return [];
  return text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part, idx) => {
      const m = part.match(/^(.+?)\s*[:=-]\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*$/i);
      if (m) {
        return {
          id: `addon-${Date.now()}-${idx}`,
          name: m[1].trim(),
          price: Math.max(0, Math.round(Number(m[2]))),
        };
      }
      return {
        id: `addon-${Date.now()}-${idx}`,
        name: part.replace(/(?:₹|rs\.?|inr)/gi, '').trim(),
        price: 0,
      };
    })
    .filter((a) => a.name.length > 0);
}

/**
 * Extracts text lines from a text-based PDF in reading order by grouping PDF text
 * items that sit on roughly the same Y coordinate.
 */
export async function extractTextLinesFromPdf(file: File): Promise<{
  lines: string[];
  pageCount: number;
  isScannedLikely: boolean;
}> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    interface PositionedChunk {
      x: number;
      y: number;
      text: string;
    }

    const chunks: PositionedChunk[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string') {
        const cleaned = item.str.replace(/\s+/g, ' ').trim();
        if (!cleaned) continue;
        const x = Array.isArray(item.transform) ? Number(item.transform[4]) || 0 : 0;
        const y = Array.isArray(item.transform) ? Number(item.transform[5]) || 0 : 0;
        chunks.push({ x, y, text: cleaned });
      }
    }

    // Group chunks into rows by Y coordinate (descending = top to bottom on page)
    chunks.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4.5) return b.y - a.y;
      return a.x - b.x;
    });

    const rows: { y: number; items: PositionedChunk[] }[] = [];
    for (const chunk of chunks) {
      const existing = rows.find((r) => Math.abs(r.y - chunk.y) <= 4.5);
      if (existing) {
        existing.items.push(chunk);
      } else {
        rows.push({ y: chunk.y, items: [chunk] });
      }
    }

    rows.sort((a, b) => b.y - a.y);

    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      const joined = row.items.map((it) => it.text).join(' ').replace(/\s+/g, ' ').trim();
      if (joined) allLines.push(joined);
    }
  }

  const totalChars = allLines.reduce((sum, l) => sum + l.length, 0);
  return {
    lines: allLines,
    pageCount: pdf.numPages,
    isScannedLikely: totalChars < 12,
  };
}

function isNoiseLine(line: string): boolean {
  const lower = line.toLowerCase().trim();
  if (!lower || lower.length < 2) return true;
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(lower)) return true;
  if (/^[\d\s\-_/.,:*#]+$/.test(lower)) return true;
  if (/^(gstin|fssai|phone|mobile|tel|contact|address|follow us|instagram|www\.|http)/i.test(lower)) {
    return true;
  }
  if (/^(menu|our menu|food menu|item|dish|price|rate|veg|non-veg|sr\.?\s*no)/i.test(lower) && !/\d{2,4}/.test(lower)) {
    return true;
  }
  return false;
}

function looksLikeCategoryHeading(line: string): string | null {
  const cleaned = line
    .replace(/^[-=*#~•|]+\s*/, '')
    .replace(/\s*[-=*#~•|:]+$/, '')
    .trim();

  if (!cleaned || cleaned.length < 3 || cleaned.length > 38) return null;
  // Headings should not contain a trailing price
  if (/(?:₹|rs\.?|inr)\s*\d+/i.test(cleaned)) return null;
  if (/\s\d{2,4}(?:\.\d{1,2})?\s*$/.test(cleaned)) return null;
  // Too many words usually means a description, not a heading
  const wordCount = cleaned.split(/\s+/).length;
  if (wordCount > 4) return null;

  const upper = cleaned.toUpperCase();
  const matchesKnown = KNOWN_CATEGORY_PATTERNS.some((pat) => upper.includes(pat));
  const isAllCapsHeading = /^[A-Z][A-Z\s&/'()-]{2,}$/.test(cleaned) && /[A-Z]{3}/.test(cleaned);
  const endsWithColon = line.trim().endsWith(':') && wordCount <= 3;

  if (matchesKnown || isAllCapsHeading || endsWithColon) {
    return toTitleCase(cleaned.replace(/^[0-9]+[.)]\s*/, ''));
  }
  return null;
}

function parseSingleItemLine(
  rawLine: string,
  currentCategory: string
): ParsedMenuDraft | null {
  const line = rawLine.trim();
  if (!line) return null;

  // Format 1: Pipe-separated -> Name | Price | Category? | Description? | Veg/Non-Veg? | Addons?
  if (line.includes('|')) {
    const parts = line.split('|').map((p) => p.trim());
    if (parts.length >= 2) {
      const name = parts[0];
      const priceNum = Number(parts[1].replace(/[^\d.]/g, ''));
      if (name && Number.isFinite(priceNum) && priceNum > 0) {
        const category = parts[2] ? toTitleCase(parts[2]) : currentCategory;
        const description = parts[3] || '';
        const vegCol = (parts[4] || '').toLowerCase();
        const isVeg = vegCol
          ? !vegCol.includes('non')
          : guessIsVeg(`${name} ${description}`);
        const addonsText = parts[5] || '';
        return {
          id: createDraftId(),
          name,
          category,
          price: Math.round(priceNum),
          isVeg,
          description,
          imageUrl: '',
          addonsText,
          prepTimeMins: 20,
        };
      }
    }
  }

  // Format 2: "Item Name .... ₹240" or "Item Name - Rs. 180" or "Item Name 180"
  // Also supports half/full prices like "180 / 320" (picks the first valid price)
  const priceMatch = line.match(
    /^(.*?)(?:[\s.\-–—:]+|\t+)(?:₹|rs\.?|inr)?\s*(\d{2,4}(?:\.\d{1,2})?)(?:\s*\/\s*(?:₹|rs\.?|inr)?\s*\d{2,4}(?:\.\d{1,2})?)?\s*\/?-?\s*$/i
  );

  if (priceMatch) {
    let rawName = priceMatch[1]
      .replace(/^\d{1,3}[.)]\s+/, '')
      .replace(/[\s.\-–—:•]+$/, '')
      .trim();
    const price = Math.round(Number(priceMatch[2]));

    if (!rawName || rawName.length < 2 || rawName.length > 90) return null;
    if (!Number.isFinite(price) || price < 10 || price > 25000) return null;

    // Split optional inline description separated by " - " or " : " if first part is still short
    let description = '';
    const descMatch = rawName.match(/^([^:(–—-]{3,42})\s*(?:[-–—:]\s*|\(([^)]+)\)\s*$)(.*)$/);
    if (descMatch) {
      if (descMatch[2] && !descMatch[3]) {
        const paren = descMatch[2].trim();
        if (paren.length > 10 && !/^(veg|non[\s-]?veg|half|full|\d+\s*pcs?)$/i.test(paren)) {
          rawName = descMatch[1].trim();
          description = paren;
        }
      } else if (descMatch[3] && descMatch[3].trim().length >= 8) {
        rawName = descMatch[1].trim();
        description = descMatch[3].trim();
      }
    }

    const isVeg = guessIsVeg(`${rawName} ${description}`);
    return {
      id: createDraftId(),
      name: rawName,
      category: currentCategory,
      price,
      isVeg,
      description,
      imageUrl: '',
      addonsText: '',
      prepTimeMins: 20,
    };
  }

  return null;
}

export function parseMenuLines(lines: string[], defaultCategory = 'Main Course'): ParsedMenuDraft[] {
  const drafts: ParsedMenuDraft[] = [];
  let currentCategory = defaultCategory.trim() || 'Main Course';

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].replace(/\s+/g, ' ').trim();
    if (isNoiseLine(raw)) continue;

    const parsedItem = parseSingleItemLine(raw, currentCategory);
    if (parsedItem) {
      drafts.push(parsedItem);
      continue;
    }

    const heading = looksLikeCategoryHeading(raw);
    if (heading) {
      currentCategory = heading;
      continue;
    }

    // If previous line was an item with no description and this line looks like a descriptive sentence, attach it
    if (
      drafts.length > 0 &&
      !drafts[drafts.length - 1].description &&
      raw.length >= 12 &&
      raw.length <= 140 &&
      !/\d{3,}/.test(raw) &&
      /[a-z]/.test(raw)
    ) {
      drafts[drafts.length - 1].description = raw;
      if (!guessIsVeg(raw)) drafts[drafts.length - 1].isVeg = false;
    }
  }

  return drafts;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvMenuText(csvText: string, defaultCategory = 'Main Course'): ParsedMenuDraft[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.some((c) => c.includes('name') || c.includes('dish') || c.includes('item')) &&
    firstCols.some((c) => c.includes('price') || c.includes('rate'));

  const nameIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('name') || c.includes('dish') || c.includes('item'))
    : 0;
  const priceIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('price') || c.includes('rate'))
    : 1;
  const catIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('category') || c.includes('cat'))
    : 2;
  const descIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('desc') || c.includes('detail'))
    : 3;
  const vegIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('veg') || c.includes('type'))
    : 4;
  const addonIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('addon') || c.includes('add-on') || c.includes('extra'))
    : 5;
  const imgIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('image') || c.includes('photo') || c.includes('img'))
    : 6;

  const startRow = hasHeader ? 1 : 0;
  const drafts: ParsedMenuDraft[] = [];

  for (let i = startRow; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameIdx] || '').trim();
    const priceRaw = (cols[priceIdx] || '').replace(/[^\d.]/g, '');
    const price = Math.round(Number(priceRaw));
    if (!name || !Number.isFinite(price) || price <= 0) continue;

    const category = catIdx >= 0 && cols[catIdx] ? toTitleCase(cols[catIdx]) : defaultCategory;
    const description = descIdx >= 0 ? (cols[descIdx] || '').trim() : '';
    const vegVal = vegIdx >= 0 ? (cols[vegIdx] || '').toLowerCase() : '';
    const isVeg = vegVal
      ? !(vegVal.includes('non') || vegVal === 'false' || vegVal === 'no')
      : guessIsVeg(`${name} ${description}`);
    const addonsText = addonIdx >= 0 ? (cols[addonIdx] || '').trim() : '';
    const imageUrl = imgIdx >= 0 ? (cols[imgIdx] || '').trim() : '';

    drafts.push({
      id: createDraftId(),
      name,
      category,
      price,
      isVeg,
      description,
      imageUrl,
      addonsText,
      prepTimeMins: 20,
    });
  }

  return drafts;
}

export function buildSampleMenuCsv(): string {
  return [
    'Name,Price,Category,Description,Type,Addons',
    '"Chicken Dum Biryani",260,"Biryani","Slow-cooked Hyderabadi basmati rice with tender chicken","Non-Veg","Extra Raita:30, Boiled Egg:20"',
    '"Paneer Tikka Masala",240,"Main Course","Char-grilled cottage cheese in rich spiced tomato gravy","Veg","Butter Naan:45, Extra Butter:20"',
    '"Crispy Veg Spring Roll",140,"Starters","Golden fried rolls stuffed with seasoned veggies","Veg","Extra Schezwan Dip:25"',
    '"Cold Coffee",110,"Beverages","Chilled creamy coffee blended with ice cream","Veg","Ice Cream Scoop:35"',
  ].join('\n');
}
