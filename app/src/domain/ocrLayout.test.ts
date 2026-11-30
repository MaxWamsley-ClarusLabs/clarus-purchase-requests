import { lineOf, pageFromTsv, textFrom } from './ocrLayout';

const row = (level: number, block: number, par: number, line: number, word: number, left: number, top: number, w: number, h: number, text: string) =>
  [level, 1, block, par, line, word, left, top, w, h, level === 5 ? 90 : -1, text].join('\t');

describe('the text reader layout (P-066)', () => {
  it('turns Tesseract TSV into lines of words with their positions', () => {
    const tsv = [
      row(1, 0, 0, 0, 0, 0, 0, 1000, 1400, ''),
      row(4, 1, 1, 1, 0, 10, 20, 300, 18, ''),
      row(5, 1, 1, 1, 1, 10, 20, 60, 18, 'Item(s)'),
      row(5, 1, 1, 1, 2, 80, 20, 70, 18, 'Subtotal:'),
      row(5, 1, 1, 1, 3, 160, 20, 60, 18, '$12.50'),
      row(5, 1, 1, 2, 1, 10, 50, 40, 18, 'Next'),
      row(5, 1, 1, 2, 2, 60, 50, 0, 0, '   ')
    ].join('\n');
    const page = pageFromTsv(tsv);
    expect(page.width).toBe(1000);
    expect(page.height).toBe(1400);
    expect(page.lines.map((l) => l.text)).toEqual(['Item(s) Subtotal: $12.50', 'Next']);
    expect(page.lines[0].left).toBe(10);
    expect(page.lines[0].right).toBe(220);
    expect(page.lines[0].words[2]).toMatchObject({ text: '$12.50', left: 160, right: 220 });
  });

  it('ignores rows it cannot read', () => {
    expect(pageFromTsv('').lines).toEqual([]);
    expect(pageFromTsv('not\ta\ttsv').lines).toEqual([]);
    expect(pageFromTsv(row(5, 1, 1, 1, 1, Number.NaN, 0, 5, 5, 'x')).lines).toEqual([]);
  });

  it('keeps only the words at or right of a column', () => {
    const line = lineOf([
      { text: 'junk', left: 5, right: 30, top: 0, bottom: 10 },
      { text: 'Real', left: 100, right: 130, top: 0, bottom: 10 },
      { text: 'text', left: 140, right: 170, top: 0, bottom: 10 }
    ]);
    expect(textFrom(line, 90)).toBe('Real text');
    expect(textFrom(line, 500)).toBe('');
  });
});
