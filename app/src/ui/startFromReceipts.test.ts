import { hasReceipt } from '../domain/receipts';
import { OrderReading } from '../domain/orderReading';
import { MockDataService } from '../data/mock/MockDataService';
import { SAMPLE_USERS, createEmptyStore } from '../data/mock/sampleData';
import { ReceiptReader } from '../reading/ReceiptReader';
import { startFromReceipts } from './startFromReceipts';

const TODAY = '2026-11-30';
const NOW = new Date(2026, 10, 30, 9, 0);
const pdf = (name: string): File => new File([`synthetic ${name}`], name, { type: 'application/pdf' });

const order = (vendor: string, items: [string, number, number][], shipping: number, tax: number, date = '2026-11-25'): OrderReading => ({
  vendor,
  items: items.map(([description, quantity, totalCents]) => ({ date, description, quantity, totalCents })),
  shippingCents: shipping,
  taxCents: tax,
  subtotalCents: items.reduce((a, i) => a + i[2], 0),
  totalCents: null,
  notes: []
});

function readerOf(orders: Record<string, OrderReading | null>, available = true): ReceiptReader {
  return {
    available,
    read: async () => ({ date: '2026-11-20', amountCents: 1234, vendor: 'Corner Store' }),
    readOrder: async (_file, name) => orders[name] ?? null
  };
}

const serviceOf = (): MockDataService => new MockDataService(createEmptyStore(), SAMPLE_USERS.jane, 0, undefined, () => NOW);

describe('start from a receipt (P-066)', () => {
  it('makes a draft with a row for each item, marked Suggested, the file on the vendor first row, and one shipping and tax row', async () => {
    const service = serviceOf();
    const reader = readerOf({
      'a.pdf': order(
        'Amazon',
        [
          ['Monitor', 2, 11994],
          ['Cable', 1, 1464]
        ],
        500,
        942
      ),
      'b.pdf': order('Amazon', [['Pens', 1, 799]], 0, 58)
    });
    const result = await startFromReceipts(service, reader, [pdf('a.pdf'), pdf('b.pdf')], 'receipt', TODAY);
    expect(result).toMatchObject({ orders: 2, plain: 0, rows: 5, notes: [] });
    const { request, lines } = await service.getRequest(result.requestId);
    expect(request.status).toBe('Draft');
    expect(lines.map((l) => [l.vendor, l.description, l.quantity, l.amountCents, l.rowKind])).toEqual([
      ['Amazon', 'Monitor', 2, 11994, ''],
      ['Amazon', 'Cable', 1, 1464, ''],
      ['Amazon', 'Pens', 1, 799, ''],
      ['Amazon', 'Shipping', 1, 500, 'shipping'],
      ['Amazon', 'Sales tax', 1, 1000, 'tax']
    ]);
    expect(lines[0].suggested).toEqual(['date', 'vendor', 'amount']);
    expect(lines[0].date).toBe('2026-11-25');
    // Both files are on the vendor's first row; every other row of the vendor shares it (P-049).
    expect(lines[0].files.map((f) => f.fileName)).toEqual(['a.pdf', 'b.pdf']);
    expect(lines.slice(1).every((l) => l.files.length === 0)).toBe(true);
    expect(lines.every((l) => hasReceipt(l, lines))).toBe(true);
  });

  it('keeps each vendor apart, with its own file and its own tax', async () => {
    const service = serviceOf();
    const reader = readerOf({
      'a.pdf': order('Amazon', [['Monitor', 1, 5997]], 0, 420),
      'n.pdf': order('Newegg', [['Keyboard', 2, 3998]], 0, 280)
    });
    const result = await startFromReceipts(service, reader, [pdf('a.pdf'), pdf('n.pdf')], 'receipt', TODAY);
    const { lines } = await service.getRequest(result.requestId);
    expect(lines.map((l) => [l.vendor, l.rowKind, l.amountCents, l.files.length])).toEqual([
      ['Amazon', '', 5997, 1],
      ['Newegg', '', 3998, 1],
      ['Amazon', 'tax', 420, 0],
      ['Newegg', 'tax', 280, 0]
    ]);
  });

  it('attaches the files as quotes when the purchase is not made yet', async () => {
    const service = serviceOf();
    const result = await startFromReceipts(service, readerOf({ 'q.pdf': order('Amazon', [['Item', 1, 1000]], 0, 0) }), [pdf('q.pdf')], 'quote', TODAY);
    const { lines } = await service.getRequest(result.requestId);
    expect(lines[0].files.map((f) => f.kind)).toEqual(['quote']);
    expect(lines).toHaveLength(1);
  });

  it('ignores a date in the future, and keeps a quantity in range', async () => {
    const service = serviceOf();
    const reader = readerOf({ 'a.pdf': order('Amazon', [['Bulk', 5000, 100]], 0, 0, '2027-01-01') });
    const result = await startFromReceipts(service, reader, [pdf('a.pdf')], 'receipt', TODAY);
    const { lines } = await service.getRequest(result.requestId);
    expect(lines[0].date).toBe('');
    expect(lines[0].suggested).toEqual(['vendor', 'amount']);
    expect(lines[0].quantity).toBe(999);
  });

  it('adds a file it does not know as one row, reading the vendor, date and total as the drop box does', async () => {
    const service = serviceOf();
    const result = await startFromReceipts(service, readerOf({}), [pdf('shop.pdf')], 'receipt', TODAY);
    expect(result).toMatchObject({ orders: 0, plain: 1, rows: 1 });
    expect(result.notes[0]).toContain('shop.pdf');
    expect(result.notes[0]).toContain('not read as an online order');
    const { lines } = await service.getRequest(result.requestId);
    // A new row's date starts as today, and reading only fills what is empty, as the drop box does.
    expect(lines[0]).toMatchObject({ vendor: 'Corner Store', amountCents: 1234 });
    expect(lines[0].files).toHaveLength(1);
    expect(lines[0].suggested).toEqual(['vendor', 'amount']);
  });

  it('still makes the rows when the reader is off or could not start', async () => {
    for (const reader of [null, readerOf({ 'a.pdf': order('Amazon', [['Item', 1, 100]], 0, 0) }, false)]) {
      const service = serviceOf();
      const result = await startFromReceipts(service, reader, [pdf('a.pdf'), pdf('b.pdf')], 'receipt', TODAY);
      expect(result).toMatchObject({ orders: 0, plain: 2, rows: 2 });
      const { lines } = await service.getRequest(result.requestId);
      expect(lines.map((l) => l.files.length)).toEqual([1, 1]);
      expect(lines.map((l) => l.vendor)).toEqual(['', '']);
    }
  });

  it('refuses a file of the wrong type without stopping the rest, and says which', async () => {
    const service = serviceOf();
    const reader = readerOf({ 'a.pdf': order('Amazon', [['Item', 1, 100]], 0, 0) });
    const result = await startFromReceipts(service, reader, [new File(['x'], 'notes.txt'), pdf('a.pdf')], 'receipt', TODAY);
    expect(result.rows).toBe(1);
    expect(result.notes.join(' ')).toContain('notes.txt');
  });

  it("carries the reader's own notes, with the file name", async () => {
    const service = serviceOf();
    const noted = { ...order('Amazon', [['Item', 1, 100]], 0, 0), notes: ["The rows add up to $1.00, but the receipt's subtotal is $2.00."] };
    const result = await startFromReceipts(service, readerOf({ 'a.pdf': noted }), [pdf('a.pdf')], 'receipt', TODAY);
    expect(result.notes).toEqual(["a.pdf: The rows add up to $1.00, but the receipt's subtotal is $2.00."]);
  });

  it('reports its progress file by file', async () => {
    const service = serviceOf();
    const seen: string[] = [];
    await startFromReceipts(service, readerOf({}), [pdf('a.pdf'), pdf('b.pdf')], 'receipt', TODAY, (p) => seen.push(`${p.done}/${p.total} ${p.fileName}`));
    expect(seen).toEqual(['0/2 a.pdf', '1/2 b.pdf', '2/2 ']);
  });
});
