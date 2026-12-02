# Purchase Requests 1.0.8.0: everything changed, for the Claude Code chat

Repository: `MaxWamsley-ClarusLabs/clarus-purchase-requests`, branch `claude/festive-ramanujan-nljy44`. **(Written before the push. These changes were committed and pushed to this branch afterwards, in `29f2311`; see `docs/STATUS.md`.)** To use this file: either have that session commit and push, or give this file to another session and have it apply the changes below (the decision text is in `docs/DECISIONS.md` P-067 to P-070 once the files are present).

Starting point: version 1.0.7.0 (P-066, Start from a receipt). Result: version 1.0.8.0 in `app/config/package-solution.json` (both places), 993 tests, build, 186 browser checks and the dash scan all pass (`gate.sh --ui`, GATE PASSED). Nothing is verified on a real SharePoint site.

## What Max asked for, in his words
1. A **Business Taxes** category (QuickBooks 6235) near the top; tax rows start there.
2. As administrator, **change anything on a request that awaits approval** (details and rows), and when approving, the employee **sees what changed** (an email is fine; "they dont need to see the old version").
3. A **Delete button on My requests**.

## Decisions (new numbers P-067 to P-070; P-066 was already used)
- **P-067 Business Taxes** (decided). Category 6235; tax rows from the Vendor totals box start as Business Taxes, shipping rows as Shipping/Postage.
- **P-068 Administrator changes a request awaiting approval** (decided; limits provisional). Details and any row, delete rows; add rows only when the approver buys; one administrator's added rows at a time (new column `ChangedBy`); Return, Unsend and Delete blocked while an administrator's added rows are on it; who buys cannot be changed; what was sent follows the change so approval is not refused (P-019).
- **P-069 Employee emailed what changed** (decided in principle; rules provisional). A new submission type "Approval changes notice". Not made when nothing changed, on self-approval, or for requests sent before 1.0.8.0. The flow emails the request's creator (read from the request item, not from the notice) and only for a notice created by an approver address fixed in the package.
- **P-070 Delete** (button decided; coverage provisional). Owner can delete Draft, Returned, Awaiting approval or Approved requests with `SubmissionCount` 0; Submitted, Processed and requests returned after packaging cannot be deleted.

## Changes by file (all under `app/src` unless noted)
**Domain**
- `domain/purchaseRules.ts`, `extraCharges.ts` (+ tests): `taxes` category 6235, `TAX_CATEGORY`.
- `domain/types.ts`: `CategoryId` + `taxes`; `SubmissionType` + `'changes'`; `ApprovalRecord.header?` and `SentHeader`.
- `domain/statuses.ts` (+ test): `mayReview(request, user)`, `isDeletable(status, submissionCount)`, `STATUS_FOR_SUBMISSION.changes = 'Approved'`.

**Data (both services run the same contract tests)**
- `data/sharepoint/schema.ts`: new Person column `ChangedBy` ("Changed by administrator") on Purchase Requests; submission type label `changes: 'Approval changes notice'`.
- `data/sharepoint/mapping.ts` (+ test): `ChangedById`, `parseSentHeader`, approval record `header`, new type read.
- `data/sharepoint/serviceRules.ts`: new messages `reviewedRowsFirst`, `reviewedRowsByOther`, `addRowsApproverBuys`, `reviewedByOther`, `deleteWhen`, `deleteReviewed` (replaces `draftsOnly`).
- `data/sharepoint/SharePointDataService.ts` and `data/mock/MockDataService.ts`: `requestForChange` (reviewer path), `recordReview`, header edits by an administrator, Return/Unsend refusals, `approveRequest` creates the notice (Uploading before the approval write, Ready after), `deleteRequest` uses `isDeletable` and the `deleteReviewed` check.
- `data/mock/dataServiceContract.ts`, `SharePointDataService.test.ts`: new tests (administrator changes, notice created or not, delete rules); several `toEqual` became `toMatchObject` because the approval record now holds `rows` and `header`.

**Export and flow**
- `export/submission.ts`: `sentRows` always stored; `sentHeader`; `emptySubmission` exported.
- `export/changesNotice.ts` (new, + `changesNotice.test.ts`): `describeChanges`, `prepareChangesNotice`, `changesNoticeSubject`. Plain text only.
- `export/flowPackage.ts` (+ test): `If_this_is_a_changes_notice` nested in the else of the approval branch; packaging stays its else (unknown types are still packaged). Scope `Changes_notice`: sender must be an approver (`Author.Email` of the notice), reads the request creator by REST (`lists/getbytitle('Purchase Requests')/items(RequestId)`), sends the email, marks Packaged; `On_changes_notice_failure` marks Failed and emails the administrator. Deepest action is now 6 levels.
- `export/backupFlow.ts` (+ test): Ledger lines filter is `@contains(body('Bought_request_ids'), int(item()?['RequestId']))`.
- `flow/FLOW.md`, `flow/example/definition.json`, `flow/example/backup_definition.json` (regenerate with `npm run flow-example`).

**UI**
- `ui/pages/admin/AdminRequestPage.tsx`: "Change this request" button (Awaiting approval).
- `ui/pages/RequestWorkspace.tsx`: reviewing mode (editable details and rows, banner, "Back to approval", no Send button).
- `ui/components/Icon.tsx`: `edit` icon.
- `ui/pages/MyRequestsPage.tsx`: Delete button when `isDeletable`; dialog says "Delete request" or "Delete draft" and warns when it was awaiting approval or approved.
- `ui/pages/admin/NeedsAttentionPage.tsx`: label "Changes email" for the new type.
- `content/instructions.ts`: Delete, Change this request, the changes email. `docs/SOP.md` Part A regenerated with `npm run sop`.
- `preview/tools/screenshots.mjs`: two browser checks updated (tax row category is `taxes`; Delete is on every request not yet sent for processing).

**Records**: `docs/DECISIONS.md` (P-067 to P-070), `CHANGELOG.md`, `STATUS.md`, `DATA_MODEL.md`, `SOP.md` revision row, `docs/UPDATE_1.0.8.0.md` (new, Max's steps), regenerated `docs/prototype/*.png`.

## How to install (Max's steps, also in `docs/UPDATE_1.0.8.0.md`)
1. Upload `clarus-purchase-requests.sppkg` (1.0.8.0) to the app catalog, Replace, update the app on the site.
2. Set-up page, **Update the lists** once (adds the Business Taxes choice, `ChangedBy`, and the "Approval changes notice" type).
3. Set-up page, Live: download both flow packages, import them, turn the new Purchase Requests flow On and the old Off, same for the backup flow. Never delete the old ones. Until then, do not approve a changed request (the old flow would mark the notice Failed; harmless).

## Unverified (needs the real site)
- Trigger body has `Author.Email` for the notice item; REST read returns `d.Author.EMail`; nesting depth 6 is accepted.
- SharePoint item permissions on rows an administrator adds to an employee's request.
- A request approved before 1.0.8.0 changes has no baseline, so it sends no email.
- 6238 "Business Taxes:Taxes-Sales Tax" exists in QuickBooks; Max chose 6235.

## Still open, only on Max's word
- Admin delete of Submitted/Processed test requests; the header-only `Ledger_2026-11-30_1033` backup files; the unsent Ty email draft.
