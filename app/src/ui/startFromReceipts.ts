// "Start from a receipt" (P-066): makes a new draft request from one or more receipt or order files. Each online
// order page is read into its items (a row for each, with date, vendor, quantity and total marked Suggested),
// the order's shipping and tax go into the vendor's Shipping and Tax boxes (extraCharges.ts), and the file is
// attached to the vendor's first row. Anything else is added the way the drop box adds it: one row with the file,
// with the vendor, date and total read where the reader can. Nothing is sent or confirmed; the employee checks it.
//
// This only uses the data service's ordinary methods, so nothing stored changes shape.

import { knownVendorName } from '../domain/defaults';
import { ExtraKind, planExtraCharge } from '../domain/extraCharges';
import { messages } from '../domain/messages';
import { vendorKey } from '../domain/purchaseRules';
import { QUANTITY_MAX } from '../domain/quantity';
import { checkReceiptFile } from '../domain/receipts';
import { readingChanges, vendorMemoryChanges } from '../domain/suggestions';
import { FileKind, IsoDate, PurchaseLine, SuggestedField } from '../domain/types';
import { LineChanges, PurchaseDataService } from '../data/PurchaseDataService';
import { ReceiptReader } from '../reading/ReceiptReader';

export interface StartProgress {
  done: number;
  total: number;
  fileName: string;
}

export interface StartResult {
  requestId: number;
  requestNumber: string;
  /** Files read as an order page, and files added as a single row. */
  orders: number;
  plain: number;
  rows: number;
  /** What to check, one sentence each, each starting with the file it is about. */
  notes: string[];
}

function refusal(name: string, reason: 'type' | 'size' | 'empty'): string {
  return reason === 'type' ? messages.fileWrongType(name) : reason === 'size' ? messages.fileTooLarge(name) : messages.fileEmpty(name);
}

interface VendorTotals {
  vendor: string;
  shippingCents: number;
  taxCents: number;
}

export async function startFromReceipts(
  service: PurchaseDataService,
  reader: ReceiptReader | null,
  files: readonly File[],
  kind: FileKind,
  today: IsoDate,
  onProgress: (progress: StartProgress) => void = () => undefined
): Promise<StartResult> {
  const request = await service.createRequest();
  const history: PurchaseLine[] = (await service.getOwnerOtherLines(request.id)).map((o) => o.line);
  const notes: string[] = [];
  const charges = new Map<string, VendorTotals>();
  const firstRow = new Map<string, PurchaseLine>();
  let orders = 0;
  let plain = 0;

  for (let n = 0; n < files.length; n++) {
    const file = files[n];
    onProgress({ done: n, total: files.length, fileName: file.name });
    const check = checkReceiptFile(file.name, file.size);
    if (!check.ok) {
      notes.push(refusal(file.name, check.reason));
      continue;
    }
    const order = reader && reader.available ? await reader.readOrder(file, file.name) : null;
    if (order && order.items.length > 0) {
      orders += 1;
      const vendor = knownVendorName(order.vendor, history) ?? order.vendor;
      const key = vendorKey(vendor);
      for (const item of order.items) {
        const line = await service.addEmptyLine(request.id);
        const date = item.date && item.date <= today ? item.date : '';
        const marks: SuggestedField[] = ['vendor'];
        if (date) marks.unshift('date');
        if (item.totalCents !== null) marks.push('amount');
        const changes: LineChanges = {
          vendor,
          description: item.description,
          quantity: Math.min(Math.max(1, item.quantity), QUANTITY_MAX),
          date,
          amountCents: item.totalCents,
          suggested: marks
        };
        const memory = vendorMemoryChanges(
          vendor,
          { date, vendor, category: '', amountCents: item.totalCents, paidBy: '', sameReceiptAsRow: null, suggested: marks },
          history,
          { paidByChosen: true, vendorSuggested: true }
        );
        const saved = await service.updateLine(line.id, { ...changes, ...memory });
        if (!firstRow.has(key)) firstRow.set(key, saved);
      }
      // The file goes on the vendor's first row; the vendor's other rows share it (P-049).
      const holder = firstRow.get(key);
      if (holder) {
        try {
          await service.addFileToLine(holder.id, file, kind);
        } catch {
          notes.push(`${file.name}: the file could not be attached. Attach it to the first ${vendor} row.`);
        }
      }
      const totals = charges.get(key) ?? { vendor, shippingCents: 0, taxCents: 0 };
      totals.shippingCents += order.shippingCents ?? 0;
      totals.taxCents += order.taxCents ?? 0;
      charges.set(key, totals);
      for (const note of order.notes) notes.push(`${file.name}: ${note}`);
    } else {
      plain += 1;
      const [row] = await service.addLinesFromFiles(request.id, [file], kind);
      notes.push(`${file.name}: not read as an online order, so it is one row with the file attached. Fill in the row.`);
      if (row && reader && reader.available && kind === 'receipt') {
        const guess = await reader.read(file, file.name);
        const changes = guess ? readingChanges(row, guess, history, today, true) : null;
        if (changes) await service.updateLine(row.id, changes);
      }
    }
  }

  // Shipping and tax: one row each for a vendor, however many files it came from (extraCharges.ts).
  for (const [key, totals] of charges) {
    for (const [extra, cents] of [
      ['shipping', totals.shippingCents],
      ['tax', totals.taxCents]
    ] as [ExtraKind, number][]) {
      if (cents <= 0) continue;
      const { lines } = await service.getRequest(request.id);
      const plan = planExtraCharge(lines, key, extra, cents, today);
      if (plan.create) {
        const line = await service.addEmptyLine(request.id);
        await service.updateLine(line.id, plan.create);
      }
    }
  }

  onProgress({ done: files.length, total: files.length, fileName: '' });
  const finished = await service.getRequest(request.id);
  return { requestId: request.id, requestNumber: request.requestNumber, orders, plain, rows: finished.lines.length, notes };
}
