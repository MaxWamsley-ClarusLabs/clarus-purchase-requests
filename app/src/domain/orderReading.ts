// Reads an online order page (the printed "Order Summary" of Amazon, the "Order Details" of Newegg) into rows:
// each item with its quantity and price, the shipping, the tax and the totals (P-066). The pages arrive as the
// text reader's words with their positions (ocrLayout.ts); the position tells the item's text column from the
// product pictures beside it, whose pixels the reader turns into stray characters.
//
// Every number is checked against the order's own totals. If the items do not add up to the subtotal, or the
// subtotal, shipping and tax do not add up to the total, a note says so, so a misread price is caught. A single
// price the reader missed is worked out from the subtotal and noted. Anything this file does not recognise gives
// null, and the caller falls back to reading the vendor, date and total only.
//
// Pure text handling: no browser, no data layer. The numbers are cents.

import { formatCents } from './money';
import { OcrLine, OcrPage, textFrom } from './ocrLayout';
import { IsoDate, TEXT_MAX_LENGTH } from './types';

export interface OrderItem {
  date: IsoDate;
  description: string;
  quantity: number;
  /** The whole row, quantity included; null when the price could not be read. */
  totalCents: number | null;
}

export interface OrderReading {
  vendor: string;
  items: OrderItem[];
  shippingCents: number | null;
  taxCents: number | null;
  subtotalCents: number | null;
  totalCents: number | null;
  /** What the employee should look at: the rows do not add up, a price was worked out. Plain sentences. */
  notes: string[];
}

const MONEY_ONLY = /^\$\s?(\d[\d,]*\.\d\d)$/;
/** The first amount after some text on the same line. */
const AMOUNT_AFTER = /^[^$\n]*\$\s?(\d[\d,]*\.\d\d)/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function cents(text: string): number {
  return Math.round(parseFloat(text.replace(/,/g, '')) * 100);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDate(y: number, m: number, d: number): IsoDate {
  if (y < 2000 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : '';
}

/** The amount after a label, in the text of the whole page; null when the label is not there. */
function amountAfter(text: string, label: RegExp): number | null {
  const at = label.exec(text);
  if (!at) return null;
  const found = AMOUNT_AFTER.exec(text.slice(at.index + at[0].length));
  return found ? cents(found[1]) : null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

interface Row {
  date: IsoDate;
  description: string;
  quantity: number;
  /** The price of one, when the page shows it. */
  unitCents: number | null;
  /** The whole row as printed or worked out. */
  totalCents: number | null;
  /** The quantity came from a small badge that may be misread. */
  badgeQuantity: boolean;
  inferred: boolean;
}

interface Totals {
  subtotal: number | null;
  shipping: number | null;
  tax: number | null;
  total: number | null;
}

interface Flat {
  line: OcrLine;
  width: number;
}

function flatten(pages: readonly OcrPage[]): Flat[] {
  return pages.flatMap((p) => p.lines.map((line) => ({ line, width: p.width })));
}

/** The index of the first of two words that read as the given pair, or -1. */
function wordPair(line: OcrLine, first: RegExp, second: RegExp): number {
  for (let i = 0; i + 1 < line.words.length; i++) {
    if (first.test(line.words[i].text) && second.test(line.words[i + 1].text)) return i;
  }
  return -1;
}

/** "Sold by", allowing for a letter the reader misses. */
const soldBy = (line: OcrLine): number => wordPair(line, /^s[o0]ld$/i, /^[bh][yv]:?$/i);

/**
 * "Item #: N82E16823126332": a "#" after a word, then a code with letters and digits. The word is usually "Item"
 * but the reader sometimes spells it "Itern", so the code is what counts. Order numbers have digits only.
 */
function itemNumber(line: OcrLine): number {
  for (let i = 1; i + 1 < line.words.length; i++) {
    if (!line.words[i].text.startsWith('#') || /^(order|invoice|cart|tracking)$/i.test(line.words[i - 1].text)) continue;
    const code = line.words[i + 1].text;
    if (/^[A-Z0-9]{8,}$/i.test(code) && /[A-Z]/i.test(code) && /\d/.test(code)) return i - 1;
  }
  return -1;
}

// ---------------------------------------------------------------------------------------------- Amazon

function readAmazon(pages: readonly OcrPage[]): { rows: Row[]; totals: Totals } | null {
  const lines = flatten(pages);
  const text = lines.map((f) => f.line.text).join('\n');
  const anchors = lines.map((f, i) => ({ i, at: soldBy(f.line) })).filter((a) => a.at >= 0);
  if (anchors.length === 0) return null;
  const width = lines[0].width;
  const xmin = median(anchors.map((a) => lines[a.i].line.words[a.at].left)) - Math.max(8, width * 0.012);

  const placed = /Order placed\s+([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d\d)/i.exec(text);
  const month = placed ? MONTHS.indexOf(placed[1].slice(0, 3).toLowerCase()) + 1 : 0;
  const date = placed && month > 0 ? isoDate(Number(placed[3]), month, Number(placed[2])) : '';

  const totals: Totals = {
    subtotal: amountAfter(text, /Item\(?s\)?\s*Subtotal:?/i),
    shipping: amountAfter(text, /Shipping\s*(?:&|and)\s*Handling:?/i),
    tax: amountAfter(text, /Estimated tax/i) ?? amountAfter(text, /Tax collected/i) ?? amountAfter(text, /Sales tax/i),
    total: amountAfter(text, /Grand Total:?/i)
  };

  // The items start after the order summary box, which ends with the grand total.
  let start = 0;
  lines.forEach((f, i) => {
    if (/Grand Total/i.test(f.line.text)) start = i + 1;
  });

  const rows: Row[] = [];
  const isAnchor = (i: number): boolean => anchors.some((a) => a.i === i);
  for (const anchor of anchors) {
    if (anchor.i < start) continue;
    const description: string[] = [];
    for (let i = start; i < anchor.i; i++) {
      const kept = collapse(textFrom(lines[i].line, xmin));
      if (kept === '' || /^(Arriving|Supplied|Sold)\b/i.test(kept)) continue;
      description.push(kept);
    }
    let end = anchor.i;
    let unit: number | null = null;
    let quantity = 1;
    let badge = false;
    for (let j = anchor.i + 1; j < lines.length && j <= anchor.i + 5 && !isAnchor(j); j++) {
      const kept = collapse(textFrom(lines[j].line, xmin));
      const money = MONEY_ONLY.exec(kept);
      if (money) {
        unit = cents(money[1]);
        end = j;
        // A small number just left of the price is the quantity badge on the product picture.
        const words = lines[j].line.words;
        const at = words.findIndex((w) => w.left >= xmin && MONEY_ONLY.test(w.text));
        const before = at > 0 ? words[at - 1] : undefined;
        if (before && before.left < xmin && /^\d{1,2}$/.test(before.text) && Number(before.text) > 0) {
          quantity = Number(before.text);
          badge = true;
        }
        break;
      }
      if (/(?:upplied|plied) by/i.test(kept)) end = j;
      else if (kept.length > 30) break;
    }
    start = end + 1;
    rows.push({
      date,
      description: collapse(description.join(' ')),
      quantity,
      unitCents: unit,
      totalCents: unit === null ? null : unit * quantity,
      badgeQuantity: badge,
      inferred: false
    });
  }
  return { rows, totals };
}

// ---------------------------------------------------------------------------------------------- Newegg

const NEWEGG_STOP = /Tracking #|Sold and Shipped|Order Date|Order #|Invoice #|Order Summary|Ship To|Payment Method/i;

function readNewegg(pages: readonly OcrPage[]): { rows: Row[]; totals: Totals } | null {
  const lines = flatten(pages);
  const anchors = lines.map((f, i) => ({ i, at: itemNumber(f.line) })).filter((a) => a.at >= 0);
  if (anchors.length === 0) return null;
  const width = lines[0].width;
  const xmin = median(anchors.map((a) => lines[a.i].line.words[a.at].left)) - Math.max(8, width * 0.012);
  const qtyColumn = width * 0.8;
  const summaryColumn = width * 0.45;
  const isAnchor = (i: number): boolean => anchors.some((a) => a.i === i);

  const dateOfLine = (text: string): IsoDate => {
    const found = /\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/.exec(text);
    return found ? isoDate(Number(found[3]), Number(found[1]), Number(found[2])) : '';
  };

  const rows: Row[] = [];
  let floor = 0;
  let lastDate: IsoDate = '';
  let scanned = 0;
  for (const anchor of anchors) {
    for (; scanned < anchor.i; scanned++) lastDate = dateOfLine(lines[scanned].line.text) || lastDate;
    // The title: the lines just above "Item #", up to the order's header or the last item.
    const above: string[] = [];
    let quantityColumn: number | null = null;
    for (let i = anchor.i - 1; i >= floor && above.length < 5; i--) {
      const line = lines[i].line;
      if (NEWEGG_STOP.test(line.text)) break;
      const words = line.words.filter((w) => w.left >= xmin);
      const inColumn = words.filter((w) => w.left > qtyColumn && /^\d{1,3}$/.test(w.text));
      const kept = collapse(
        words
          .filter((w) => !(w.left > qtyColumn))
          .map((w) => w.text)
          .join(' ')
      );
      if (inColumn.length > 0) quantityColumn = Number(inColumn[inColumn.length - 1].text);
      if (kept !== '') above.unshift(kept);
    }
    let total: number | null = null;
    let unit: number | null = null;
    let end = anchor.i;
    for (let j = anchor.i + 1; j < lines.length && j <= anchor.i + 6 && !isAnchor(j); j++) {
      const kept = collapse(textFrom(lines[j].line, xmin));
      if (NEWEGG_STOP.test(kept) || /^(Sub)?total\b/i.test(kept)) break;
      const money = MONEY_ONLY.exec(kept);
      const each = /^\(\s*\$\s?(\d[\d,]*\.\d\d)\s*ea\.?\s*\)$/i.exec(kept);
      if (money && total === null) {
        total = cents(money[1]);
        end = j;
      } else if (each) {
        unit = cents(each[1]);
        end = j;
        break;
      }
    }
    floor = end + 1;
    let quantity = quantityColumn ?? 1;
    if (total !== null && unit !== null && unit > 0) {
      const derived = Math.round(total / unit);
      if (derived >= 1 && (quantityColumn === null || quantityColumn * unit !== total)) quantity = derived;
    }
    rows.push({
      date: lastDate,
      description: collapse(above.join(' ')),
      quantity,
      unitCents: unit ?? (total !== null && quantity > 0 ? Math.round(total / quantity) : null),
      totalCents: total,
      badgeQuantity: false,
      inferred: false
    });
  }

  // Shipping, tax and totals are printed for each shipment and again for the whole order.
  const summary = lines.map((f) => textFrom(f.line, summaryColumn));
  const each = (pattern: RegExp): number[] => {
    const found: number[] = [];
    for (const text of summary) {
      const m = pattern.exec(text);
      if (m) found.push(cents(m[1]));
    }
    return found;
  };
  const shipments = {
    subtotal: each(/^Subtotal\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i),
    tax: each(/^Tax\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i),
    shipping: each(/^Shipping\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i),
    total: each(/^Total for the Shipment\(?s\)?[^$]*\$\s?(\d[\d,]*\.\d\d)/i)
  };
  const grand = {
    subtotal: each(/^Grand Subtotal\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i)[0] ?? null,
    shipping: each(/^Total Shipping\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i)[0] ?? null,
    tax: each(/^Total Tax\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i)[0] ?? null,
    total: each(/^Grand Total\b[^$]*\$\s?(\d[\d,]*\.\d\d)/i)[0] ?? null
  };
  const orNull = (values: number[]): number | null => (values.length > 0 ? sum(values) : null);
  const totals: Totals = {
    subtotal: orNull(shipments.subtotal) ?? grand.subtotal,
    shipping: orNull(shipments.shipping) ?? grand.shipping,
    tax: orNull(shipments.tax) ?? grand.tax,
    total: grand.total ?? orNull(shipments.total)
  };
  // The word "Total Tax" can be lost to the pictures beside it: the grand total says what is left.
  if (totals.tax === null && grand.total !== null && grand.subtotal !== null) {
    totals.tax = grand.total - grand.subtotal - (totals.shipping ?? 0);
  }
  return { rows, totals };
}

// ---------------------------------------------------------------------------------------------- Checks

/** Makes the rows agree with the order's own subtotal where that can be done safely, and says what could not be. */
function reconcile(rows: Row[], totals: Totals, notes: string[]): void {
  const rowSum = (): number => sum(rows.map((r) => r.totalCents ?? 0));
  const unknown = rows.filter((r) => r.totalCents === null);

  if (totals.subtotal !== null && rowSum() !== totals.subtotal) {
    // A quantity badge may have been misread: if every quantity at 1 agrees with the subtotal, use that.
    const badged = rows.filter((r) => r.badgeQuantity && r.quantity !== 1);
    if (badged.length > 0 && unknown.length === 0) {
      const alone = sum(rows.map((r) => (r.badgeQuantity && r.unitCents !== null ? r.unitCents : (r.totalCents ?? 0))));
      if (alone === totals.subtotal) {
        for (const r of badged) {
          r.quantity = 1;
          r.totalCents = r.unitCents;
        }
      }
    }
  }
  if (totals.subtotal !== null && unknown.length === 1 && totals.subtotal > rowSum()) {
    const [missing] = unknown;
    missing.totalCents = totals.subtotal - rowSum();
    missing.unitCents = Math.round(missing.totalCents / missing.quantity);
    missing.inferred = true;
    notes.push(
      `The price of "${missing.description.slice(0, 40)}" could not be read. ${formatCents(missing.totalCents)} is what is left of the subtotal. Check it.`
    );
  }
  // A quantity the reader missed: exactly one single-item row whose price, repeated, closes the gap to the subtotal.
  if (totals.subtotal !== null && rows.every((r) => r.totalCents !== null) && rowSum() < totals.subtotal) {
    const gap = totals.subtotal - rowSum();
    const fits = rows.filter((r) => r.quantity === 1 && r.unitCents !== null && r.unitCents > 0 && gap % r.unitCents === 0);
    if (fits.length === 1 && fits[0].unitCents !== null) {
      const [row] = fits;
      row.quantity += gap / (row.unitCents as number);
      row.totalCents = (row.unitCents as number) * row.quantity;
      row.inferred = true;
      notes.push(
        `The quantity of "${row.description.slice(0, 40)}" could not be read. ${row.quantity} is what makes the rows add up to the subtotal. Check it.`
      );
    }
  }
  if (rows.some((r) => r.totalCents === null)) {
    notes.push('A price could not be read. Fill in the empty Total boxes from the receipt.');
  } else if (totals.subtotal !== null && rowSum() !== totals.subtotal) {
    notes.push(`The rows add up to ${formatCents(rowSum())}, but the receipt's subtotal is ${formatCents(totals.subtotal)}. Check the prices and quantities.`);
  }
  if (totals.subtotal !== null && totals.total !== null) {
    const parts = totals.subtotal + (totals.shipping ?? 0) + (totals.tax ?? 0);
    if (parts !== totals.total) {
      notes.push(
        `The subtotal, shipping and tax add up to ${formatCents(parts)}, but the receipt's total is ${formatCents(totals.total)}. Check the Shipping and Tax boxes.`
      );
    }
  }
}

/** Identical items (the same words and price) become one row with the quantities added. */
function merge(rows: readonly Row[]): Row[] {
  const out: Row[] = [];
  for (const row of rows) {
    const key = `${row.description.toLowerCase()}|${row.unitCents ?? 'x'}|${row.date}`;
    const same = out.find((o) => `${o.description.toLowerCase()}|${o.unitCents ?? 'x'}|${o.date}` === key);
    if (same && row.unitCents !== null) {
      same.quantity += row.quantity;
      same.totalCents = (same.totalCents ?? 0) + (row.totalCents ?? 0);
      same.inferred = same.inferred || row.inferred;
    } else {
      out.push({ ...row });
    }
  }
  return out;
}

/**
 * The items and charges of an online order, or null when the pages are not an order this file knows (the caller
 * then reads the vendor, date and total only). Amazon's and Newegg's order pages are known today.
 */
export function readOrderPages(pages: readonly OcrPage[]): OrderReading | null {
  if (pages.length === 0) return null;
  const all = pages.map((p) => p.lines.map((l) => l.text).join('\n')).join('\n');
  const newegg = /newegg/i.test(all);
  const amazon = !newegg && /amazon/i.test(all);
  const read = newegg ? readNewegg(pages) : amazon ? readAmazon(pages) : null;
  if (!read || read.rows.length === 0 || read.rows.some((r) => r.description === '')) return null;
  const notes: string[] = [];
  reconcile(read.rows, read.totals, notes);
  const rows = merge(read.rows);
  return {
    vendor: newegg ? 'Newegg' : 'Amazon',
    items: rows.map((r) => ({
      date: r.date,
      description: r.description.slice(0, TEXT_MAX_LENGTH),
      quantity: r.quantity,
      totalCents: r.totalCents
    })),
    shippingCents: read.totals.shipping,
    taxCents: read.totals.tax,
    subtotalCents: read.totals.subtotal,
    totalCents: read.totals.total,
    notes
  };
}
