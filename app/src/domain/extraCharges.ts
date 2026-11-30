// Shipping and sales tax while the approver buys (P-048). Two optional boxes per vendor in the
// Vendor totals card keep one ordinary row for each, so every extra charge is still a row with
// its own category, and the CSV and the QuickBooks entries stay one line per account.
//
// A row made by a box carries a `rowKind` ('shipping' or 'tax'), which is how the box finds it
// again. The kind is only a label for the boxes: it changes no total, rule or file.

import { vendorKey } from './purchaseRules';
import { LineChanges } from '../data/PurchaseDataService';
import { CategoryId, IsoDate, PurchaseLine, RowKind } from './types';

export type ExtraKind = Exclude<RowKind, ''>;

export const EXTRA_KINDS: readonly ExtraKind[] = ['shipping', 'tax'];

/** What the row made by each box says it is. */
export const EXTRA_DESCRIPTION: Record<ExtraKind, string> = { shipping: 'Shipping', tax: 'Sales tax' };

/** The category of a shipping row. */
export const SHIPPING_CATEGORY: CategoryId = 'shipping';

/** The category of a tax row (P-067): 6235 Business Taxes, whatever the vendor's purchases are. */
export const TAX_CATEGORY: CategoryId = 'taxes';

/** A stored row kind as one of the known kinds; anything else is an ordinary row. */
export function normalizeRowKind(value: unknown): RowKind {
  return value === 'shipping' || value === 'tax' ? value : '';
}

/** A vendor's rows in row order. A row with no vendor has no vendor group to belong to. */
function vendorRowsOf(lines: readonly PurchaseLine[], key: string): PurchaseLine[] {
  if (key === '') return [];
  return lines.filter((l) => vendorKey(l.vendor) === key).sort((a, b) => a.rowNumber - b.rowNumber);
}

/** The shipping or tax a vendor has now: the rows the box keeps, and their total (null when there are none). */
export function extraChargeOf(lines: readonly PurchaseLine[], key: string, kind: ExtraKind): { cents: number | null; lineIds: string[] } {
  const rows = vendorRowsOf(lines, key).filter((l) => l.rowKind === kind);
  if (rows.length === 0) return { cents: null, lineIds: [] };
  return { cents: rows.reduce((sum, l) => sum + Math.max(0, l.amountCents ?? 0), 0), lineIds: rows.map((l) => l.id) };
}

export interface ExtraPlan {
  /** Rows to delete: the box was emptied, or more than one row had been kept. */
  remove: string[];
  /** The row to change, when one exists already. */
  update?: { lineId: string; changes: LineChanges };
  /** The fields of the row to make, when none exists. */
  create?: LineChanges;
}

/**
 * What typing `cents` into a vendor's shipping or tax box changes. An empty or zero box removes the
 * row. A box with an amount changes the row it keeps, or makes one that copies the vendor and the date
 * of its first purchase, with the shipping category, or for tax the Business Taxes category. The vendor's receipt covers the new row (P-049), whenever it is attached. The person
 * buying can still change that row.
 */
export function planExtraCharge(lines: readonly PurchaseLine[], key: string, kind: ExtraKind, cents: number | null, today: IsoDate): ExtraPlan {
  const rows = vendorRowsOf(lines, key);
  const existing = rows.filter((l) => l.rowKind === kind);
  if (cents === null || cents <= 0) return { remove: existing.map((l) => l.id) };
  if (existing.length > 0) {
    return { remove: existing.slice(1).map((l) => l.id), update: { lineId: existing[0].id, changes: { amountCents: cents } } };
  }
  const items = rows.filter((l) => l.rowKind === '');
  // A vendor with no purchase row has nothing to copy: the box then makes nothing.
  if (items.length === 0) return { remove: [] };
  return {
    remove: [],
    create: {
      vendor: items[0].vendor,
      description: EXTRA_DESCRIPTION[kind],
      category: kind === 'shipping' ? SHIPPING_CATEGORY : TAX_CATEGORY,
      date: items.find((l) => l.date)?.date ?? today,
      quantity: 1,
      amountCents: cents,
      paidBy: 'company',
      itemLink: '',
      rowKind: kind
    }
  };
}
