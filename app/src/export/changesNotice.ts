// The email that tells the employee what the approver changed before approving (P-069).
// The app writes the text, as plain text; the flow escapes it and sends it to the request's creator (never to an
// address read from the list item), and only when a site Owner made the notice (flow/FLOW.md).

import { formatCents } from '../domain/money';
import { categoryText, isSelfApproved } from '../domain/purchaseRules';
import { PurchaseLine, PurchaseRequest, SentHeader, SentRow } from '../domain/types';
import { computeTotals } from '../domain/totals';
import { oneLine, shortPurpose } from './email';
import { SubmissionFields, emptySubmission } from './submission';

/** One row as the notice describes it: no item link (P-039), no row number (rows move up when one is deleted). */
function rowText(r: { vendor: string; description: string; category: string; quantity?: number; amountCents: number | null; date: string }): string {
  const parts = [oneLine(r.vendor) || 'no vendor', oneLine(r.description) || 'no description', oneLine(r.category) || 'no category'];
  const qty = r.quantity !== undefined && r.quantity !== 1 ? `${r.quantity} x ` : '';
  const amount = r.amountCents === null ? 'no amount' : `${qty}${formatCents(r.amountCents)}`;
  return `- ${parts.join(', ')}, ${amount}${r.date ? `, ${r.date}` : ''}`;
}

const signature = (r: { vendor: string; description: string; category: string; quantity?: number; amountCents: number | null; date: string }): string =>
  JSON.stringify([oneLine(r.vendor), oneLine(r.description), oneLine(r.category), r.quantity ?? 1, r.amountCents, r.date]);

function nowRow(l: PurchaseLine): SentRow & { date: string } {
  return {
    rowNumber: l.rowNumber,
    date: l.date,
    vendor: l.vendor,
    description: l.description,
    category: categoryText(l.category, l.categoryOther),
    quantity: l.quantity,
    amountCents: l.amountCents,
    itemLink: '',
    noLinkReason: ''
  };
}

/** The rows in `a` that are not in `b`, each row counted once (so two identical rows, one removed, show once). */
function without(a: readonly SentRow[], b: readonly SentRow[]): SentRow[] {
  const spare = new Map<string, number>();
  for (const r of b) spare.set(signature(r), (spare.get(signature(r)) ?? 0) + 1);
  return a.filter((r) => {
    const key = signature(r);
    const n = spare.get(key) ?? 0;
    if (n > 0) {
      spare.set(key, n - 1);
      return false;
    }
    return true;
  });
}

const sum = (rows: readonly { amountCents: number | null }[]): number => rows.reduce((total, r) => total + (r.amountCents ?? 0), 0);

/**
 * What the approver changed, as plain text lines, or an empty list when nothing is different from what the employee
 * sent. `sentRows` and `sentHeader` are the request as it was sent (the approval record keeps them); a request sent
 * before they were kept cannot be compared, so it gives nothing.
 */
export function describeChanges(
  sent: { rows?: readonly SentRow[]; header?: SentHeader },
  request: Pick<PurchaseRequest, 'businessPurpose' | 'department' | 'projectCode'>,
  lines: readonly PurchaseLine[]
): string[] {
  if (!sent.rows || sent.rows.length === 0 || !sent.header) return [];
  const out: string[] = [];
  const fields: [string, string, string][] = [
    ['Business purpose', sent.header.businessPurpose, request.businessPurpose],
    ['Department', sent.header.department, request.department],
    ['Project or grant code', sent.header.projectCode, request.projectCode]
  ];
  const details = fields.filter(([, was, now]) => oneLine(was) !== oneLine(now));
  if (details.length > 0) {
    out.push('Details:');
    for (const [name, was, now] of details) out.push(`- ${name}: was "${oneLine(was)}", now "${oneLine(now)}"`);
  }
  const now = [...lines].sort((a, b) => a.rowNumber - b.rowNumber).map(nowRow);
  const removed = without(sent.rows, now);
  const added = without(now, sent.rows);
  if (removed.length > 0 || added.length > 0) {
    if (details.length > 0) out.push('');
    out.push(removed.length > 0 ? 'Purchases you sent that were changed or removed:' : 'Purchases that were added:');
    for (const r of removed) out.push(rowText(r));
    if (added.length > 0) {
      if (removed.length > 0) out.push('', 'Purchases now on the request (new or changed):');
      for (const r of added) out.push(rowText(r));
    }
    out.push('', `Total of all purchases: was ${formatCents(sum(sent.rows))}, now ${formatCents(sum(now))}`);
  }
  return out;
}

export function changesNoticeSubject(businessPurpose: string, requestNo: string): string {
  return `Changes made to your purchase request: ${shortPurpose(businessPurpose)} (${requestNo})`;
}

export interface ChangesNoticeInput {
  request: PurchaseRequest;
  lines: readonly PurchaseLine[];
  approverName: string;
  approvalNote: string;
  now: string;
}

/**
 * The notice for the employee, or undefined when there is nothing to tell: nothing changed, the request was sent
 * before changes could be compared, or the approver approved their own request.
 */
export function prepareChangesNotice(input: ChangesNoticeInput): SubmissionFields | undefined {
  const { request, lines } = input;
  if (isSelfApproved(request.ownerEmail, request.approvedByEmail)) return undefined;
  const changes = describeChanges(request.approval, request, lines);
  if (changes.length === 0) return undefined;
  const summary = [
    `${oneLine(input.approverName) || 'The approver'} changed your request before approving it. It is approved with these changes.`,
    '',
    ...changes,
    ...(oneLine(input.approvalNote) ? ['', `Approver's note: ${oneLine(input.approvalNote)}`] : []),
    '',
    `Request: ${request.requestNumber}`
  ].join('\n');
  const totals = computeTotals(lines, request.buyer);
  return {
    ...emptySubmission(request, lines),
    type: 'changes',
    submissionNumber: request.approvalRounds,
    folderName: '',
    previousFolderName: '',
    submitterName: request.ownerName,
    // Shown in the app only. The flow does not read it: it emails the creator of the request (flow/FLOW.md).
    submitterEmail: request.ownerEmail,
    submittedOn: input.now,
    certificationText: '',
    receiptCount: 0,
    quoteCount: 0,
    rowsWithoutReceipt: 0,
    boughtBeforeApproval: false,
    approvedBy: input.approverName,
    approvedOn: request.approvedOn,
    emailSubject: changesNoticeSubject(request.businessPurpose, request.requestNumber),
    emailSummary: summary,
    packageFileNames: [],
    totalReimburseCents: totals.reimburseCents,
    totalCompanyCents: totals.companyCents,
    totalRequestCents: totals.requestCents
  };
}
