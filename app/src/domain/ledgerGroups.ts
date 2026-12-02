// The Ledger grouped by request and vendor (P-074). QuickBooks is posted with one entry for each vendor of a request,
// for the whole amount, so the Ledger shows one row for each request and vendor with its total (items, shipping and
// tax), and its items inside. What the bookkeeper chooses on that row is set on every item that is not posted yet.
//
// Nothing about this is stored: every line keeps its own account, class, note and Posted flag (P-054). A group is only a
// way of looking at the lines and of changing several of them together. Pure functions; no data layer.

import {
  LEDGER_FOCUS_LABELS,
  LedgerFilter,
  LedgerFocus,
  LedgerReceipt,
  LedgerRow,
  LedgerSort,
  changedSincePosted,
  effectiveAccount,
  filterLedger,
  ledgerPaidBy,
  postProblem
} from './ledger';
import { vendorKey } from './purchaseRules';

/** One request's lines for one vendor, which is one QuickBooks entry. */
export interface LedgerGroup {
  /** Stable for the same request and vendor: used to remember what is open and what is ticked. */
  key: string;
  requestId: number;
  requestNumber: string;
  vendor: string;
  /** Every line of the group, in row order, whatever the tab or search shows. */
  rows: LedgerRow[];
  /** All the lines added up: the items, the shipping and the tax. The amount that is posted in QuickBooks. */
  totalCents: number;
  postedCount: number;
  /** The receipt files of the group, each once: a vendor's receipt covers every one of its rows. */
  receipts: LedgerReceipt[];
  receiptPlace: LedgerRow['receiptPlace'];
}

/** The group a line belongs to. A line with no vendor is a group of its own, since nothing says what it goes with. */
export function ledgerGroupKey(row: Pick<LedgerRow, 'line'>): string {
  const vendor = vendorKey(row.line.vendor);
  return `${row.line.requestId}|${vendor === '' ? `line:${row.line.id}` : vendor}`;
}

/** The rows as groups, in the order the groups first appear. Give the rows in the order the page works down. */
export function groupLedger(rows: readonly LedgerRow[]): LedgerGroup[] {
  const order: string[] = [];
  const byKey = new Map<string, LedgerRow[]>();
  for (const row of rows) {
    const key = ledgerGroupKey(row);
    const list = byKey.get(key);
    if (list) list.push(row);
    else {
      byKey.set(key, [row]);
      order.push(key);
    }
  }
  return order.map((key) => {
    const members = (byKey.get(key) as LedgerRow[]).slice().sort((a, b) => a.line.rowNumber - b.line.rowNumber);
    const receipts: LedgerReceipt[] = [];
    for (const row of members) for (const r of row.receipts) if (!receipts.some((x) => x.fileName === r.fileName)) receipts.push(r);
    const withReceipt = members.find((m) => m.receipts.length > 0);
    return {
      key,
      requestId: members[0].line.requestId,
      requestNumber: members[0].requestNumber,
      vendor: members[0].line.vendor,
      rows: members,
      totalCents: members.reduce((sum, m) => sum + (m.line.amountCents ?? 0), 0),
      postedCount: members.filter((m) => m.entry.posted).length,
      receipts,
      receiptPlace: withReceipt ? withReceipt.receiptPlace : 'none'
    };
  });
}

/** The rows of a group that a choice on the group row would change: those not posted yet (a Posted line is locked, P-056). */
export function groupOpenRows(group: LedgerGroup): LedgerRow[] {
  return group.rows.filter((r) => !r.entry.posted);
}

export type GroupState = 'notPosted' | 'partly' | 'posted';

export function groupState(group: LedgerGroup): GroupState {
  return group.postedCount === 0 ? 'notPosted' : group.postedCount === group.rows.length ? 'posted' : 'partly';
}

/** What the group row shows for the account or the class: the one value every item has, or that they differ. */
export interface GroupPick {
  state: 'none' | 'one' | 'mixed';
  /** The shared value; '' unless state is "one". */
  value: string;
  /** How many different values are chosen, and how many items have none. */
  distinct: number;
  missing: number;
}

function pick(values: readonly string[]): GroupPick {
  const chosen = new Set(values.filter((v) => v !== ''));
  const missing = values.filter((v) => v === '').length;
  if (chosen.size === 0) return { state: 'none', value: '', distinct: 0, missing };
  if (chosen.size === 1 && missing === 0) return { state: 'one', value: [...chosen][0], distinct: 1, missing: 0 };
  return { state: 'mixed', value: '', distinct: chosen.size, missing };
}

/** The rows a group row speaks for: the open ones, or every row when all are posted. */
function speakingFor(group: LedgerGroup): LedgerRow[] {
  const open = groupOpenRows(group);
  return open.length > 0 ? open : group.rows;
}

export function groupAccountPick(group: LedgerGroup): GroupPick {
  return pick(speakingFor(group).map((r) => effectiveAccount(r)));
}

export function groupClassPick(group: LedgerGroup): GroupPick {
  return pick(speakingFor(group).map((r) => r.entry.className));
}

/** "Mixed: 2 accounts", or "Mixed: 1 not chosen", for the box on a group row. */
export function pickText(p: GroupPick, noun: 'account' | 'class'): string {
  if (p.state !== 'mixed') return '';
  const plural = noun === 'account' ? 'accounts' : 'classes';
  if (p.distinct >= 2) return `Mixed: ${p.distinct} ${plural}`;
  return `Mixed: ${p.missing} not chosen`;
}

/** Why a group cannot be marked Posted, or '' when every open line can be: the first line that is missing something. */
export function groupPostProblem(group: LedgerGroup): string {
  for (const row of groupOpenRows(group)) {
    const problem = postProblem(row);
    if (problem !== '') return problem;
  }
  return '';
}

/** Whether any line of the group changed after it was posted (P-060). */
export function groupChanged(group: LedgerGroup): LedgerRow[] {
  return group.rows.filter((r) => changedSincePosted(r) !== null);
}

/** "Paid by company", "To reimburse", or that some of it is to be reimbursed. */
export function groupPaidText(group: LedgerGroup): string {
  const paid = group.rows.map((r) => ledgerPaidBy(r));
  if (paid.some((p) => p === undefined)) return '';
  const reimbursable = paid.filter((p) => p && p.reimbursable).length;
  if (reimbursable === 0) return `Paid by ${(paid[0] as { label: string }).label.toLowerCase()}`;
  if (reimbursable === paid.length) return 'To reimburse';
  return 'Part to reimburse';
}

/**
 * The groups that have at least one line the tab, the narrower look and the search show. A group is always shown whole,
 * so its total is the total of the entry and a part-posted group shows which lines are posted.
 */
export function filterGroups(groups: readonly LedgerGroup[], filter: LedgerFilter, search: string, focus: LedgerFocus = 'any'): LedgerGroup[] {
  const all = groups.flatMap((g) => g.rows);
  const matching = new Set(filterLedger(all, filter, search, focus).map((r) => r.line.id));
  return groups.filter((g) => g.rows.some((r) => matching.has(r.line.id)));
}

/** How many groups each narrower look would show in this tab, for the labels. */
export function groupFocusCounts(groups: readonly LedgerGroup[], filter: LedgerFilter, search: string): Record<LedgerFocus, number> {
  const counts = {} as Record<LedgerFocus, number>;
  for (const focus of Object.keys(LEDGER_FOCUS_LABELS) as LedgerFocus[]) counts[focus] = filterGroups(groups, filter, search, focus).length;
  return counts;
}

/** The tab counts: a part-posted group is in Not posted and in Posted, because it has lines of both. */
export function groupTabCounts(groups: readonly LedgerGroup[]): { notPosted: number; posted: number; all: number } {
  return {
    notPosted: groups.filter((g) => g.postedCount < g.rows.length).length,
    posted: groups.filter((g) => g.postedCount > 0).length,
    all: groups.length
  };
}

/** The groups in the order chosen; ties keep the order given, so the result is always the same for the same groups. */
export function sortGroups(groups: readonly LedgerGroup[], sort: LedgerSort): LedgerGroup[] {
  const key = (g: LedgerGroup): string | number => {
    switch (sort) {
      case 'request':
        return 0;
      case 'vendor':
        return g.vendor.trim().toLowerCase();
      case 'date':
        return g.rows.map((r) => r.line.date).sort()[0] ?? '';
      case 'amount':
        return -g.totalCents;
    }
  };
  const newestFirst = (a: LedgerGroup, b: LedgerGroup): number => {
    if (a.requestNumber !== b.requestNumber) return b.requestNumber.localeCompare(a.requestNumber);
    return a.rows[0].line.rowNumber - b.rows[0].line.rowNumber;
  };
  return groups
    .slice()
    .sort(newestFirst)
    .map((group, position) => ({ group, position }))
    .sort((a, b) => {
      const x = key(a.group);
      const y = key(b.group);
      if (x < y) return -1;
      if (x > y) return 1;
      return a.position - b.position;
    })
    .map(({ group }) => group);
}
