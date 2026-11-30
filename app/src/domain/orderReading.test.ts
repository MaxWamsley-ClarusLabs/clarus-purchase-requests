import { lineOf, OcrLine, OcrPage, OcrWord } from './ocrLayout';
import { readOrderPages } from './orderReading';

// Made-up order pages in the layouts of two online shops. The words carry positions, as the reader gives them:
// the item text sits in a column, and stray characters from the product pictures sit to its left.

const WIDTH = 1400;
const TEXT_COLUMN = 300;

/** A line from "text@left" pieces: each piece is one word, or several words that sit one after another. */
function line(top: number, ...pieces: [string, number][]): OcrLine {
  const words: OcrWord[] = [];
  for (const [text, left] of pieces) {
    let at = left;
    for (const t of text.split(' ')) {
      words.push({ text: t, left: at, right: at + t.length * 10, top, bottom: top + 18 });
      at += t.length * 10 + 12;
    }
  }
  return lineOf(words);
}

const page = (...lines: OcrLine[]): OcrPage => ({ width: WIDTH, height: 2000, lines });

interface AmazonItem {
  title: [string, string?];
  price: string;
  badge?: string;
  junk?: string;
}

function amazon(opts: {
  placed?: string;
  subtotal: string;
  shipping?: string;
  tax?: string;
  total: string;
  items: AmazonItem[];
  skipPrice?: number[];
}): OcrPage {
  const lines: OcrLine[] = [
    line(40, ['5/12/26, 9:04 AM', 60], ['Order Details', 700]),
    line(100, ['Order Summary', 60]),
    line(140, [`Order placed ${opts.placed ?? 'March 3, 2026'}`, 60], ['Order # 111-2222222-3333333', 700]),
    line(200, ['Ship to', 60], ['Payment method', 400], ['Order Summary', 900]),
    line(230, ['Made Up Lab', 60], ['Visa ending 4242', 400], [`Item(s) Subtotal: $${opts.subtotal}`, 900]),
    line(260, ['1 Nowhere Rd', 60], [`Shipping & Handling: $${opts.shipping ?? '0.00'}`, 900]),
    line(290, [`Total before tax: $${opts.subtotal}`, 900]),
    line(320, [`Estimated tax to be $${opts.tax ?? '0.00'}`, 900]),
    line(350, ['collected:', 900]),
    line(380, [`Grand Total: $${opts.total}`, 900]),
    line(440, ['Arriving Friday', 120])
  ];
  let top = 480;
  opts.items.forEach((item, i) => {
    lines.push(item.junk ? line(top, [item.junk, 150], [item.title[0], TEXT_COLUMN]) : line(top, [item.title[0], TEXT_COLUMN]));
    top += 26;
    if (item.title[1]) {
      lines.push(line(top, [item.title[1], TEXT_COLUMN]));
      top += 26;
    }
    lines.push(line(top, ['Sold by: Some Seller', TEXT_COLUMN]));
    top += 26;
    lines.push(line(top, ['Supplied by: Other', TEXT_COLUMN]));
    top += 26;
    if (!(opts.skipPrice ?? []).includes(i)) {
      lines.push(item.badge ? line(top, [item.badge, 250], [`$${item.price}`, TEXT_COLUMN]) : line(top, [`$${item.price}`, TEXT_COLUMN]));
      top += 40;
    }
  });
  lines.push(line(top + 60, ['Back to top', 600]), line(top + 100, ['© 1996-2026, Amazon.com, Inc. or its affiliates', 400]));
  return page(...lines);
}

describe('reading an Amazon-style order page (P-066)', () => {
  it('reads the items, quantity badge, shipping, tax, totals and the order date', () => {
    const read = readOrderPages([
      amazon({
        subtotal: '134.58',
        shipping: '0.00',
        tax: '9.42',
        total: '144.00',
        items: [
          { title: ['Widget Monitor 22-Inch, Full HD', 'Black (Model W-22)'], price: '59.97', badge: '2' },
          { title: ['Cable Kit, 10 pieces'], price: '14.64' }
        ]
      })
    ]);
    expect(read).not.toBeNull();
    expect(read?.vendor).toBe('Amazon');
    expect(read?.items).toEqual([
      { date: '2026-03-03', description: 'Widget Monitor 22-Inch, Full HD Black (Model W-22)', quantity: 2, totalCents: 11994 },
      { date: '2026-03-03', description: 'Cable Kit, 10 pieces', quantity: 1, totalCents: 1464 }
    ]);
    expect(read).toMatchObject({ shippingCents: 0, taxCents: 942, subtotalCents: 13458, totalCents: 14400, notes: [] });
  });

  it('uses the order date, not the date the page was printed', () => {
    const read = readOrderPages([amazon({ placed: 'November 25, 2026', subtotal: '5.00', total: '5.00', items: [{ title: ['One thing'], price: '5.00' }] })]);
    expect(read?.items[0].date).toBe('2026-11-25');
  });

  it('drops the stray characters the product pictures add to the left of the text', () => {
    const read = readOrderPages([amazon({ subtotal: '10.00', total: '10.00', items: [{ title: ['Soldering Iron Station'], price: '10.00', junk: 'Xx' }] })]);
    expect(read?.items[0].description).toBe('Soldering Iron Station');
  });

  it('works out one price the reader missed from the subtotal, and says so', () => {
    const read = readOrderPages([
      amazon({
        subtotal: '30.00',
        total: '30.00',
        items: [
          { title: ['First item'], price: '10.00' },
          { title: ['Second item'], price: '20.00' }
        ],
        skipPrice: [1]
      })
    ]);
    expect(read?.items.map((i) => i.totalCents)).toEqual([1000, 2000]);
    expect(read?.notes).toHaveLength(1);
    expect(read?.notes[0]).toContain('could not be read');
    expect(read?.notes[0]).toContain('$20.00');
  });

  it('works out a quantity the reader missed when one item repeated closes the gap, and says so', () => {
    const read = readOrderPages([
      amazon({
        subtotal: '60.00',
        total: '60.00',
        items: [
          { title: ['Pack of pens'], price: '20.00' },
          { title: ['Stapler'], price: '20.00' },
          { title: ['Tape'], price: '20.00' }
        ]
      })
    ]);
    // Three items at $20 add up to the subtotal already: nothing is repaired.
    expect(read?.notes).toEqual([]);
    const gap = readOrderPages([amazon({ subtotal: '40.00', total: '40.00', items: [{ title: ['Pack of pens'], price: '20.00' }] })]);
    expect(gap?.items[0]).toMatchObject({ quantity: 2, totalCents: 4000 });
    expect(gap?.notes[0]).toContain('quantity');
  });

  it('does not guess a quantity when two items could explain the gap', () => {
    const read = readOrderPages([
      amazon({
        subtotal: '60.00',
        total: '60.00',
        items: [
          { title: ['Pens'], price: '20.00' },
          { title: ['Tape'], price: '20.00' }
        ]
      })
    ]);
    expect(read?.items.map((i) => i.quantity)).toEqual([1, 1]);
    expect(read?.notes[0]).toContain('add up to $40.00');
  });

  it('warns when the rows do not add up to the receipt subtotal and no repair fits', () => {
    const read = readOrderPages([amazon({ subtotal: '25.55', total: '25.55', items: [{ title: ['Odd one'], price: '10.00' }] })]);
    expect(read?.notes).toHaveLength(1);
    expect(read?.notes[0]).toContain("receipt's subtotal is $25.55");
  });

  it('warns when subtotal, shipping and tax do not make the total', () => {
    const read = readOrderPages([amazon({ subtotal: '10.00', tax: '1.00', total: '99.00', items: [{ title: ['Thing'], price: '10.00' }] })]);
    expect(read?.notes.some((n) => n.includes("receipt's total is $99.00"))).toBe(true);
  });

  it('tolerates a misread "Sold by"', () => {
    const p = amazon({ subtotal: '10.00', total: '10.00', items: [{ title: ['Thing'], price: '10.00' }] });
    const soldLine = p.lines.findIndex((l) => l.text.startsWith('Sold by'));
    p.lines[soldLine] = line(p.lines[soldLine].top, ['Sold hy: Some Seller', TEXT_COLUMN]);
    expect(readOrderPages([p])?.items).toHaveLength(1);
  });
});

function newegg(): OcrPage[] {
  const shipment = (n: number, date: string, items: { title: string; qty: string; price: string; each?: string }[], sub: string, tax: string): OcrLine[] => {
    const lines: OcrLine[] = [
      line(0, ['Order Date:', 160], ['Order #:', 560]),
      line(26, [`${date} at 05:42AM`, 160], [`${3000 + n}`, 560], [`Order ${n} Sold and Shipped by Newegg`, 900])
    ];
    let top = 100;
    for (const item of items) {
      lines.push(line(top, [item.title, 440], [item.qty, 1580]));
      lines.push(line(top + 26, ['}} Item #: N82E16823126332', 280]));
      lines.push(line(top + 52, ['Extended Holiday Return Policy', 440]));
      lines.push(line(top + 120, [`$${item.price}`, 700]));
      if (item.each) lines.push(line(top + 146, [`($${item.each} ea.)`, 670]));
      top += 240;
    }
    lines.push(line(top, [`Subtotal $${sub}`, 1066]), line(top + 40, [`Tax $${tax}`, 1131]), line(top + 80, ['Shipping $0.00', 1062]));
    lines.push(line(top + 120, [`Total for the Shipment(s) $${(Number(sub) + Number(tax)).toFixed(2)}`, 815]));
    return lines;
  };
  const first = page(
    line(0, ['5/12/26, 9:05 AM', 75], ['Newegg.com Order #: 3001, 3002', 800]),
    ...shipment(1, '3/9/2026', [{ title: 'Wireless Keyboard and Mouse Combo, Full Size', qty: '2', price: '39.98', each: '19.99' }], '39.98', '2.80')
  );
  const second = page(
    ...shipment(
      2,
      '3/9/2026',
      [
        { title: 'Refurbished Tiny Desktop 16GB RAM', qty: '1', price: '289.99' },
        { title: 'Refurbished Tiny Desktop 16GB RAM', qty: '1', price: '289.99' }
      ],
      '579.98',
      '40.60'
    ),
    line(900, ['Grand Subtotal $619.96', 1000]),
    line(940, ['$43.40 v', 1537]),
    line(980, ['Total Shipping $0.00', 1000]),
    line(1020, ['Grand Total $663.36', 1000])
  );
  return [first, second];
}

describe('reading a Newegg-style order page (P-066)', () => {
  it('reads items across pages, merges identical items, and takes tax and shipping from every shipment', () => {
    const read = readOrderPages(newegg());
    expect(read?.vendor).toBe('Newegg');
    expect(read?.items).toEqual([
      { date: '2026-03-09', description: 'Wireless Keyboard and Mouse Combo, Full Size', quantity: 2, totalCents: 3998 },
      { date: '2026-03-09', description: 'Refurbished Tiny Desktop 16GB RAM', quantity: 2, totalCents: 57998 }
    ]);
    expect(read).toMatchObject({ shippingCents: 0, taxCents: 4340, subtotalCents: 61996, totalCents: 66336, notes: [] });
  });

  it('knows the item number even when "Item" is misspelled', () => {
    const pages = newegg();
    pages[0].lines = pages[0].lines.map((l) => (l.text.includes('Item #:') ? line(l.top, ['}} Itern #: N82E16823126332', 280]) : l));
    expect(readOrderPages(pages)?.items).toHaveLength(2);
  });

  it('reads the quantity from the price when the quantity column is lost', () => {
    const pages = newegg();
    pages[0].lines = pages[0].lines.map((l) => (l.text.startsWith('Wireless') ? line(l.top, ['Wireless Keyboard and Mouse Combo, Full Size', 440]) : l));
    expect(readOrderPages(pages)?.items[0]).toMatchObject({ quantity: 2, totalCents: 3998 });
  });

  it('works out the tax from the grand total when its label is lost and no shipment shows it', () => {
    const pages = newegg();
    for (const p of pages) p.lines = p.lines.filter((l) => !/^Tax\b/.test(l.text));
    pages[1].lines.push(line(960, ['Total Tax $43.40', 1000]));
    expect(readOrderPages(pages)?.taxCents).toBe(4340);
  });
});

describe('what it does not know (P-066)', () => {
  it('gives null for a page it does not recognise, so the caller reads the vendor, date and total only', () => {
    expect(readOrderPages([])).toBeNull();
    expect(readOrderPages([page(line(10, ['Corner Hardware Store', 60]), line(40, ['Total $12.00', 60]))])).toBeNull();
    expect(readOrderPages([page(line(10, ['Visit amazon.com for more', 60]))])).toBeNull();
  });
});
