import * as React from 'react';
import { todayIso } from '../../domain/dates';
import { ACCEPT_ATTRIBUTE } from '../../domain/receipts';
import { FileKind } from '../../domain/types';
import { useApp } from '../AppContext';
import { useMountedRef } from '../hooks';
import { StartProgress, StartResult, startFromReceipts } from '../startFromReceipts';
import { Dialog } from './common';
import { Icon } from './Icon';

/**
 * "Start from a receipt" (P-066): the employee picks receipt or order files and the app makes a draft from them. It
 * reads in the browser, fills in what it can, marks it Suggested, and says what to check before opening the draft.
 */
export function StartFromReceiptDialog(props: { onClose: () => void }): React.ReactElement {
  const app = useApp();
  const mounted = useMountedRef();
  const input = React.useRef<HTMLInputElement>(null);
  const [kind, setKind] = React.useState<FileKind>('receipt');
  const [files, setFiles] = React.useState<File[]>([]);
  const [progress, setProgress] = React.useState<StartProgress | null>(null);
  const [result, setResult] = React.useState<StartResult | null>(null);
  const working = progress !== null && result === null;

  const start = async (): Promise<void> => {
    setProgress({ done: 0, total: files.length, fileName: files[0]?.name ?? '' });
    try {
      const made = await startFromReceipts(app.service, app.reader, files, kind, todayIso(), (p) => {
        if (mounted.current) setProgress(p);
      });
      if (mounted.current) setResult(made);
    } catch (e) {
      if (mounted.current) setProgress(null);
      app.reportError(e);
    }
  };

  const open = (): void => {
    if (!result) return;
    props.onClose();
    app.navigate({ name: 'request', requestId: result.requestId, step: 'purchases' });
  };

  if (result) {
    return (
      <Dialog
        title={`${result.requestNumber} started`}
        onClose={open}
        actions={
          <button className="ctx-btn ctx-btn-primary" onClick={open}>
            Open the request
          </button>
        }
      >
        <p style={{ margin: 0 }}>
          {result.rows === 1 ? '1 row was made' : `${result.rows} rows were made`}
          {result.orders > 0 ? ` from ${result.orders === 1 ? '1 order page' : `${result.orders} order pages`}` : ''}. Everything the app filled in is marked
          Suggested. Check the rows against the receipt, then fill in the business purpose, the categories and anything else that is blank.
        </p>
        {result.notes.length > 0 ? (
          <div className="ctx-banner amber" role="status">
            <Icon name="alert" />
            <div>
              <strong>Check these:</strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {result.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Start from a receipt"
      onClose={working ? () => undefined : props.onClose}
      actions={
        <>
          <button className="ctx-btn ctx-btn-secondary" onClick={props.onClose} disabled={working}>
            Cancel
          </button>
          <button
            className="ctx-btn ctx-btn-primary"
            onClick={() => {
              void start();
            }}
            disabled={working || files.length === 0}
          >
            Create the request
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        Choose one or more receipts or online order pages (PDF or image). The app reads them in your browser, makes a draft with a row for each item and fills
        in what it can. Nothing is sent, and nothing leaves your computer.
      </p>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} disabled={working}>
        <legend className="ctx-label">These files are</legend>
        <label style={{ display: 'block' }}>
          <input type="radio" name="start-kind" checked={kind === 'receipt'} onChange={() => setKind('receipt')} /> Receipts: I already bought it
        </label>
        <label style={{ display: 'block' }}>
          <input type="radio" name="start-kind" checked={kind === 'quote'} onChange={() => setKind('quote')} /> Quotes or order confirmations: not bought yet
        </label>
      </fieldset>
      <div>
        <button className="ctx-btn ctx-btn-secondary" onClick={() => input.current?.click()} disabled={working}>
          <Icon name="plus" size={16} />
          Choose files
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT_ATTRIBUTE}
          hidden
          aria-label="Receipt or order files"
          onChange={(e) => {
            setFiles(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        {files.length > 0 ? (
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`}>{f.name}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {working && progress ? (
        <div className="ctx-hint" role="status">
          Reading {Math.min(progress.done + 1, progress.total)} of {progress.total}
          {progress.fileName ? `: ${progress.fileName}` : ''}. The first read loads the reader, so allow a minute.
        </div>
      ) : null}
    </Dialog>
  );
}
