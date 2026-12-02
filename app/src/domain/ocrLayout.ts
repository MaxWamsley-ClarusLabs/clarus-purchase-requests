// What the text reader says about a page, with where each word sits (P-066). The reader (reading/engine.ts)
// hands over Tesseract's TSV output; this turns it into lines of words with their positions, so the order
// reader (orderReading.ts) can tell the text column of an order page from the product pictures beside it.
// Pure text handling: no browser, no data layer.

export interface OcrWord {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface OcrLine {
  /** The words joined by single spaces. */
  text: string;
  words: OcrWord[];
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface OcrPage {
  width: number;
  height: number;
  lines: OcrLine[];
}

/** Tesseract's TSV columns: level, page, block, paragraph, line, word, left, top, width, height, confidence, text. */
export function pageFromTsv(tsv: string): OcrPage {
  let width = 0;
  let height = 0;
  const order: string[] = [];
  const byLine: Record<string, OcrWord[]> = {};
  for (const row of tsv.split('\n')) {
    const cells = row.replace(/\r$/, '').split('\t');
    if (cells.length < 12) continue;
    const level = Number(cells[0]);
    if (level === 1) {
      width = Number(cells[8]) || 0;
      height = Number(cells[9]) || 0;
      continue;
    }
    if (level !== 5) continue;
    const text = cells.slice(11).join('\t').trim();
    const left = Number(cells[6]);
    const top = Number(cells[7]);
    const w = Number(cells[8]);
    const h = Number(cells[9]);
    if (text === '' || ![left, top, w, h].every(Number.isFinite)) continue;
    const key = `${cells[2]}.${cells[3]}.${cells[4]}`;
    if (!byLine[key]) {
      byLine[key] = [];
      order.push(key);
    }
    byLine[key].push({ text, left, right: left + w, top, bottom: top + h });
  }
  const lines = order.map((key) => lineOf(byLine[key]));
  return { width, height, lines };
}

/** A line made from words, left to right. */
export function lineOf(words: readonly OcrWord[]): OcrLine {
  const sorted = [...words].sort((a, b) => a.left - b.left);
  return {
    text: sorted.map((w) => w.text).join(' '),
    words: sorted,
    left: Math.min(...sorted.map((w) => w.left)),
    right: Math.max(...sorted.map((w) => w.right)),
    top: Math.min(...sorted.map((w) => w.top)),
    bottom: Math.max(...sorted.map((w) => w.bottom))
  };
}

/** The line's text from the words that start at or right of `minLeft`: the text column, without the pictures beside it. */
export function textFrom(line: OcrLine, minLeft: number): string {
  return line.words
    .filter((w) => w.left >= minLeft)
    .map((w) => w.text)
    .join(' ');
}
