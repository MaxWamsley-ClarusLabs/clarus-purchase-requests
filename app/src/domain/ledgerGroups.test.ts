import { ledgerRow, line } from '../testing/builders';
import { LedgerEntry, LedgerRow } from './ledger';
import {
  filterGroups,
  groupAccountPick,
  groupChanged,
  groupClassPick,
  groupFocusCounts,
  groupLedger,
  groupOpenRows,
  groupPaidText,
  groupPostProblem,
  groupState,
  groupTabCounts,
  ledgerGroupKey,
  pickText,
  sortGroups
} from './ledgerGroups';

const ACCOUNT = '6182 R&D Materials & Supplies';
const SHIPPING = '6184 Shipping/Postage';
const CLASS = '5.0 Internal R&D';

let n = 0;
/** A row of a request and vendor: items, shipping and tax are all lines. */
function row(
  request: number,
  vendor: string,
  rowNumber: number,
  cents: number | null,
  extra: Partial<Omit<LedgerRow, 'entry'>> & { entry?: Partial<LedgerEntry> } = {}
): LedgerRow {
  n += 1;
  return ledgerRow({
    line: line({ id: `r${n}`, requestId: request, rowNumber, vendor, amountCents: cents, category: 'rdMaterials', date: '2026-10-12' }),
    requestNumber: `PR-${String(request).padStart(4, '0')}`,
    ...extra
  });
}

describe('the Ledger grouped by request and vendor (P-074)', () => {
  it('makes one group for each request and vendor, with all its lines added up (items, shipping and tax)', () => {
    const rows = [
      row(24, 'Amazon', 1, 11994),
      row(24, 'Amazon', 2, 1464),
      row(24, 'Amazon', 3, 840),
      row(24, 'Newegg', 4, 3998),
      row(24, 'Newegg', 5, 280),
      row(25, 'Amazon', 1, 5000)
    ];
    const groups = groupLedger(rows);
    expect(groups.map((g) => [g.requestNumber, g.vendor, g.rows.length, g.totalCents])).toEqual([
      ['PR-0024', 'Amazon', 3, 14298],
      ['PR-0024', 'Newegg', 2, 4278],
      ['PR-0025', 'Amazon', 1, 5000]
    ]);
  });

  it('treats spellings of a vendor as one vendor, and the same vendor in two requests as two groups', () => {
    const groups = groupLedger([row(1, 'Acme Lab Supply', 1, 100), row(1, 'ACME  lab supply', 2, 200), row(2, 'Acme Lab Supply', 1, 400)]);
    expect(groups.map((g) => g.totalCents)).toEqual([300, 400]);
    expect(ledgerGroupKey(row(1, 'Acme Lab Supply', 1, 1))).not.toBe(ledgerGroupKey(row(2, 'Acme Lab Supply', 1, 1)));
  });

  it('puts a line with no vendor in a group of its own, and counts a blank amount as nothing', () => {
    const groups = groupLedger([row(1, '', 1, 500), row(1, '', 2, null), row(1, 'Acme', 3, 100)]);
    expect(groups).toHaveLength(3);
    expect(groups.map((g) => g.totalCents)).toEqual([500, 0, 100]);
  });

  it('keeps a group in row order and lists its receipt files once', () => {
    const files = [{ fileName: 'R01_invoice.pdf', url: 'https://x/R01_invoice.pdf' }];
    const groups = groupLedger([
      row(1, 'Acme', 3, 10, { receipts: files, receiptPlace: 'archive' }),
      row(1, 'Acme', 1, 20, { receipts: files, receiptPlace: 'archive' }),
      row(1, 'Acme', 2, 30, { receipts: [...files, { fileName: 'R01-2_page2.pdf', url: 'https://x/p2' }], receiptPlace: 'archive' })
    ]);
    expect(groups[0].rows.map((r) => r.line.rowNumber)).toEqual([1, 2, 3]);
    expect(groups[0].receipts.map((r) => r.fileName)).toEqual(['R01_invoice.pdf', 'R01-2_page2.pdf']);
    expect(groups[0].receiptPlace).toBe('archive');
    expect(groupLedger([row(1, 'Acme', 1, 1)])[0]).toMatchObject({ receipts: [], receiptPlace: 'none' });
  });
});

describe('what a group row shows for the account and the class', () => {
  const group = (entries: { account?: string; className?: string; posted?: boolean; category?: 'rdMaterials' | 'shipping' }[]) =>
    groupLedger(
      entries.map((e, i) => {
        const r = row(7, 'Acme', i + 1, 100, { entry: { account: e.account ?? '', className: e.className ?? '', posted: e.posted ?? false } });
        return { ...r, line: { ...r.line, category: e.category ?? 'rdMaterials' } };
      })
    )[0];

  it('shows the shared value when every open line has it', () => {
    const g = group([
      { account: ACCOUNT, className: CLASS },
      { account: ACCOUNT, className: CLASS }
    ]);
    expect(groupAccountPick(g)).toEqual({ state: 'one', value: ACCOUNT, distinct: 1, missing: 0 });
    expect(groupClassPick(g)).toMatchObject({ state: 'one', value: CLASS });
  });

  it('shows Mixed when the lines differ, counting what is chosen and what is missing', () => {
    const g = group([{ account: ACCOUNT, className: CLASS }, { account: SHIPPING }]);
    expect(pickText(groupAccountPick(g), 'account')).toBe('Mixed: 2 accounts');
    expect(pickText(groupClassPick(g), 'class')).toBe('Mixed: 1 not chosen');
    expect(pickText(groupAccountPick(group([{ account: ACCOUNT }, { account: ACCOUNT }])), 'account')).toBe('');
  });

  it("starts from each line's category account, so an item and its shipping line differ until one is chosen", () => {
    const g = group([{ category: 'rdMaterials' }, { category: 'shipping' }]);
    expect(groupAccountPick(g).state).toBe('mixed');
  });

  it('says none when nothing is chosen on any line', () => {
    const g = group([{ className: '' }, { className: '' }]);
    expect(groupClassPick(g)).toEqual({ state: 'none', value: '', distinct: 0, missing: 2 });
  });

  it('speaks only for the lines not posted yet, and for all of them once every line is posted', () => {
    const part = group([{ account: ACCOUNT, posted: true }, { account: SHIPPING }, { account: SHIPPING }]);
    expect(groupAccountPick(part)).toMatchObject({ state: 'one', value: SHIPPING });
    expect(groupOpenRows(part)).toHaveLength(2);
    const done = group([
      { account: ACCOUNT, posted: true },
      { account: SHIPPING, posted: true }
    ]);
    expect(groupAccountPick(done).state).toBe('mixed');
  });
});

describe('posting, state and warnings for a group', () => {
  it('is Posted, Part posted or Not posted by its lines', () => {
    const g = (flags: boolean[]) => groupLedger(flags.map((p, i) => row(3, 'Acme', i + 1, 1, { entry: { posted: p } })))[0];
    expect(groupState(g([false, false]))).toBe('notPosted');
    expect(groupState(g([true, false]))).toBe('partly');
    expect(groupState(g([true, true]))).toBe('posted');
  });

  it('cannot be posted while a line it would post lacks an account or a class, and names that line', () => {
    const ready = { account: ACCOUNT, className: CLASS };
    expect(groupPostProblem(groupLedger([row(4, 'Acme', 1, 1, { entry: ready }), row(4, 'Acme', 2, 1, { entry: ready })])[0])).toBe('');
    const problem = groupPostProblem(groupLedger([row(4, 'Acme', 1, 1, { entry: ready }), row(4, 'Acme', 2, 1, { entry: { account: ACCOUNT } })])[0]);
    expect(problem).toContain('PR-0004 row 2');
  });

  it('lists the lines that changed after they were posted', () => {
    const changed = row(5, 'Acme', 2, 9000, { entry: { posted: true, postedAmountCents: 8000 } });
    const g = groupLedger([row(5, 'Acme', 1, 1), changed])[0];
    expect(groupChanged(g).map((r) => r.line.rowNumber)).toEqual([2]);
  });

  it('says who pays: the company, the employee, or part of it', () => {
    const own = (paidBy: 'company' | 'employee') => row(6, 'Acme', 1, 1, { buyer: 'self', line: line({ requestId: 6, vendor: 'Acme', paidBy }) });
    expect(groupPaidText(groupLedger([row(6, 'Acme', 1, 1)])[0])).toBe('Paid by company');
    expect(groupPaidText(groupLedger([own('employee')])[0])).toBe('To reimburse');
    const mixed = groupLedger([
      own('company'),
      { ...own('employee'), line: line({ id: 'x2', requestId: 6, vendor: 'Acme', rowNumber: 2, paidBy: 'employee' }) }
    ])[0];
    expect(groupPaidText(mixed)).toBe('Part to reimburse');
  });
});

describe('showing, counting and sorting groups', () => {
  const rows = [
    row(10, 'Acme', 1, 1000, { entry: { posted: true, account: ACCOUNT, className: CLASS } }),
    row(10, 'Acme', 2, 500),
    row(10, 'Bravo', 3, 7000, { entry: { posted: true, account: ACCOUNT, className: CLASS } }),
    row(11, 'Cobalt', 1, 300),
    row(9, 'Delta', 1, 90000)
  ];
  const groups = groupLedger(rows);

  it('shows a group whole when any of its lines belongs in the tab, so a part-posted group is in both', () => {
    expect(filterGroups(groups, 'notPosted', '').map((g) => g.vendor)).toEqual(['Acme', 'Cobalt', 'Delta']);
    expect(filterGroups(groups, 'posted', '').map((g) => g.vendor)).toEqual(['Acme', 'Bravo']);
    expect(filterGroups(groups, 'all', '')).toHaveLength(4);
    expect(filterGroups(groups, 'notPosted', '')[0].rows).toHaveLength(2);
  });

  it('searches the request, vendor and lines, and narrows to what needs a class', () => {
    expect(filterGroups(groups, 'all', 'bravo').map((g) => g.vendor)).toEqual(['Bravo']);
    expect(filterGroups(groups, 'all', 'PR-0011').map((g) => g.vendor)).toEqual(['Cobalt']);
    expect(filterGroups(groups, 'notPosted', '', 'needsClass').map((g) => g.vendor)).toEqual(['Acme', 'Cobalt', 'Delta']);
    expect(groupFocusCounts(groups, 'notPosted', '').needsClass).toBe(3);
  });

  it('counts groups for the tabs and the sidebar', () => {
    expect(groupTabCounts(groups)).toEqual({ notPosted: 3, posted: 2, all: 4 });
  });

  it('sorts by request (newest first), vendor, earliest date or total, the same way every time', () => {
    expect(sortGroups(groups, 'request').map((g) => g.vendor)).toEqual(['Cobalt', 'Acme', 'Bravo', 'Delta']);
    expect(sortGroups(groups, 'vendor').map((g) => g.vendor)).toEqual(['Acme', 'Bravo', 'Cobalt', 'Delta']);
    expect(sortGroups(groups, 'amount').map((g) => g.vendor)).toEqual(['Delta', 'Bravo', 'Acme', 'Cobalt']);
    expect(sortGroups(groups, 'date').map((g) => g.vendor)).toEqual(['Cobalt', 'Acme', 'Bravo', 'Delta']);
    expect(sortGroups(groups, 'date')).toEqual(sortGroups([...groups].reverse(), 'date'));
  });
});
