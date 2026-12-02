import * as React from 'react';
import { LedgerEntryChanges, LedgerRow, changedSincePosted, effectiveAccount, lineLabel, needsAdministrator, postProblem } from '../../../domain/ledger';
import {
  LedgerGroup,
  groupAccountPick,
  groupChanged,
  groupClassPick,
  groupOpenRows,
  groupPaidText,
  groupPostProblem,
  groupState,
  pickText
} from '../../../domain/ledgerGroups';
import { accountLayers, buildHistory, classLayers } from '../../../domain/ledgerSuggestions';
import { formatCents } from '../../../domain/money';
import { Badge, Tag } from '../../components/common';
import { Combobox } from '../../components/Combobox';

type History = ReturnType<typeof buildHistory>;

/** A one-line note on a line (P-060). Saved when the box is left or Enter is pressed, and allowed on a Posted line too. */
export function NoteBox(props: { label: string; value: string; disabled: boolean; max: number; onSave: (text: string) => void }): React.ReactElement {
  const [text, setText] = React.useState(props.value);
  React.useEffect(() => setText(props.value), [props.value]);
  const save = () => {
    if (text !== props.value) props.onSave(text);
  };
  return (
    <input
      className="ctx-cell ctx-ledger-note"
      aria-label={props.label}
      placeholder="Add a note"
      maxLength={props.max}
      value={text}
      disabled={props.disabled}
      title={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
    />
  );
}

/** What a line is, in words: its description, quantity, and a tag for shipping, tax or a decision still to make. */
function WhatIs(props: { row: LedgerRow }): React.ReactElement {
  const { row } = props;
  return (
    <>
      {row.line.description}
      {row.line.quantity > 1 ? <span className="ctx-muted"> (quantity {row.line.quantity})</span> : null}
      {row.line.rowKind !== '' ? (
        <>
          {' '}
          <Tag tone="lavender">{row.line.rowKind === 'shipping' ? 'Shipping' : 'Tax'}</Tag>
        </>
      ) : null}
      {needsAdministrator(row) ? (
        <>
          {' '}
          <Tag tone="amber" title="The account depends on a decision the administrator makes, and it is not confirmed yet (Equipment or Other).">
            Administrator decides
          </Tag>
        </>
      ) : null}
    </>
  );
}

/** "Changed since posted: was $80.00, now $90.00" for one line, or nothing. */
function ChangedNote(props: { row: LedgerRow }): React.ReactElement | null {
  const since = changedSincePosted(props.row);
  if (!since) return null;
  return (
    <div
      className="ctx-ledger-changed"
      title="The line was changed after it was posted. Check QuickBooks, then set it back to Not posted and post it again, or add a note."
    >
      Changed since posted: was {formatCents(since.wasCents)}, now {since.nowCents === null ? 'blank' : formatCents(since.nowCents)}
    </div>
  );
}

function ReceiptCell(props: { group: LedgerGroup }): React.ReactElement {
  const { group } = props;
  const reason = group.rows.map((r) => r.line.noReceiptReason).find((t) => t !== '') ?? '';
  return (
    <td className="ctx-ledger-receipt">
      {group.receipts.length === 0 ? (
        <span className="ctx-muted">{reason ? `No receipt: ${reason}` : 'No receipt'}</span>
      ) : (
        group.receipts.map((r) => (
          <div key={r.fileName}>
            {r.url ? (
              <a href={r.url} target="_blank" rel="noopener noreferrer" title={`Open ${r.fileName}`}>
                {r.fileName}
              </a>
            ) : (
              <span title="The link is not ready yet. The flow adds it when it has copied the receipts.">{r.fileName}</span>
            )}
          </div>
        ))
      )}
      {group.receiptPlace === 'request folder' ? (
        <div className="ctx-hint" title="This request was packaged before the receipt archive existed. The link stops working if the request folder is filed.">
          request folder
        </div>
      ) : null}
    </td>
  );
}

export interface LedgerGroupRowsProps {
  group: LedgerGroup;
  open: boolean;
  selected: boolean;
  /** The line IDs being saved now. */
  busy: ReadonlySet<string>;
  history: History;
  canOpenRequests: boolean;
  noteMax: number;
  onToggleOpen: () => void;
  onToggleSelected: () => void;
  /** An account or a class chosen on the group row: set on every line that is not posted yet (P-074). */
  onGroupChange: (group: LedgerGroup, changes: LedgerEntryChanges) => void;
  /** A change to one line: its own account or class, or its note. */
  onRowChange: (row: LedgerRow, changes: LedgerEntryChanges) => void;
}

/**
 * One request and vendor in the Ledger (P-074): a row with the total of everything on that entry, the receipt, and the
 * account and class for all of it, and, when it is opened, one row for each line. A group of one line is a single row.
 */
export function LedgerGroupRows(props: LedgerGroupRowsProps): React.ReactElement {
  const { group, open, history } = props;
  const single = group.rows.length === 1;
  const first = group.rows[0];
  const openRows = groupOpenRows(group);
  const groupBusy = group.rows.some((r) => props.busy.has(r.line.id));
  const locked = openRows.length === 0 || groupBusy;
  const state = groupState(group);
  const problem = groupPostProblem(group);
  const account = groupAccountPick(group);
  const klass = groupClassPick(group);
  const basis = (openRows[0] ?? first).line;
  const name = single ? lineLabel(first) : `${group.requestNumber} ${group.vendor}`;
  const changedLines = groupChanged(group);
  const paid = groupPaidText(group);
  const posted = group.rows.find((r) => r.entry.posted);
  const needsClass = openRows.some((r) => r.entry.className === '');

  return (
    <>
      <tr className={`ctx-ledger-group ${state === 'posted' ? 'ctx-ledger-done' : ''}`}>
        <td>
          <input type="checkbox" aria-label={`Select ${name}`} checked={props.selected} onChange={props.onToggleSelected} />
        </td>
        <td className="nowrap">
          {state === 'posted' ? <Badge tone="green">Posted</Badge> : <Badge tone="amber">{state === 'partly' ? 'Part posted' : 'Not posted'}</Badge>}
          {state === 'posted' && posted ? (
            <div className="ctx-hint" title={`Posted by ${posted.entry.postedBy} on ${posted.entry.postedOn}`}>
              {posted.entry.postedBy}, {posted.entry.postedOn.slice(0, 10)}
            </div>
          ) : null}
          {state === 'partly' ? (
            <div className="ctx-hint">
              {group.postedCount} of {group.rows.length} posted
            </div>
          ) : null}
          {state !== 'posted' && problem ? <div className="ctx-hint">{needsClass ? 'Needs a class' : 'Needs an account'}</div> : null}
          {single ? (
            <ChangedNote row={first} />
          ) : changedLines.length > 0 ? (
            <div className="ctx-ledger-changed" title="Open the items to see which line changed after it was posted.">
              Changed since posted: {changedLines.length} {changedLines.length === 1 ? 'line' : 'lines'}
            </div>
          ) : null}
        </td>
        <td className="ctx-strong nowrap">
          {single ? null : (
            <button
              type="button"
              className="ctx-ledger-chev"
              aria-expanded={open}
              aria-label={`${open ? 'Hide' : 'Show'} the ${group.rows.length} items of ${group.requestNumber}, ${group.vendor}`}
              title={open ? 'Hide the items' : 'Show the items'}
              onClick={props.onToggleOpen}
            >
              <span aria-hidden="true">{open ? '▾' : '▸'}</span>
            </button>
          )}
          {props.canOpenRequests ? (
            <a href={`#/admin/request/${group.requestId}`} title={`Open ${group.requestNumber}`}>
              {group.requestNumber}
            </a>
          ) : (
            group.requestNumber
          )}
          {single ? (
            <div className="ctx-hint">
              row {first.line.rowNumber}, {first.line.date}
            </div>
          ) : null}
        </td>
        <td>
          <span className="ctx-strong">{group.vendor}</span>
          {single ? (
            <>
              <div>
                <WhatIs row={first} />
              </div>
              <NoteBox
                label={`${lineLabel(first)} note`}
                value={first.entry.note}
                disabled={props.busy.has(first.line.id)}
                max={props.noteMax}
                onSave={(text) => props.onRowChange(first, { note: text })}
              />
            </>
          ) : (
            <div className="ctx-hint">{group.rows.length} items</div>
          )}
        </td>
        <td className="num nowrap">
          <span className="ctx-ledger-total">{formatCents(group.totalCents)}</span>
          {paid ? <div className="ctx-hint">{paid}</div> : null}
        </td>
        <ReceiptCell group={group} />
        <td>
          <Combobox
            label={`${name} account`}
            value={account.state === 'one' ? account.value : ''}
            disabled={locked}
            allowClear={openRows.some((r) => r.entry.account !== '')}
            invalid={openRows.length > 0 && account.state === 'none'}
            placeholder={account.state === 'mixed' ? pickText(account, 'account') : 'Choose an account'}
            getLayers={() => accountLayers(basis, history)}
            onChoose={(text) => props.onGroupChange(group, { account: text })}
          />
        </td>
        <td>
          <Combobox
            label={`${name} class`}
            value={klass.state === 'one' ? klass.value : ''}
            disabled={locked}
            invalid={openRows.length > 0 && (klass.state === 'none' || (klass.state === 'mixed' && klass.missing > 0))}
            placeholder={klass.state === 'mixed' ? pickText(klass, 'class') : 'Choose a class'}
            getLayers={() => classLayers(basis, history)}
            onChoose={(text) => props.onGroupChange(group, { className: text })}
          />
        </td>
      </tr>
      {single || !open
        ? null
        : group.rows.map((row) => {
            const label = lineLabel(row);
            const rowLocked = row.entry.posted || props.busy.has(row.line.id);
            const rowProblem = row.entry.posted ? '' : postProblem(row);
            return (
              <tr key={row.line.id} className={`ctx-ledger-item ${row.entry.posted ? 'ctx-ledger-done' : ''}`}>
                <td />
                <td className="nowrap">
                  {row.entry.posted ? (
                    <span className="ctx-hint">Posted</span>
                  ) : (
                    <span className="ctx-hint">{rowProblem ? (row.entry.className === '' ? 'Needs a class' : 'Needs an account') : 'Not posted'}</span>
                  )}
                  <ChangedNote row={row} />
                </td>
                <td className="nowrap">
                  <span className="ctx-hint">item {row.line.rowNumber}</span>
                  <div className="ctx-hint">{row.line.date}</div>
                </td>
                <td>
                  <WhatIs row={row} />
                  <NoteBox
                    label={`${label} note`}
                    value={row.entry.note}
                    disabled={props.busy.has(row.line.id)}
                    max={props.noteMax}
                    onSave={(text) => props.onRowChange(row, { note: text })}
                  />
                </td>
                <td className="num nowrap">{row.line.amountCents === null ? '' : formatCents(row.line.amountCents)}</td>
                <td />
                <td>
                  <Combobox
                    label={`${label} account`}
                    value={effectiveAccount(row)}
                    disabled={rowLocked}
                    allowClear={row.entry.account !== ''}
                    invalid={!row.entry.posted && effectiveAccount(row) === ''}
                    placeholder="Choose an account"
                    getLayers={() => accountLayers(row.line, history)}
                    onChoose={(text) => props.onRowChange(row, { account: text })}
                  />
                </td>
                <td>
                  <Combobox
                    label={`${label} class`}
                    value={row.entry.className}
                    disabled={rowLocked}
                    placeholder="Choose a class"
                    invalid={!row.entry.posted && row.entry.className === ''}
                    getLayers={() => classLayers(row.line, history)}
                    onChoose={(text) => props.onRowChange(row, { className: text })}
                  />
                </td>
              </tr>
            );
          })}
    </>
  );
}
