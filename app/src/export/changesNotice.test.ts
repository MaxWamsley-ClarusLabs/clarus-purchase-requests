import { describeChanges, prepareChangesNotice, changesNoticeSubject } from './changesNotice';
import { sentRowsOf } from '../domain/purchaseRules';
import { line, request } from '../testing/builders';

const sentLines = [
  line({ id: 'a', rowNumber: 1, vendor: 'Acme Lab Supply', description: 'Buffer', amountCents: 100000 }),
  line({ id: 'b', rowNumber: 2, vendor: 'Northwind', description: 'Paper', amountCents: 8645 })
];
const base = request({ buyer: 'approver', approvedByEmail: 'max@example.com', approvedBy: 'Max Wamsley', approvalRounds: 1 });
const sentHeader = { businessPurpose: base.businessPurpose, department: base.department, projectCode: base.projectCode };
const baseline = { ...base.approval, rows: sentRowsOf(sentLines), header: sentHeader };

describe('describeChanges (P-069)', () => {
  it('says nothing when nothing changed, or when there is nothing to compare with', () => {
    expect(describeChanges(baseline, base, sentLines)).toEqual([]);
    expect(describeChanges({}, base, sentLines)).toEqual([]);
    expect(describeChanges({ rows: [], header: sentHeader }, base, sentLines)).toEqual([]);
  });

  it('lists a changed detail, a changed row and the total', () => {
    const changed = [{ ...sentLines[0], vendor: 'Bravo Lab Supply', amountCents: 90000 }, sentLines[1]];
    const out = describeChanges(baseline, { ...base, department: 'Chemistry' }, changed).join('\n');
    expect(out).toContain('Department: was');
    expect(out).toContain('now "Chemistry"');
    expect(out).toContain('Acme Lab Supply');
    expect(out).toContain('Bravo Lab Supply');
    expect(out).toContain('Total of all purchases: was $1,086.45, now $986.45');
    // The row that did not change is not listed.
    expect(out).not.toContain('Northwind');
  });

  it('lists a row that was added, and a row that was removed', () => {
    const added = [...sentLines, line({ id: 'c', rowNumber: 3, vendor: 'Cobalt Biosupply', amountCents: 60000 })];
    expect(describeChanges(baseline, base, added).join('\n')).toContain('Purchases that were added:');
    const removed = describeChanges(baseline, base, [sentLines[0]]).join('\n');
    expect(removed).toContain('changed or removed');
    expect(removed).toContain('Northwind');
  });

  it('does not count a row moving up, because rows are matched by what they say and not by number', () => {
    const renumbered = [{ ...sentLines[1], rowNumber: 1 }];
    const out = describeChanges({ ...baseline, rows: baseline.rows?.slice(1) }, base, renumbered);
    expect(out).toEqual([]);
  });
});

describe('prepareChangesNotice (P-069)', () => {
  const input = {
    request: { ...base, approval: baseline },
    lines: [{ ...sentLines[0], amountCents: 90000 }, sentLines[1]],
    approverName: 'Max Wamsley',
    approvalNote: 'Better price.',
    now: '2026-10-16 10:00'
  };

  it('writes a plain text notice of type changes, addressed by the app to the employee', () => {
    const notice = prepareChangesNotice(input);
    expect(notice).toBeDefined();
    expect(notice?.type).toBe('changes');
    expect(notice?.emailSubject).toBe(changesNoticeSubject(base.businessPurpose, base.requestNumber));
    expect(notice?.emailSummary).toContain('Max Wamsley changed your request before approving it.');
    expect(notice?.emailSummary).toContain("Approver's note: Better price.");
    expect(notice?.emailSummary).not.toMatch(/<[a-z]/i);
    expect(notice?.packageFileNames).toEqual([]);
  });

  it('is not made when nothing changed, or when the approver approved their own request', () => {
    expect(prepareChangesNotice({ ...input, lines: sentLines })).toBeUndefined();
    expect(prepareChangesNotice({ ...input, request: { ...input.request, ownerEmail: 'max@example.com' } })).toBeUndefined();
  });
});
