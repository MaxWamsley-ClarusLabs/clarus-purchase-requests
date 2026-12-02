import * as React from 'react';
import {
  LEDGER_FOCUS_LABELS,
  LEDGER_NOTE_MAX,
  LEDGER_SORT_LABELS,
  LedgerEntryChanges,
  LedgerFilter,
  LedgerFocus,
  LedgerRow,
  LedgerSort,
  changedSincePosted
} from '../../../domain/ledger';
import { LedgerGroup, filterGroups, groupFocusCounts, groupLedger, groupOpenRows, groupTabCounts, sortGroups } from '../../../domain/ledgerGroups';
import { accountLayers, buildHistory, classLayers } from '../../../domain/ledgerSuggestions';
import { toIsoDate } from '../../../domain/dates';
import { buildLedgerWorkbook, ledgerFileName } from '../../../export/ledgerExport';
import { XLSX_TYPE } from '../../../export/xlsx';
import { useApp } from '../../AppContext';
import { downloadFile } from '../../download';
import { useMountedRef } from '../../hooks';
import { Card, HeaderCard } from '../../components/common';
import { Combobox } from '../../components/Combobox';
import { Icon } from '../../components/Icon';
import { LedgerGroupRows } from './LedgerRows';

const TABS: { id: LedgerFilter; label: string }[] = [
  { id: 'notPosted', label: 'Not posted' },
  { id: 'posted', label: 'Posted' },
  { id: 'all', label: 'All' }
];

/** How many rows are drawn at once; "Show more" draws the next batch. Every row has two type-ahead boxes, so a long list is drawn in parts. */
const PAGE_GROUPS = 100;

const entries = (n: number): string => (n === 1 ? 'entry' : 'entries');

/**
 * The Ledger (P-052): every vendor of every request that has been bought and packaged, for the bookkeepers to post to
 * QuickBooks. Open to administrators and members of the Purchase Bookkeepers group. QuickBooks is posted with one entry
 * for each vendor of a request, so that is one row, with its total (items, shipping and tax) and its receipt; open it to
 * see the items (P-074). An account or a class is chosen once on the row and is set on every item that is not posted;
 * the likeliest choices come first (P-055). A note can be written on any item, and a posted item that changed afterwards
 * is flagged (P-060).
 */
export function LedgerPage(): React.ReactElement {
  const app = useApp();
  const mounted = useMountedRef();
  const [rows, setRows] = React.useState<LedgerRow[] | null>(null);
  const [filter, setFilter] = React.useState<LedgerFilter>('notPosted');
  const [focus, setFocus] = React.useState<LedgerFocus>('any');
  const [sort, setSort] = React.useState<LedgerSort>('request');
  const [search, setSearch] = React.useState('');
  // Ticked and opened entries, by group key (request and vendor).
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());
  const [limit, setLimit] = React.useState(PAGE_GROUPS);
  // Lines being saved now, by line ID.
  const [busy, setBusy] = React.useState<ReadonlySet<string>>(new Set());
  const [posting, setPosting] = React.useState(false);
  // "Apply to selected": the account and class to give every ticked entry (P-060).
  const [bulkAccount, setBulkAccount] = React.useState('');
  const [bulkClass, setBulkClass] = React.useState('');

  const load = React.useCallback(() => {
    app.service
      .listLedger()
      .then((all) => {
        if (mounted.current) setRows(all);
      })
      .catch(app.reportError);
  }, [app.service]);
  React.useEffect(load, [load]);

  // The suggestions count the most recently posted lines, once, when the page opens and after each posting.
  const history = React.useMemo(() => buildHistory(rows ?? []), [rows]);
  const groups = React.useMemo(() => groupLedger(rows ?? []), [rows]);
  const counts = React.useMemo(() => groupTabCounts(groups), [groups]);

  // The sidebar shows how many entries are still to post.
  React.useEffect(() => {
    if (rows !== null) app.setLedgerCount(counts.notPosted);
  }, [rows, counts.notPosted]);

  const changed = React.useMemo(() => (rows ?? []).filter((r) => changedSincePosted(r) !== null), [rows]);
  const focusLabels = React.useMemo(() => groupFocusCounts(groups, filter, search), [groups, filter, search]);
  const shown = React.useMemo(() => sortGroups(filterGroups(groups, filter, search, focus), sort), [groups, filter, search, focus, sort]);
  const visible = shown.slice(0, limit);
  const picked = shown.filter((g) => selected.has(g.key));
  const pickedOpen = picked.filter((g) => groupOpenRows(g).length > 0);

  const replace = (updated: LedgerRow[]) => {
    const byId = new Map(updated.map((r) => [r.line.id, r]));
    setRows((all) => (all ? all.map((r) => byId.get(r.line.id) ?? r) : all));
  };

  const markBusy = (ids: string[], on: boolean) =>
    setBusy((b) => {
      const next = new Set(b);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  /** A change to one line: its own account or class, or its note. */
  const changeEntry = (row: LedgerRow, changes: LedgerEntryChanges) => {
    const id = row.line.id;
    markBusy([id], true);
    app.service
      .updateLedgerEntry(id, changes)
      .then((updated) => {
        if (mounted.current) replace([updated]);
      })
      .catch(app.reportError)
      .finally(() => {
        if (mounted.current) markBusy([id], false);
      });
  };

  /** An account or a class chosen on a group row: set on every line of it that is not posted. All or nothing: the data service checks every line first. */
  const changeGroup = (group: LedgerGroup, changes: LedgerEntryChanges) => {
    const ids = groupOpenRows(group).map((r) => r.line.id);
    if (ids.length === 0) return;
    markBusy(ids, true);
    app.service
      .updateLedgerEntries(ids, changes)
      .then((updated) => {
        if (mounted.current) replace(updated);
      })
      .catch(app.reportError)
      .finally(() => {
        if (mounted.current) markBusy(ids, false);
      });
  };

  const setPosted = (targets: LedgerGroup[], posted: boolean) => {
    const ids = targets.flatMap((g) => (posted ? groupOpenRows(g) : g.rows.filter((r) => r.entry.posted)).map((r) => r.line.id));
    if (ids.length === 0 || posting) return;
    setPosting(true);
    app.service
      .setPosted(ids, posted)
      .then((updated) => {
        if (!mounted.current) return;
        replace(updated);
        setSelected((s) => {
          const next = new Set(s);
          for (const g of targets) next.delete(g.key);
          return next;
        });
        app.toast(
          posted ? `Marked ${targets.length} ${entries(targets.length)} Posted.` : `Set ${targets.length} ${entries(targets.length)} back to Not posted.`
        );
      })
      .catch(app.reportError)
      .finally(() => {
        if (mounted.current) setPosting(false);
      });
  };

  /** Gives every line that is not posted, in every ticked entry, the chosen account and class (P-060). All or nothing. */
  const applyToSelected = () => {
    const changes: { account?: string; className?: string } = {};
    if (bulkAccount !== '') changes.account = bulkAccount;
    if (bulkClass !== '') changes.className = bulkClass;
    const ids = pickedOpen.flatMap((g) => groupOpenRows(g).map((r) => r.line.id));
    if (ids.length === 0 || Object.keys(changes).length === 0 || posting) return;
    setPosting(true);
    app.service
      .updateLedgerEntries(ids, changes)
      .then((updated) => {
        if (!mounted.current) return;
        replace(updated);
        setBulkAccount('');
        setBulkClass('');
        app.toast(`Updated ${pickedOpen.length} ${entries(pickedOpen.length)}.`);
      })
      .catch(app.reportError)
      .finally(() => {
        if (mounted.current) setPosting(false);
      });
  };

  const flip = (set: ReadonlySet<string>, key: string): Set<string> => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  };

  const allVisibleSelected = visible.length > 0 && visible.every((g) => selected.has(g.key));
  const toggleAllVisible = () =>
    setSelected((s) => {
      const next = new Set(s);
      for (const g of visible) {
        if (allVisibleSelected) next.delete(g.key);
        else next.add(g.key);
      }
      return next;
    });

  const withItems = visible.filter((g) => g.rows.length > 1);
  const allOpen = withItems.length > 0 && withItems.every((g) => opened.has(g.key));
  const toggleAllOpen = () =>
    setOpened((o) => {
      const next = new Set(o);
      for (const g of withItems) {
        if (allOpen) next.delete(g.key);
        else next.add(g.key);
      }
      return next;
    });

  const download = () => {
    downloadFile(buildLedgerWorkbook(shown.flatMap((g) => g.rows)), ledgerFileName(toIsoDate(new Date())), XLSX_TYPE);
  };

  const canOpenRequests = app.user.isAdministrator;
  const postedMode = filter === 'posted';

  return (
    <>
      <HeaderCard
        title="Ledger"
        subtitle="Every vendor of every request that has been bought, ready for QuickBooks. Choose the account and the class once for the whole amount, then mark it Posted when it is entered. Open a row to see its items."
      />
      {changed.length > 0 ? (
        <div className="ctx-banner amber" role="status">
          <Icon name="alert" />
          <span>
            {changed.length} posted {changed.length === 1 ? 'line has' : 'lines have'} changed since {changed.length === 1 ? 'it was' : 'they were'} posted, so
            QuickBooks may no longer agree.
          </span>
          <button
            className="ctx-btn ctx-btn-secondary ctx-btn-small"
            onClick={() => {
              setFilter('posted');
              setFocus('changed');
              setSearch('');
              setLimit(PAGE_GROUPS);
            }}
          >
            Show {changed.length === 1 ? 'it' : 'them'}
          </button>
        </div>
      ) : null}
      <Card>
        <div className="ctx-ledger-bar">
          <div className="ctx-tabs" role="tablist" aria-label="Show entries that are">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={filter === t.id}
                className={`ctx-tab ${filter === t.id ? 'active' : ''}`}
                onClick={() => {
                  setFilter(t.id);
                  setLimit(PAGE_GROUPS);
                }}
              >
                {t.label} ({counts[t.id]})
              </button>
            ))}
          </div>
          <div className="ctx-ledger-actions">
            <input
              className="ctx-input ctx-ledger-search"
              type="search"
              placeholder="Search request, vendor, account, note"
              aria-label="Search the ledger"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setLimit(PAGE_GROUPS);
              }}
            />
            <button
              className="ctx-btn ctx-btn-secondary"
              onClick={download}
              disabled={shown.length === 0}
              title="Saves every line of the entries shown, as an Excel file"
            >
              <Icon name="file" size={15} /> Download Excel
            </button>
            {postedMode ? (
              <button className="ctx-btn ctx-btn-secondary" disabled={picked.length === 0 || posting} onClick={() => setPosted(picked, false)}>
                <Icon name="undo" size={15} /> Set {picked.length} back to Not posted
              </button>
            ) : (
              <button className="ctx-btn ctx-btn-primary" disabled={picked.length === 0 || posting} onClick={() => setPosted(picked, true)}>
                <Icon name="check" size={15} /> Mark {picked.length} selected Posted
              </button>
            )}
          </div>
        </div>
        <div className="ctx-ledger-looks">
          <label>
            <span className="ctx-hint">Show only</span>
            <select
              className="ctx-select ctx-ledger-look"
              aria-label="Show only"
              value={focus}
              onChange={(e) => {
                setFocus(e.target.value as LedgerFocus);
                setLimit(PAGE_GROUPS);
              }}
            >
              {(Object.keys(LEDGER_FOCUS_LABELS) as LedgerFocus[]).map((f) => (
                <option key={f} value={f}>
                  {f === 'any' ? LEDGER_FOCUS_LABELS[f] : `${LEDGER_FOCUS_LABELS[f]} (${focusLabels[f]})`}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="ctx-hint">Sort by</span>
            <select className="ctx-select ctx-ledger-look" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as LedgerSort)}>
              {(Object.keys(LEDGER_SORT_LABELS) as LedgerSort[]).map((k) => (
                <option key={k} value={k}>
                  {LEDGER_SORT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          {withItems.length > 0 ? (
            <button className="ctx-btn ctx-btn-secondary ctx-btn-small" onClick={toggleAllOpen}>
              {allOpen ? 'Close all items' : 'Open all items'}
            </button>
          ) : null}
        </div>

        {pickedOpen.length > 0 && !postedMode ? (
          <div className="ctx-ledger-bulk" role="group" aria-label="Apply to the selected entries">
            <strong>
              {pickedOpen.length} selected {entries(pickedOpen.length)}:
            </strong>
            <Combobox
              label="Account for the selected entries"
              value={bulkAccount}
              placeholder="Choose an account"
              allowClear
              getLayers={() => accountLayers({ category: '', vendor: '' }, history)}
              onChoose={setBulkAccount}
            />
            <Combobox
              label="Class for the selected entries"
              value={bulkClass}
              placeholder="Choose a class"
              allowClear
              getLayers={() => classLayers({ vendor: '' }, history)}
              onChoose={setBulkClass}
            />
            <button className="ctx-btn ctx-btn-primary" disabled={posting || (bulkAccount === '' && bulkClass === '')} onClick={applyToSelected}>
              Apply to {pickedOpen.length}
            </button>
            <span className="ctx-hint">Only what you choose is changed, on every item inside. Posted items are left out.</span>
          </div>
        ) : null}

        {rows === null ? (
          <div className="ctx-empty">Loading</div>
        ) : shown.length === 0 ? (
          <div className="ctx-empty">
            <Icon name="book" size={28} />
            <h3>
              {rows.length === 0
                ? 'Nothing to post yet'
                : search.trim() || focus !== 'any'
                  ? 'No entry matches'
                  : filter === 'posted'
                    ? 'Nothing posted yet'
                    : 'All posted'}
            </h3>
            {rows.length === 0
              ? 'Entries appear here once a request has been bought and packaged.'
              : search.trim() || focus !== 'any'
                ? 'Change or clear the search, or choose Everything under Show only.'
                : filter === 'posted'
                  ? 'Entries you mark Posted appear here.'
                  : 'Every entry shown in All has been posted.'}
          </div>
        ) : (
          <>
            <div className="ctx-table-wrap">
              <table className="ctx-table ctx-ledger-table">
                <thead>
                  <tr>
                    <th>
                      <input type="checkbox" aria-label="Select all entries shown" checked={allVisibleSelected} onChange={toggleAllVisible} />
                    </th>
                    <th>Posted</th>
                    <th>Request</th>
                    <th className="ctx-ledger-what">Vendor and items</th>
                    <th className="num">Total</th>
                    <th className="ctx-ledger-receipt">Receipt</th>
                    <th className="ctx-ledger-pick">QuickBooks account</th>
                    <th className="ctx-ledger-pick">Class</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((group) => (
                    <LedgerGroupRows
                      key={group.key}
                      group={group}
                      open={opened.has(group.key)}
                      selected={selected.has(group.key)}
                      busy={busy}
                      history={history}
                      canOpenRequests={canOpenRequests}
                      noteMax={LEDGER_NOTE_MAX}
                      onToggleOpen={() => setOpened((o) => flip(o, group.key))}
                      onToggleSelected={() => setSelected((s) => flip(s, group.key))}
                      onGroupChange={changeGroup}
                      onRowChange={changeEntry}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            {shown.length > visible.length ? (
              <div className="ctx-ledger-more">
                <button className="ctx-btn ctx-btn-secondary ctx-btn-small" onClick={() => setLimit((n) => n + PAGE_GROUPS)}>
                  Show {Math.min(PAGE_GROUPS, shown.length - visible.length)} more ({shown.length - visible.length} not shown)
                </button>
              </div>
            ) : null}
            <div className="ctx-hint" style={{ marginTop: 10 }}>
              An account or class chosen on a row is set on every item inside it that is not posted. Open a row to change one item. Posted items are locked: set
              the row back to Not posted to change them. A note can be written at any time. Every change is kept in the line&apos;s SharePoint version history.
            </div>
          </>
        )}
      </Card>
    </>
  );
}
