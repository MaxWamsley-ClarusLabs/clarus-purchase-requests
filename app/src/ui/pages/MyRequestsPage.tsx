import * as React from 'react';
import { formatCents } from '../../domain/money';
import { isDeletable, isEditable, requestStatusDisplay } from '../../domain/statuses';
import { PurchaseRequest } from '../../domain/types';
import { useApp } from '../AppContext';
import { useMountedRef } from '../hooks';
import { Badge, Card, DateTime, Dialog, HeaderCard, Tag, openRowProps } from '../components/common';
import { Icon } from '../components/Icon';
import { StartFromReceiptDialog } from '../components/StartFromReceiptDialog';

/** Who sent a request back, from the step the return came at (docs/DATA_MODEL.md). */
function returnedBy(request: PurchaseRequest): string {
  return request.returnStage === 'approval' ? 'the approver' : request.returnStage === 'processing' ? 'the administrator' : 'the approver or administrator';
}

export function MyRequestsPage(): React.ReactElement {
  const app = useApp();
  const [requests, setRequests] = React.useState<PurchaseRequest[] | null>(null);
  const [creating, setCreating] = React.useState(false);
  // The request whose Delete was chosen, waiting for the confirmation (P-062).
  const [deleting, setDeleting] = React.useState<PurchaseRequest | null>(null);
  const [removing, setRemoving] = React.useState(false);
  // "Start from a receipt" (P-066).
  const [starting, setStarting] = React.useState(false);
  const mounted = useMountedRef();

  React.useEffect(() => {
    app.service
      .listMyRequests()
      .then((mine) => {
        if (mounted.current) setRequests(mine);
      })
      .catch(app.reportError);
  }, [app.service]);

  const create = async (): Promise<void> => {
    setCreating(true);
    try {
      const request = await app.service.createRequest();
      app.navigate({ name: 'request', requestId: request.id, step: 'details' });
    } catch (e) {
      if (mounted.current) setCreating(false);
      app.reportError(e);
    }
  };

  const deleteOne = async (r: PurchaseRequest): Promise<void> => {
    setRemoving(true);
    try {
      await app.service.deleteRequest(r.id);
      if (!mounted.current) return;
      setRequests((all) => (all ? all.filter((x) => x.id !== r.id) : all));
      setDeleting(null);
      app.toast(`${r.requestNumber} deleted.`);
    } catch (e) {
      if (mounted.current) setDeleting(null);
      app.reportError(e);
    } finally {
      if (mounted.current) setRemoving(false);
    }
  };

  // A request still being worked on opens at its purchases (or its details, if it has no business purpose yet); a sent one opens at Review.
  const open = (r: PurchaseRequest) =>
    app.navigate({ name: 'request', requestId: r.id, step: isEditable(r.status, r.buyer) ? (r.businessPurpose.trim() ? 'purchases' : 'details') : 'review' });
  const returned = (requests ?? []).filter((r) => r.status === 'Returned');
  // Approved: the employee buys these themselves; the approver buys the rest (P-037).
  const approved = (requests ?? []).filter((r) => r.status === 'Approved' && r.buyer === 'self');
  const approvedForApprover = (requests ?? []).filter((r) => r.status === 'Approved' && r.buyer === 'approver');

  return (
    <>
      <HeaderCard
        title="My requests"
        subtitle="One request per business purpose. Drafts save automatically."
        actions={
          <>
            <button className="ctx-btn ctx-btn-secondary" onClick={app.openInstructions}>
              <Icon name="book" size={16} />
              Instructions
            </button>
            <button className="ctx-btn ctx-btn-secondary" onClick={() => setStarting(true)} disabled={creating}>
              <Icon name="upload" size={16} />
              Start from a receipt
            </button>
            <button className="ctx-btn ctx-btn-primary" onClick={create} disabled={creating}>
              <Icon name="plus" size={16} />
              New request
            </button>
          </>
        }
      />
      {returned.map((r) => (
        <div key={r.id} className="ctx-banner amber">
          <Icon name="undo" />
          <div style={{ flex: 1 }}>
            <strong>
              {r.requestNumber} {r.businessPurpose} was returned to you by {returnedBy(r)}.
            </strong>{' '}
            {r.returnNote}
          </div>
          <button className="ctx-btn ctx-btn-secondary ctx-btn-small" aria-label={`Correct ${r.requestNumber}`} onClick={() => open(r)}>
            Correct it
          </button>
        </div>
      ))}
      {approved.map((r) => (
        <div key={r.id} className="ctx-banner green">
          <Icon name="check" />
          <div style={{ flex: 1 }}>
            <strong>
              {r.requestNumber} {r.businessPurpose} is approved.
            </strong>{' '}
            Buy, attach your receipts and submit it.
          </div>
          <button className="ctx-btn ctx-btn-secondary ctx-btn-small" aria-label={`Open ${r.requestNumber}`} onClick={() => open(r)}>
            Open
          </button>
        </div>
      ))}
      {approvedForApprover.map((r) => (
        <div key={r.id} className="ctx-banner green">
          <Icon name="check" />
          <div style={{ flex: 1 }}>
            <strong>
              {r.requestNumber} {r.businessPurpose} is approved.
            </strong>{' '}
            {r.approvedBy ? `${r.approvedBy} buys it.` : 'The approver buys it.'}
            {r.approvalNote.trim() ? ` Note: ${r.approvalNote.trim()}` : ''}
          </div>
          <button className="ctx-btn ctx-btn-secondary ctx-btn-small" aria-label={`Open ${r.requestNumber}`} onClick={() => open(r)}>
            Open
          </button>
        </div>
      ))}
      <Card title="Requests">
        {requests === null ? (
          <div className="ctx-empty">Loading</div>
        ) : requests.length === 0 ? (
          <div className="ctx-empty">
            <Icon name="list" size={28} />
            <h3>No requests yet</h3>
            Click New request to start your first purchase request.
          </div>
        ) : (
          <div className="ctx-table-wrap">
            <table className="ctx-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Business purpose</th>
                  <th>Status</th>
                  <th className="num">To reimburse</th>
                  <th className="num">Request total</th>
                  <th>Last change</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const s = requestStatusDisplay(r.status, r.buyer);
                  return (
                    <tr key={r.id} {...openRowProps(`Open ${r.requestNumber}`, () => open(r))}>
                      <td className="ctx-strong nowrap">{r.requestNumber}</td>
                      <td>{r.businessPurpose.trim() || <span className="ctx-muted">Untitled draft</span>}</td>
                      <td>
                        <Badge tone={s.tone}>{s.label}</Badge>
                        {r.boughtBeforeApproval ? (
                          <>
                            {' '}
                            <Tag>Bought before approval</Tag>
                          </>
                        ) : null}
                      </td>
                      <td className="num">{formatCents(r.totalReimburseCents)}</td>
                      <td className="num">{formatCents(r.totalRequestCents)}</td>
                      <td className="ctx-muted">
                        <DateTime value={r.lastChanged} />
                      </td>
                      <td className="nowrap">
                        {isDeletable(r.status, r.submissionCount) ? (
                          <button
                            className="ctx-btn ctx-btn-ghost ctx-btn-small ctx-row-delete"
                            aria-label={`Delete ${r.requestNumber}`}
                            onClick={(e) => {
                              // The row itself opens the request; this button must not.
                              e.stopPropagation();
                              setDeleting(r);
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <Icon name="trash" size={15} />
                            Delete
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {deleting ? (
        <Dialog
          title={`Delete ${deleting.requestNumber}?`}
          onClose={() => (removing ? undefined : setDeleting(null))}
          actions={
            <>
              <button className="ctx-btn ctx-btn-secondary" onClick={() => setDeleting(null)} disabled={removing}>
                Cancel
              </button>
              <button className="ctx-btn ctx-btn-danger" onClick={() => deleteOne(deleting)} disabled={removing}>
                {deleting.status === 'Draft' ? 'Delete draft' : 'Delete request'}
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            {deleting.businessPurpose.trim() ? `"${deleting.businessPurpose.trim()}" and its files` : 'This draft and its files'} will be deleted.
            {deleting.status === 'Awaiting approval' ? ' The approver may already have been emailed about it.' : ''}
            {deleting.status === 'Approved' ? ' It is already approved.' : ''} It cannot be restored from this app; an Owner can restore it from the site&apos;s
            recycle bin.
          </p>
        </Dialog>
      ) : null}
      {starting ? <StartFromReceiptDialog onClose={() => setStarting(false)} /> : null}
    </>
  );
}
