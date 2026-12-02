# Decisions log

Every project decision, newest last. Each entry gives the date, the decision, the options considered, and why the others were rejected. "Max" is Max Wamsley, CEO, who approves all decisions.

**Status labels**
- **Decided (Max):** Max decided it in his overnight build prompt of 2026-09-30.
- **Decided (Max, 2026-10-01):** Max answered in his messages of 2026-10-01 (questions 1 to 5 and 24 to 29 in `docs/QUESTIONS_FOR_MAX.md`). Where an entry below says so, the decision is his; the details that Claude worked out in building it are labelled Provisional (Claude) inside the entry.
- **Provisional (Claude, awaiting Max):** Claude chose it overnight where the prompt was silent, because Max asked for work to continue without waiting. Each is built as recommended and listed in `docs/QUESTIONS_FOR_MAX.md` with the options and where a change would go. A provisional decision stays in force until Max answers.
- **Carried over:** a decision of the Travel Expense App (repository `MaxWamsley-ClarusLabs/clarus-travel-expense`, decisions D-001 to D-079) that applies here unchanged. The travel decisions are not repeated here; they are referenced as "travel D-nnn".

A decision stays settled unless new facts affect it. If a later entry replaces an earlier one, both entries say so.

---

## Decided by Max

## P-001. Build a Purchase Request app as a near copy of the Travel Expense App

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** The Purchase Request app copies the travel app's structure, code, tests, tooling, CI, records format and design, and adapts them for non-travel purchases. The architecture and technical decisions carry over unchanged: a SharePoint Framework web part (SPFx 1.23.2, Heft, React 17.0.1, TypeScript 5.8.3), SharePoint lists, Power Automate flows with standard connectors only, no app registration, no Microsoft Graph and no Azure; a local Vite preview on synthetic data, Vitest plus Jest tests, a Playwright screenshot script, a GitHub Actions build that produces the `.sppkg`; and the in-browser receipt reader with receipt suggestions and vendor memory (travel D-074, D-078, D-079).
- **Options considered:** none. Max: there is no architecture debate for this project; the answer is the same as travel. Older notes from other agents that suggest an architecture-debate stage are superseded.

## P-002. Scope: non-travel purchases, replacing the Word form and the Teams posting

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** The app is for non-travel purchases. Travel purchases go to the Travel app, and the Instructions say so. Removed because they are travel only: trip dates, destination, mileage, GSA rate tables, the daily meal limit, the late-trip warning and the travel categories. Today the F2 Purchase Request and Approval Form is sent through the Purchasing Receipt Team on Microsoft Teams with the supervisor @-mentioned; the app replaces that.

## P-003. What a purchase request contains

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** From form F2: a header with the employee name (from the signed-in account), department, approver (the site Owners, today Max), date submitted and purchase date(s), business purpose, and project or grant code ("NSF SBIR Phase 1 (Award # 2528301)" offered as a quick pick, not a default). Lines, one per purchase: date, vendor, what was bought and why, amount, who paid (Company or Employee), receipt attached (yes or no), and an approval status that the app works out. Receipts, invoices, quotes and approvals are attachments in line order, as in travel.

## P-004. No policy document; every rule in one place

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** The old P4 policy is not used and was not looked for. When the app is complete, Max will write a new purchasing policy with Claude; that is the last stage in `docs/STRATEGY.md` and `docs/STATUS.md`. Every rule (thresholds, quote rule, categories, certification sentence, account mapping) lives in one clearly named domain file, `app/src/domain/purchaseRules.ts`, so the new policy can change them in one place.

## P-005. Approval threshold: $500

- **Date:** 2026-09-30
- **Status:** Decided (Max). Confirmed again on 2026-10-01, with the quote rule (P-015): the attached F2 form's $100 supervisor approval and "over $500" quote wording are retired and are not to appear in the new SOP or the purchasing policy.
- **Decision:** Under $500: no approval is needed, but the employee still submits the request with receipts. $500 or more: needs approval in the app before the purchase.
- **Changed 2026-10-01 (P-037):** this applies to a request the employee buys. A request the approver buys, the usual case, goes to the approver whatever the amount.
- **Note:** The attached F2 form (P4 wording) still says that purchases of $100 or more need approval and that purchases over $500 need a quote. Max's prompt decides $500 for approval, and the form's $100 is not used. The form text is one of the things the new policy stage updates. Listed as a question so Max sees it.

## P-006. Workflow and statuses

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** 1. Request: the employee creates a request with the planned purchases. 2. Approval: if any vendor-and-purpose total is $500 or more, the request goes to the approver. The approver gets an email with a link; in the app, the approver can Approve (and confirm categories) or Return with a note. A request under $500 skips this step. 3. Receipts: after buying, the employee attaches receipts and invoices, with receipt suggestions as in travel, then submits. 4. Processing: as in travel, the flow places a folder with receipt copies and a CSV in the destination and emails the administrator. The travel status model (Draft, Submitted, Returned, Processed, `_R2` resubmissions) is reused, with the approval states added. Approvers are the site Owners (the travel D-066 pattern); for now that is Max.
- **Changed 2026-10-01 (P-037, P-040):** when the approver buys, the request goes Draft, Awaiting approval, Approved, Submitted (shown as Purchased), Processed. The approver, not the employee, attaches the receipts and finishes the request.

## P-007. Where it lives

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** The shared "Forms and Apps" site (travel D-075). All list addresses start with "Purchase": `Lists/PurchaseRequests`, `Lists/PurchaseRequestLines`, `Lists/PurchaseSubmissions`. Set-up leaves other lists alone (travel D-077).

## P-008. Flow destinations

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** The Test flow package sends folders to the test site's own Documents library, `Purchases_Test/Purchases_To_Process`. The Live destination is `ExecutiveTeam/Shared Documents/01_Company Documents/Accounting/Purchases/Purchases_To_Process`. The flow creates only `Purchases`, `Purchases_To_Process` and new request folders, never touching anything else, and keeps the travel flow's read-only check that `01_Company Documents/Accounting` exists. It never touches `Accounting/Receipts_To_Process`. The destination is fixed in code, never taken from list data. The flow uses standard connectors only.
- **How the check is built (2026-10-01):** as in the travel app, the read-only check that `Accounting` exists is made by the Set-up page when it builds a Live package (`getFlowSettings`), not by a step in the flow. The flow itself creates `Purchases` and `Purchases_To_Process` by path if they are missing; what it would do if `Accounting` were missing is Unverified. The package generator also refuses to build a Live package for any destination other than the fixed one.

## P-009. One CSV, with the accounting suggestions

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** A single CSV like travel D-044 to D-053, with the category, a suggested QuickBooks account per category, the grant code, the approval status and the approver. The account mapping is marked "Unverified, to confirm with Max" in the code and the records. The QuickBooks connector is not used.
- **Changed 2026-10-01 (P-038):** the accounts now come from Max's message, as one column holding the account number and exact name.

## P-010. Certification at submit

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** The form's sentence, exactly: "I certify that the listed purchases are for official Clarus Labs business purposes, are not personal expenses, have not been reimbursed elsewhere, and that the information provided is accurate to the best of my knowledge." A tick box tied to the account, as in travel D-064. The wording lives in `purchaseRules.ts`; changing it changes what employees certify, so a change is recorded here.

## P-011. Money on screen, in the CSV and in the email

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** As in travel: "To reimburse" (lines the employee paid) and "Paid by Clarus" totals on screen, in the CSV and in the email. A third figure, the request total, is shown as well (Claude's addition, as in travel's "Trip total").

## P-012. Expense categories

- **Date:** 2026-09-30
- **Status:** Decided (Max), from the attached form. **Replaced 2026-10-01 by P-038**: Max supplied the QuickBooks accounts and the categories are now the 13 below.
- **Decision:** R&D Materials & Supplies / Equipment; Advertising/Marketing/Website; Computer, H/W & S/W Supplies; Office Supplies; Training and Education; Shipping/Postage; Business Insurance; Other (with a description). The employee suggests one per line, with vendor memory as in travel. The approver or administrator can confirm or change it.

## P-013. Overnight mode

- **Date:** 2026-09-30
- **Status:** Decided (Max)
- **Decision:** For the overnight build only: no stopping to ask. Where there is a real choice not decided above, Claude takes the recommended option and builds it, records it here as "Provisional (Claude, awaiting Max)" with the options and the reason, and lists it in `docs/QUESTIONS_FOR_MAX.md`. From Max's next message the normal rule applies again: pause and ask, at most five numbered questions at a time.

## P-014. Records, git and safety rules

- **Date:** 2026-09-30
- **Status:** Decided (Max); carried over from travel `CLAUDE.md`
- **Decision:** Records in the travel format (`CLAUDE.md`, `docs/STATUS.md`, `docs/CHANGELOG.md`, `docs/DECISIONS.md`, `docs/STRATEGY.md`, `docs/DATA_MODEL.md`, `docs/SOP.md`), decisions starting at P-001, every commit adding a changelog entry (including reads of outside systems), implemented, tested, piloted and in production kept apart. Microsoft licensing, pricing and platform claims labelled Verified or Unverified with source and date. No em dashes; plain language. Stored list text is never displayed as HTML; email text is plain text escaped by the flow. Synthetic data only. One branch and one draft pull request for the whole build with a commit per stage; never merge or deploy; the GitHub build stays green. Must not be touched: the travel app and its repository, the current Power Apps apps and their lists, anything in the Accounting folder, QuickBooks, the tracker and log workbooks, the SOP files, Microsoft 365 and Entra ID configuration. No Microsoft 365, Outlook, Teams, SharePoint or QuickBooks connector is used overnight; Microsoft hosts are blocked here.

---

## Provisional choices (Claude, awaiting Max)

The first three are the default rules Max asked to have built and listed. Four of them (P-015, P-017, P-019 and P-020) have since been decided by Max on 2026-10-01, as each entry says; the others stay in force until he answers.

## P-015. Quote rule: $500 or more

- **Date:** 2026-09-30
- **Status:** Decided (Max, 2026-10-01: yes to "$500 or more", and the old form's $100 is retired; to be put in the new SOP). It was first built as Provisional (Claude).
- **Decision:** A vendor total of $500 or more also needs a quote, or a written no-quote reason, attached to the approval request. A quote is a file marked "quote" on one of the vendor's lines; the reason is text on one of those lines. The threshold is a separate constant from the approval threshold, so the two can differ.
- **Options considered:** "over $500" (above $500, which is what the attached F2 form says); a higher quote threshold; no quote rule; a quote required with no reason allowed. Chosen because Max wrote "$500 or more" and using the same number for both keeps the rule easy to explain.
- **Where a change goes:** `QUOTE_THRESHOLD_CENTS` and the comparison in `purchaseRules.ts`; wording in `messages.ts`.

## P-016. How thresholds count: vendor total within a request

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max). Max's prompt names this as a recommended default.
- **Decision:** A threshold applies to the total from the same vendor within a request, not to each line, so a purchase cannot be split across lines to avoid approval. A request has one business purpose and one project or grant code, so "the same vendor for the same business purpose in a request" is "the same vendor in the request". Vendor names are matched ignoring capitals, accents, spaces, punctuation and characters that show nothing (zero-width spaces and joiners, soft hyphens, variation selectors, Hangul fillers), in any alphabet ("Digi-Key" and "DigiKey", "Thor Labs" and "Thorlabs", "Café" and "Cafe" are each one vendor; "Amazon" and "Amazon.com" are two). A name with no letter or digit (such as "-") is matched as typed. A name made only of characters that show nothing is no vendor: the row needs a vendor before it is sent or submitted. A line with no vendor yet is counted on its own. Duplicate warnings and vendor memory match the same way. Every line counts, whoever paid. A matching rule that is too loose only ever asks for more approval, never less.
- **Options considered:** per line (easy to avoid by splitting); per vendor across all of an employee's requests in a period (catches splitting across requests, but needs a rule for the period and a way to explain it; not built, see the question); per vendor and per a business purpose typed on each line (the purpose would be free text, so matching would be unreliable).
- **Where a change goes:** `vendorKey` and `vendorGroups` in `purchaseRules.ts`; the request header (`docs/DATA_MODEL.md`) if a purpose per line is wanted.
- **Changed after review (2026-10-01):** the first version kept spaces and accents and dropped every non-Latin letter, so "Digi-Key" and "DigiKey" were two vendors and a $600 purchase typed two ways needed no approval. Found by two independent reviews; fixed with tests.

## P-017. Bought before approval

- **Date:** 2026-09-30
- **Status:** Decided (Max, 2026-10-01: "do whatever you think", so Claude's recommendation, option A, stands: send for approval flagged, then submit). It was first built as Provisional (Claude). With most purchases now to be made by the approver (question 24), the flag applies to the purchases an employee makes for themselves.
- **Decision:** A purchase of $500 or more already made without approval can still go through. When the request is sent for approval, a vendor total of $500 or more is flagged **Bought before approval** if any of its lines is dated before the day it is sent, or already has a receipt or invoice attached. The request still goes to the approver first. The flag stays on the request after approval. The administrator sees it in the submission email and in the CSV (a "Bought before approval" column). The employee submits for processing after the approval, as for any approved request. A flag, once set for a vendor, stays in later rounds, even if a date is changed. When a request is sent again after an approval, a vendor total the approval still covers (within the 10% allowance, P-019) is not newly flagged by a receipt or a date, because it was approved before it was bought; one that has risen past it, or was never approved, is.
- **Options considered:** block the request (Max said it can still be submitted); let the employee submit straight to processing while approval is pending (the folder and CSV would be made before the approval exists, so the CSV would be out of date after approval); ask the employee to tick "already bought" (an honest answer is needed; the date and receipt tests need no extra click). Chosen: two steps, send for approval flagged, then submit, because the folder and CSV are then built once with the approval in them.
- **Where a change goes:** `isAlreadyBought` and `groupsForApproval` in `purchaseRules.ts`, `approvalGroupsToSend` in `validation.ts`; the wording in `messages.ts`; the send dialog in `RequestWorkspace`.
- **Changed after review (2026-10-01):** the first version judged every vendor total afresh on each send, so a second send after an approval flagged vendors that had been bought after approval, and a flag could be erased by changing a date. The rule for a second send was not in Max's prompt: it is Claude's, and part of question 3.
- **Changed after the second review (2026-10-01):** approvals of earlier rounds are kept in the approval record (`earlier`: the newest approval for each vendor, kept when a request is sent again or returned at the approval step), so a vendor approved and then bought is not flagged when a later round is returned and sent again. A flag kept only from an earlier round has its own warning ("was flagged as bought before approval when it was sent before").

## P-018. The approval email is a branch of the same flow

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max) for the flow's design (question 7). Max asked Claude to choose and explain. That the approvers are the site Owners is Decided (Max, 2026-10-01, with P-020).
- **Decision:** One flow. The app records each request for approval as a Purchase Submissions item of type **Approval request**, written Uploading and then Ready like a package. The flow starts on Ready, claims the item, and branches on the type: an approval request only emails the approvers and is marked Packaged (shown in the app as "Approver emailed"); a processing package is handled exactly as in the travel flow. The approvers' addresses are the site Owners' addresses read by Set-up when it makes the flow package, with the administrator's own address as the fallback.
- **Options considered:**
  - A second flow triggered by the requests list: a second import, a second trigger to keep turned on, and no shared monitoring of failures. Not chosen.
  - Power Automate's Approvals actions: the approval happens in the app as Max decided; it adds another connector surface. Not chosen.
  - A live lookup of the Owners group inside the flow on each run: more actions to verify and to fail; the addresses change rarely. Not chosen; adding an approver means adding them as an Owner and making a new package from Set-up (the same as changing the administrator's address in travel, travel D-029).
- **Cost:** the flow definition has one more level of nesting than the travel flow. The package is checked with the same checker; the branch is tested at the checkpoint.
- **Where a change goes:** `app/src/export/flowPackage.ts`, `flow/FLOW.md`, `SubmissionType` in `docs/DATA_MODEL.md`.

## P-019. Approval covers what the approver saw

- **Date:** 2026-09-30
- **Status:** Decided (Max, 2026-10-01: yes, keep the rule). It was first built as Provisional (Claude); the 10% figure is now Max's.
- **Decision:** When the approver approves, the app records each vendor total of $500 or more as approved at that amount. The employee may change the request afterwards (actual prices differ from planned ones). A vendor total that is now more than 10% above its approved amount, or a vendor total of $500 or more that was not approved, needs approval again: Submit is blocked with a message, and the employee uses Send for approval again. Amounts below the approved amount never need approval again. The approver approves what was sent: if the vendor totals that need approval no longer match what was sent (the same vendors at the same amounts), for example after an edit made directly in SharePoint while the request awaited approval, Approve is refused and nothing is written; the approver returns the request with a note.
- **Options considered:** no check after approval (an approved request could be edited to any amount); no allowance (a small tax or shipping difference would need a second approval); a fixed dollar allowance. The 10% is a guess.
- **Where a change goes:** `OVERRUN_TOLERANCE_PERCENT`, `approvalCoverage` and `matchesWhatWasSent` in `purchaseRules.ts`.
- **Not covered (question 22, P-036):** the approval covers vendor amounts only. After approval the employee can still change the business purpose and the project or grant code, and remove a quote.

## P-020. One role for approver and administrator; self-approval; no withdrawing

- **Date:** 2026-09-30
- **Status:** Decided (Max, 2026-10-01: yes, the site Owners approve and an Owner may approve their own request). The no-withdrawing part was not asked and stays Provisional (Claude).
- **Decision:** The approver and the administrator are the same role for now: people with SharePoint's "Manage web site" permission, which site Owners have (travel D-066). An approver who is also the requester may approve their own request; the record, the email and the CSV say it was self-approved. An employee cannot withdraw a request that is awaiting approval; the approver returns it.
- **Options considered:** a separate approver list (no place to keep it without a fourth list or code changes; travel D-029 and O14 left this for later); no self-approval (Max is the only Owner, so his own requests could never be approved); a Withdraw button (more states and an email that has already gone out).
- **Where a change goes:** `SharePointDataService.requireAdmin` and `MockDataService`; `isSelfApproved` in `purchaseRules.ts`.

## P-021. Attachments have a kind: receipt or quote

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** Each attached file is a **receipt** (which includes invoices) or a **quote**. The kind is stored with the file's fingerprint on the line (`FileFingerprints`). The drop box has a switch, and the row menu offers "Attach a quote" and "Attach a receipt or invoice". When the approver buys, the box takes quotes only: the receipts are the approver's to attach (P-040). A line has a receipt only if it has a receipt file (or shares another row's). In the folder, receipt copies are `R01_...` and quote copies are `Q01_...`. The receipt reader reads receipt files only; quotes are typed. A file with no recorded kind (added directly in SharePoint, or whose kind could not be recorded) is treated as a quote and never counts as the receipt; if the kind cannot be recorded when a file is attached, the file is removed again. A row either holds its own receipt files or points at another row's receipt ("Same receipt as row"), never both.
- **Options considered:** one untyped list of files (a quote would count as the receipt, so Submit could pass with no receipt); typing by the request's stage (wrong for a purchase already made); a separate list for quotes (more lists to create and permission). The kind per file is the smallest change that keeps "Receipt attached: yes or no" true.
- **Where a change goes:** `AttachedFile.kind` in `types.ts`, `naming.ts`, `mapping.ts`, the grid and drop box.

## P-022. Request header details

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** The business purpose is one line of text and is also the request's name (the list item's title, shown in lists, folder names and email subjects). The project or grant code is a separate optional field, with quick picks from `PROJECT_QUICK_PICKS` (today one: "NSF SBIR Phase 1 (Award # 2528301)"), never filled in by default. Department is required, typed once, suggested from the employee's earlier requests, and filled in from their latest request when a new request is created. Purchase date(s) are not typed: they are the earliest and latest dates on the lines. The date submitted is set at Submit.
- **Options considered:** a separate short request name (one more field for every request); a business purpose and a project code as one field as on the paper form (the CSV needs the grant code on its own); a fixed list of departments (Max has not given one).
- **Where a change goes:** `docs/DATA_MODEL.md`, `purchaseRules.ts` (`PROJECT_QUICK_PICKS`), `validation.ts`, the Request details step.

## P-023. Who paid: Company or Employee

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max) for the defaults; the two choices are Decided (Max, P-003)
- **Changed 2026-10-01 (P-037):** asked only when the employee buys. When the approver buys, nobody is asked: the company pays every row.
- **Decision:** Two choices: Company and Employee. Employee-paid lines are "To reimburse". The first row of a request starts as Company and each new row copies the row above, and vendor memory remembers who paid last time (travel D-057, D-078). The travel app's "Suggested payment account" CSV column is dropped, because "Company" does not say which account paid.
- **Options considered:** no default, so every row needs a choice (more clicks); the default Employee (Max has not said which is more common).
- **Where a change goes:** `FIRST_ROW_PAID_BY` in `defaults.ts`; `CSV_COLUMNS` in `csv.ts`.

## P-024. Categories: the Other description and who confirmed a category

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** Choosing Other needs a short description of the category (the form's "Other: ____"), kept apart from "what was bought and why". Each line records who last confirmed or changed its category (the approver when approving, or the administrator later). The CSV has a "Category confirmed by" column, empty when only the employee has suggested the category. Choosing another category clears the description. The approver or administrator can confirm or change categories while a request is Awaiting approval, Approved or Submitted (`CONFIRMABLE_STATUSES` in `statuses.ts`); approving confirms every category shown. The administrator's change after submission is saved in the app, but the CSV already in the folder keeps the category as submitted.
- **Options considered:** rewriting the CSV after processing (a second write into Accounting, travel D-050 rejected the same idea); no record of who confirmed (Max asked for confirm or change by the approver or administrator).
- **Where a change goes:** `CategoryOther` and `CategoryConfirmedBy` in `docs/DATA_MODEL.md`; `confirmCategories` in the data services.

## P-025. Suggested QuickBooks accounts: names only, Unverified

- **Date:** 2026-09-30
- **Status:** **Replaced in part 2026-10-01 by P-038**: Max supplied the account numbers and names. The class column is still not carried over. The text below is the first build's.
- **Changed 2026-11-16 (P-052, P-056):** the app now stores a QuickBooks class, and an account chosen from the full list, on each line, in the Ledger. The CSV in a request folder is unchanged.
- **Earlier status:** Provisional (Claude, awaiting Max). The mapping was **Unverified, to confirm with Max**.
- **Decision:** Plain account names without numbers: R&D Materials and Supplies; Advertising and Marketing; Computer and Software; Office Supplies; Training and Education; Shipping and Postage; Insurance; and none for Other (the administrator decides). Claude cannot look up the chart of accounts, because the QuickBooks connector is not used and account names in the travel repository cover travel only. Invented account numbers would look verified, so none are given. The CSV's "Suggested payment account" and "Suggested class" columns of the travel app are not carried over.
- **Options considered:** numbers with names (would be invented); leaving the column empty (Max asked for a suggestion); a class from the project code (the travel app's D-050 list maps a trip purpose, not a grant code; Max asked only for the grant code in the CSV).
- **Where a change goes:** `CATEGORIES[]` (its account fields) and `QUICKBOOKS_MAPPING_STATUS` in `purchaseRules.ts`.

## P-026. Naming and the CSV columns

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** Request number `PR-0042`. Folder `YYYY-MM-DD_Employee-Name_Business-Purpose_PR-0042` using the earliest purchase date, `_R2` for resubmissions. The CSV is `PR-0042_Purchases.csv` (`PR-0042_R2_Purchases.csv`). Columns (31 since 2026-10-01, P-037 to P-039): Request, Row, Date, Vendor, What was bought and why, Item link, Category, Category confirmed by, QuickBooks account (the number and exact name, or "Administrator decides"), Amount, Who bought, Who paid, Reimbursable, Project or grant code, Approval status, Bought before approval, Approved by, Approved on, Quote files, Receipt files, No-quote reason, No-receipt reason, No-link reason, Warnings, Submission, Submitted by, Submitted on, Department, Purchase dates, Business purpose, Certified by. "Certified by" is the employee who ticked the certification, also when the approver bought; "Submitted by" is whoever submitted, the approver when the approver bought. A cell that starts with = + - @ is written with a leading apostrophe, so a spreadsheet never runs it. The category is the category as submitted; "Approved by" names the approver (or the requester, marked self-approved).
- **Options considered:** filing by the submission date (an old purchase submitted late would land in the wrong year); splitting the CSV in two (Max prefers one CSV, travel D-045).
- **Where a change goes:** `naming.ts`, `CSV_COLUMNS` in `csv.ts`, `docs/STRATEGY.md` section 7.

## P-027. Who can edit a request, and when

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Changed 2026-10-01 (P-037, P-040):** when the approver buys, an Approved request is locked to the employee; it is the approver's to change.
- **Decision:** The employee can edit a request that is Draft, Returned or Approved. A request that is Awaiting approval, Submitted or Processed is locked (travel D-042). An Approved request stays editable because receipts and real prices arrive after the approval; P-019 keeps the approval honest. Returning a request after processing keeps its approval if nothing changed beyond P-019's allowance.
- **Options considered:** lock after approval (receipts could not be attached); reopen approval on any edit (too many approvals).
- **Where a change goes:** `isEditable` in `statuses.ts`.

## P-028. Certification only at Submit

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Changed 2026-10-01 (P-041):** this holds for a request the employee buys. When the approver buys, the employee ticks it when sending the request, because the employee submits nothing later.
- **Decision:** The certification is ticked at Submit, not when a request is sent for approval. Sending for approval needs no tick, because planned purchases have not been made or reimbursed yet; the certification covers what was actually bought.
- **Options considered:** certifying at both steps (two ticks; the sentence talks about purchases that "have not been reimbursed elsewhere").
- **Where a change goes:** `sendForApproval` in the data services and the send dialog.

## P-029. Accepted risk: an employee could mark their own request Approved in SharePoint

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max); follows travel D-002
- **Decision:** Employees can edit their own list items directly (travel D-002), so someone could set their own request to Approved outside the app. The administrator's review and SharePoint version history are the control, as in travel, and the submission email and CSV name the approver and the approval time. Revisit at the security review.
- **Options considered:** a tamper check that compares the approval with the approver's own records (needs the approval stored where employees cannot write; a fourth list and a second permission model); accepting the risk as in travel.
- **Also:** the approval record's earlier approvals are as editable as the rest of the record; editing them can only hide a bought-before-approval flag, not approve anything.
- **Where a change goes:** a security review item in `docs/STATUS.md`.

## P-030. Needs attention covers approval emails

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** An approval request whose email was not sent within 30 minutes, or whose sending failed, appears under Needs attention like a failed package, with Retry. Only the newest approval request of a request that is still Awaiting approval, and the newest package of a request that is still Submitted, are listed: once the request has moved on (approved in the app anyway, returned, processed) a stuck submission no longer matters and is not shown. The sidebar shows a count on **Approvals** (requests awaiting approval, plus, since P-037, the approved requests the signed-in approver has to buy), **Requests to process** and **Needs attention**. Retry (on the request page, reached from the Needs attention list) works only on a submission that failed or has not changed for 30 minutes, that is the newest of its kind, while its request is still Awaiting approval (an approval email) or Submitted (a package); otherwise it is refused, so an old approval email cannot be sent again for a request that has moved on. The request page shows each Retry button exactly when that rule allows it. The 30 minutes are counted from the submission's last change (SharePoint's Modified), so a Retry starts them again and a second Retry is not offered at once.
- **Options considered:** leaving approval emails unmonitored (an unnoticed failed email would stall a purchase); listing every failed submission for ever (old failures would bury the current ones).
- **Where a change goes:** `adminData.ts` (`stuckSubmissions`), the Needs attention page.

## P-031. Preview data is fictional

- **Date:** 2026-09-30
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** The preview's people are Jane Doe (employee), Sam Lee (employee) and Max Wamsley (administrator and approver) at `example.com`, as in travel; vendors are made up; sample receipts are generated and stamped "synthetic sample for testing". Note that Max Wamsley is a real person's name already used in the travel app's sample data; no real address or data is used.
- **Where a change goes:** `app/src/data/mock/sampleData.ts`.

## P-032. Screens: how approval shows to the employee and to the approver

- **Date:** 2026-10-01
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** The request is made in three steps, as in travel: Details, Purchases and Review. The Purchases step has the drop box (with a Receipts or invoices / Quotes switch), the grid and a **Vendor totals** table that shows, for each vendor, the total, whether it needs approval, and whether it has a quote. The Review step lists what to fix, then a card for the approval (what needs approval, and what changed since it was approved). The header has one main button, labelled for the step that applies (Send for approval or Submit request), and disabled while a blocking problem remains. The files panel sits beside the grid only when the page is wide enough for the whole grid; otherwise it is a slide-over, and the row menu stays reachable when the grid scrolls sideways. The "No quote: say why" box appears on the first row of a vendor total of $500 or more while the request is waiting to be sent, and the "No receipt" box appears once approval is done. A request that is Approved opens again for receipts and real prices (P-027). The administrator's side has an **Approvals** page (requests awaiting approval), and one request page with tabs (Purchases, Vendor totals, Approval email, Submission email, CSV file, Folder contents). While a request awaits approval, each category there is a drop-down; Approve confirms the categories shown, says how many were changed, and takes an optional note; Return needs a note. Each attached file on the Purchases tab opens in a preview, so the approver can read the quote (in SharePoint this relies on the Owners being able to read the rows' attachments, which is Unverified). A returned request says who returned it (approver or administrator) and shows the note. Most wording is in `messages.ts` and `content/instructions.ts`; some labels and hints are in the screens themselves.
- **Options considered:** one screen for everything (a long page to scroll on a laptop); the approver approving each line (Max decided approval is by request; thresholds count by vendor total, P-016); a separate approver app (a second web part).
- **Where a change goes:** `app/src/ui/` (`RequestWorkspace.tsx`, `PurchaseGrid.tsx`, `VendorTotals.tsx`, `pages/admin/AdminRequestPage.tsx`); screenshots in `docs/prototype/`.

## P-033. Accepted risk: an employee can make the flow send an approval email

- **Date:** 2026-10-01
- **Status:** Provisional (Claude, awaiting Max); follows P-029
- **Decision:** Employees can create and edit their own Purchase Submissions items (travel D-002). So an employee could create an item of type Approval request, status Ready, with any subject and summary, and the flow would email every Owner from the administrator's mailbox. What stays safe: the summary is escaped, so it cannot hold markup; the recipients and the link in the email are fixed in the package; nothing is created in the destination folders. What it allows: a misleading message to the Owners, such as a fake approval request. It is not a way to approve a purchase. Accepted for the pilot; look again at the security review.
- **Options considered:** (A) accept it, as built; (B) the flow writes the subject itself from fixed columns and adds a fixed line saying the summary was written by the requester's app session (the app's "Approval email" tab would need the same line); (C) keep approval requests in a list employees cannot write to (a fourth list and a second permission model, as in P-029).
- **Where a change goes:** the approval branch in `app/src/export/flowPackage.ts`, `email.ts`, and the "Approval email" tab in `AdminRequestPage.tsx`.

## P-034. Integrity rules the services enforce

- **Date:** 2026-10-01
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** The app cannot stop an employee editing their own SharePoint items (travel D-002), so the services check what they can, and the rest is left visible in version history. (1) Approve is refused if the vendor totals that need approval no longer match what was sent (P-019). (2) A row or a submission counts for a request only if the request's owner created it; anyone can type another person's request number into a new item, and such an item is ignored. (3) Retry is limited to a failed or stuck submission that is the newest of its kind while its request is still at that step (P-030). (4) A row holds its own receipt or points at another row's, never both (P-021). (5) A file with no recorded kind is a quote (P-021). (6) The request number shown is made from the item's ID, not from the editable column. (7) The services clear the approver, approval date, approval note or return stage only when there is one to clear: not on a first send, not on approving a request that was never returned, not on returning one that was never approved (those clears are Unverified, question 23). (8) Stored approval keys are recomputed from the stored vendor names with the current matching rule, so changing the rule at the policy stage does not orphan a pending approval. (9) "Not finished within 30 minutes" is counted from the submission's last change (P-030).
- **Options considered:** leaving these to the administrator's review (each is a way for a mistaken or dishonest edit to look like an honest record); a tamper check against a second list (P-029's option B).
- **Where a change goes:** `serviceRules.ts`, `SharePointDataService.ts`, `MockDataService.ts`, `mapping.ts`, `matchesWhatWasSent` in `purchaseRules.ts`.

## P-035. Typing, pasting and saving limits

- **Date:** 2026-10-01
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** An amount takes a comma only as a thousands separator ("1,234.56"); "12,50" is refused rather than read as 1,250.00. Amounts above $10,000,000.00 are refused. A date must be a real date in 2000 to 2099 (a date box typed as 101426 can hold year 0026). Pasting from a spreadsheet reads tab-separated text with quoted cells, in the grid's column order, with dates like 2026-10-14, 10/14/2026 or Oct 14, 2026; rows that do not fit and cells that cannot be read are skipped, and one message says how many and why. Text is cut at 255 characters. Changes save about half a second after the last keystroke, one save after another; Send for approval and Submit wait for every save to finish and stop with a message if one failed. Closing or reloading the page with something unsaved asks the browser to confirm first and tries to save it; leaving at once, within about a tenth of a second of typing, can still lose the last characters. A very long word with no spaces breaks at the edge of its box instead of widening the page.
- **Options considered:** reading "12,50" as 12.50 (ambiguous with thousands); no upper limit on amounts; a date window of a year around today (a purchase may be filed late); growing the grid to fit pasted rows (more risk of unintended rows).
- **Where a change goes:** `money.ts`, `dates.ts`, `app/src/ui/pasteParse.ts`, `PurchaseGrid.tsx`, `RequestWorkspace.tsx`.

## P-036. After approval, only vendor amounts are re-checked

- **Date:** 2026-10-01
- **Status:** Provisional (Claude, awaiting Max)
- **Decision:** What is recorded when the approver approves is each vendor total of $500 or more (P-019). After approval, an employee can still change the business purpose, the project or grant code and the suggested categories, delete rows, and remove a quote; none of that sends the request back for approval. The submission email and the CSV show the purpose and code as submitted, and the approver's name and time. This is a gap found by review, not a rule Max asked for.
- **Options considered:** also record the business purpose and project or grant code with the approval, treat a change as "changed since approval", and warn the administrator in the submission email (a typo fix would also trigger it); lock a request once approved (receipts and real prices could not be attached, P-027).
- **Recommendation:** record both with the approval and warn the administrator. Not built: it changes what "approved" means, so it waits for Max (question 22).
- **Where a change goes:** `ApprovalRecord` in `types.ts`, `approvalState` in `purchaseRules.ts`, `submission.ts` and `email.ts`.

---

## The approver buys: Max's decisions of 2026-10-01 and the details built from them

Max said that about 95% of purchases are bought by the person who approves them, and asked for that to be the default. He answered questions 24 to 29 on 2026-10-01. These six entries record it. Where a detail is Claude's, the entry says Provisional (Claude).

## P-037. Who buys: the approver, by default, chosen on each request

- **Date:** 2026-10-01
- **Status:** Decided (Max): the approver buys by default; question 24, "do recommended" (his words: "this process is correct"). The details marked Provisional (Claude) are Claude's.
- **Decision:** Each request has "Who buys this?" with **The approver buys it** (the default) and **I will buy it myself**. The employee chooses while the request is a Draft or Returned. When the approver buys: the employee enters what to buy (vendor, what and why, estimated amount, category, the item link, and a quote at $500 or more) and sends it with the certification (P-041). Every such request goes to the approver, whatever the amount, because the approver has to act on it. The approver approves, buys, corrects the actual amounts, attaches the receipt and chooses **Mark purchased**; the app then builds the folder and CSV as it does after a submit (P-040). The employee submits nothing. The $500 approval threshold (P-005), the 10% rule (P-019) and the bought-before-approval flag (P-017) apply only to a request the employee buys, which works as the first build did. The quote rule at $500 or more (P-015) applies to both. "Who paid" is not asked when the approver buys: the company pays every row, the totals and the CSV count it so whatever is stored, and "To reimburse" is $0.00.
- **Provisional (Claude):** the buyer is chosen only while the request is a Draft or Returned; the services refuse a change at any other status, and the screen locks the choice once the request has been approved. Changing it on a returned request takes back any approval the request held (a request returned at processing keeps its approval), so it goes through approval again; a bought-before-approval flag goes when the approver will buy. Rows keep what the employee chose for "who paid", which comes back if the buyer is changed back. After the approval, a request the approver buys stays Approved however the amounts change when the approver buys (the 10% rule protects the approver from the employee; here the approver is the buyer). A request the approver bought is shown as **Purchased** where the status is Submitted. The bought-before-approval flag is never set for it.
- **Options considered (question 24):** A. a per-request choice, the approver as the default (chosen); B. one setting for the whole site; C. keep the first build's flow and treat an approver purchase as an exception. A keeps the 5% where an employee buys working as before, and the default means the usual case needs no extra click.
- **Where a change goes:** `BUYER_OPTIONS`, `DEFAULT_BUYER`, `approvalThresholdCents` in `purchaseRules.ts`; `statuses.ts`; both data services; `docs/DATA_MODEL.md` (the Buyer column).

## P-038. Categories are the QuickBooks accounts

- **Date:** 2026-10-01
- **Status:** Decided (Max): the accounts (question 1, "B", supplied in his message after he read the account list himself) and the 13-category list (question 27, yes). Equipment and Other, and the Mark processed hold, are Provisional (Claude). Claude did not open the account file.
- **Changed 2026-11-16 (P-052, P-056):** the app now stores a QuickBooks class, and an account chosen from the full list, on each line, in the Ledger. The CSV in a request folder is unchanged.
- **Decision:** The 13 categories carry the exact QuickBooks account names, so the employee's choice is the account: R&D Materials & Supplies 6182; Equipment 6175 (the administrator decides whether it is expensed or capitalized to 1415 Fixed Assets:Equipment); Advertising/Marketing/Website 6500; Computer, H/W & S/W Supplies 6178; Office Supplies 6180; Training and Education 6155; Shipping/Postage 6184; Business Insurance 6215; Dues and Subscriptions 6150; Telephone/Internet 6185; Repairs & maintenance 6170; Professional Services 6050; Other (no account). Max's message also corrected four of the first build's suggested names and added four categories (Dues and Subscriptions, Telephone/Internet, Repairs & maintenance, Professional Services), and split "R&D Materials & Supplies / Equipment" into two. The CSV has one column, "QuickBooks account", with the number and exact name. There is no class column (P-025). The accounts are labelled "from the May 1, 2026 account list" in the code. **Compared on 2026-10-01** with the account list Max pasted in his next message (text and a picture; the export date of that list was not stated): all 12 account numbers and names match, and 1415 Fixed Assets:Equipment exists. **Re-export the account list and compare it with `purchaseRules.ts` once more before go-live** if the chart of accounts has changed since (`docs/CHECKPOINT.md` step 35). Accounts in the list that no category covers (for example 9300 Patent Expenses, 6160 Facilities Rent, 6190 Utilities, 6220 Business Meals w/Clients, 6230 Business licenses, 6510 Entertainment, 6535 Business Gifts, 6540 Contributions/Donations, 6055 Subconsultants/Subawardees) are reached through Other, for the administrator to decide; Max approved the 13 categories (question 27), so none was added.
- **Provisional (Claude):** Equipment shows its account 6175 with a note that the administrator decides whether to expense it or capitalize it to 1415 Fixed Assets:Equipment, and Other shows "Administrator decides" where an account would be. Approving confirms the categories shown, so a request the approver buys is confirmed at approval; a request nobody approved (an employee-bought request under $500) is refused at **Mark processed** while a row in either category is unconfirmed, and the administrator uses Confirm categories first. The line between expensing and capitalizing equipment is left to the purchasing policy (the last stage).
- **Options considered:** keep the first build's eight categories with suggested names (Max supplied the accounts, so no longer needed); several accounts per category with a second choice (more clicks).
- **Where a change goes:** `CATEGORIES` and `QUICKBOOKS_MAPPING_STATUS` in `purchaseRules.ts`; `rowsToReview` in `serviceRules.ts`. The CSV column is named exactly "QuickBooks account"; where the accounts come from is shown on the administrator's CSV tab.

## P-039. The item link

- **Date:** 2026-10-01
- **Status:** Decided (Max): question 25 (the employee also gives the web page of the item) and question 28, option A. The checks below are Provisional (Claude).
- **Decision:** Each row has an **Item link** (the web page of the item) and, if there is none, a short **No-link reason** ("No web page: say why"). When the approver buys, each row needs one or the other before the request can be sent. When the employee buys, it is optional.
- **Provisional (Claude):** the link is stored in a plain-text column and kept whole; one longer than 2,000 characters is refused, never cut, because a cut address opens another page. Only an address that starts http:// or https://, has a dotted host name, has no spaces and carries no user name or password is shown as a clickable link (opening in a new tab); anything else is shown as plain text and refused at validation. The CSV carries the link and the reason (a cell that starts with = + - @ is escaped). The emails do not carry the link. Because the list text can be edited directly (travel D-002), this is the only place stored text becomes a link.
- **Where a change goes:** `safeLink`, `ITEM_LINK_MAX_LENGTH`, `NO_LINK_REASONS` in `purchaseRules.ts`; `validation.ts`; the grid.

## P-040. The approver buys: edits, the rows as sent, Mark purchased

- **Date:** 2026-10-01
- **Status:** Decided (Max): question 25, option A (the approver attaches the receipt and chooses Mark purchased) and question 29, option A (the approver may change everything and add or remove rows, and the rows as sent are kept). The rest is Provisional (Claude).
- **Decision:** After approving, the approver opens the request (**Open to buy**) and may change every row, add or remove rows (shipping, tax) and attach the receipts and invoices. When the rows are complete, **Mark purchased** builds the folder and CSV and emails the administrator, as a submit does. The rows as the employee sent them are kept with the approval record and shown on the request page next to what was bought ("As sent for approval"), so the administrator sees what changed.
- **Provisional (Claude):** the Owner who approved the request is the one who buys and finishes it; another administrator can view it but not change its rows, attach files to it or mark it purchased. **Any administrator can return it to the employee** (Max, 2026-10-01, question 31: "should be able to return it"), so a request is never stuck when the approver cannot act; it is refused while rows the approver added would be left behind (P-042). The approver does not change the request's header (business purpose, department, project or grant code): that is the employee's, and the approver returns the request if it is wrong. The category the approver chooses while buying counts as confirmed by them. The package's submitter is the approver; the certification is the employee's (P-041). The approver's page for a request waiting to be bought is the Approvals page's **To buy** list.
- **Options considered:** the employee attaches the receipt later (question 25, B: the employee has a step only the approver can trigger); the receipts go through the existing receipt filing (C: the folder would hold only the CSV); the approver edits amounts only (question 29, B: shipping and tax rows could not be added).
- **Where a change goes:** `markPurchased`, `requestForChange` and `mayBuy` in the data services and `statuses.ts`; `SentRowsCard.tsx`; `AdminRequestPage.tsx`.

## P-041. Certification when the approver buys

- **Date:** 2026-10-01
- **Status:** Decided (Max): question 26, option A (the employee ticks it when sending the request). The storage and the check are Provisional (Claude).
- **Decision:** The sentence is the same (P-010). For a request the approver buys, the employee ticks it in the send dialog, and Send stays disabled until it is ticked. For a request the employee buys it stays at Submit (P-028).
- **Provisional (Claude):** the sentence is kept on the approval request (Purchase Submissions item), with the employee's account. **Mark purchased** reads it from the newest approval request and refuses to build the package if it is missing or is not the exact sentence, telling the approver to return the request so the employee can send it again with the tick. The submission email and the CSV name the employee as certifying. Accepted risk, of the same kind as P-029: the employee can edit their own approval request item directly in SharePoint, so the stored sentence is only as honest as that item; the exact-sentence check and the version history are the controls. Revisit at the security review.
- **Where a change goes:** `sendForApproval` and `markPurchased` in the data services; `employeeCertification` in `serviceRules.ts`; the send dialog.

## P-042. Integrity and return rules when the approver buys

- **Date:** 2026-10-01
- **Status:** Provisional (Claude, awaiting Max). Follows from P-037 and P-040; not asked.
- **Decision:** (1) A row or a submission counts for a request if its owner made it, or, for a request the approver buys, if the approver recorded on the request made it (P-034 widened; the rule stays "a request's rows are made by people with a stake in it"). (2) SharePoint shows people only the items they created, so the employee does not see the rows the approver adds; receipts the approver attaches to a row the employee made stay visible to them. The employee's list shows the stored request total, which includes the added rows, and the request page adds up only the rows the employee can see. Accepted, to be checked at the checkpoint (Unverified; `docs/CHECKPOINT.md` step 33, Checks 7 and 8). The preview cannot show this: its mock service returns every row. (3) Any administrator can return an Approved request to the employee (the approval is taken back); this is refused while rows the approver added exist, because they would stop counting once the approval is taken back: the approver deletes them first. (4) The administrator's return at processing sends a request the approver bought back to the approver (status Approved), not to the employee; Mark purchased then builds the folder again (`_R2`). (5) When the approver buys, "Who paid" is forced to the company at every write and in the totals and the CSV, and a hidden "Who paid" suggestion (from vendor memory or the receipt reader) never blocks a row. (6) Mark purchased, and changing the rows or files, are refused unless the person is an administrator and the one who approved the request; returning the request to the employee is open to any administrator, and refused while rows the approver added would be left behind (the message names the approver, who deletes them).
- **Known limits (reviews, 2026-10-01), not fixed:** (a) if two Owners are involved (one approves and buys, the approval is returned, another approves and buys again), the first Owner's package stops counting for the request, so the second package's email loses its "This replaces the earlier folder" line; (b) if the recorded approver is blank or can no longer act, any administrator can return the request (question 31, answered), but nobody else can buy it, and a return is refused while rows the approver added exist, until the approver deletes them; (c) the approval record keeps every row as sent, including its item link, in one multi-line column; whether a request with about thirty rows with very long links fits is Unverified (the send fails closed and leaves a stalled item for the next try); (d) a row the employee dated today while the approver was to buy keeps that date if the employee then chooses to buy it themselves, and a later send can flag it as bought before approval, a warning the employee can still send; (e) added 2026-10-01 from a reading of `flowPackage.ts`: the step that claims a submission (`Claim_the_submission`) runs outside the Package and On_failure scopes, so a failure there sends no failure email (Power Automate may still tell the flow owner; Unverified); (f) the flow names each copied file from the attachment name as stored, without cleaning it (the app sets the names, so only a direct SharePoint edit could change them; SharePoint itself limits the characters in an attachment name, Unverified). Both are low risk and were left alone while the install checkpoint runs (question 33).
- **Options considered:** let the employee see the approver's rows (a second permission model or a copy of the rows on the request: more code and a copy to keep true); let any Owner buy (then the recorded approver no longer says who bought); send a processing return of an approver purchase to the employee (the employee cannot change what the approver bought).
- **Where a change goes:** `serviceRules.ts` (`authorsOf`, `returnStageFor`, `statusAfterReturn`, `buyRefusal`), both data services, `suggestions.ts` (`visibleSuggestions`).

## P-043. The checkpoint is done on the real Forms and Apps site, with the Test flow first

- **Date:** 2026-10-01
- **Status:** Decided (Max, 2026-10-01: "I don't want a test site I want to go straight into making the site for all forms"). The safeguards are Provisional (Claude).
- **Decision:** The first install (`docs/CHECKPOINT.md`) is made on the new shared site `/sites/FormsandApps` (a Communication site, named people as Owners; P-007, travel D-075), not on a throwaway test site. Claude had recommended a throwaway site, so that test lists and people would not end up on the real site; Max chose the real site.
- **Provisional (Claude):** the flow imported first is still the **Test** package (folders go to the site's own Documents library, P-008), so nothing is written to the Accounting folder until the checkpoint passes. Part 8 of the checkpoint then turns the Test flow off, deletes the test items and the `Purchases_Test` folder, makes and imports the **Live** package, and watches one request arrive. Two flows must never be on together, because both watch the same Purchase Submissions list. Test requests use up request numbers on the real lists, so the first real request is not PR-0001. The approvers are the Owners at the time the package is made (P-018), so the Owners are set before the packages are made.
- **Where a change goes:** `docs/CHECKPOINT.md`, `docs/SOP.md` B8 and B9.

## P-044. The purchasing policy: scope and the new rules (draft R0)

- **Date:** 2026-10-01
- **Status:** Decided (Max, 2026-10-01, in the policy workshop). The draft is `docs/POLICY.md`; it is not adopted. Details marked Provisional (Claude) are Claude's drafting choices.
- **Decision:** (1) Claude drafts the policy in Max's style without reading the existing company policies (Max: "I want you to draft it yourself"). (2) A short section on grant-funded purchases: the project or grant code is required, the approver checks the purchase is allowable under the award, and the award terms rule. (3) One approval tier: $500 (P-005); no second approver and no extra quote tier. (4) **Equipment over $5,000 per item bought with grant funds needs prior written approval from the NSF program officer.** The $5,000 is only a grant rule. Equipment in QuickBooks has no minimum cost (Max: "equipment on Intuit can be any cost"), so there is no capitalization threshold in the policy; the administrator still decides how it is booked. This closes question 32. (5) Employee-paid purchases: the company card or an invoice is the default; an employee may buy and be reimbursed, with approval as in P-005, receipts, and submission within 30 days of the purchase date (the 30 days is Claude's recommendation, accepted by Max's "agree with 5").
- **Provisional (Claude):** the policy applies to employees and anyone who buys for Clarus; prohibited purchases are personal items, anything reimbursed elsewhere, gifts and entertainment without the CEO's written approval, and splitting a purchase to avoid a threshold; the CEO may approve exceptions in writing and only the CEO changes the policy. Two placeholders remain: the effective date and the record retention period.
- **Not yet in the app:** the $5,000 grant rule and the 30-day deadline are in the policy only. The app does not check them (the approver is the control). A warning for Equipment rows of $5,000 or more on a request with a grant code, and a late-submission warning, are possible later changes to `purchaseRules.ts` and need Max's yes.
- **Where a change goes:** `docs/POLICY.md`, the Word copy in `Purchase Requests / SOP and Policy`, and `purchaseRules.ts` if the app is to enforce more.

## P-045. A Microsoft Forms quiz so every employee shows they understand the SOP

- **Date:** 2026-10-01
- **Status:** Decided (Max, 2026-10-01). The questions are Claude's drafting and are Draft R0 until Max has read them.
- **Decision:** (1) A **Microsoft Forms quiz**, not a page in the app and not a handout (Max chose option A). (2) **15 questions, 14 correct to pass** (Max). (3) **Anyone can take it, and the completion is emailed** (Max: "Anyone can take and submit it. I want an email confirmation that they completed it"). Max sends the link out by hand. (4) The link to the quiz goes in the SOP, and Max will put links to the SOP and the training on the Forms and Apps site home page. (5) **Claude does not make the Form. A second Claude chat that drives Max's browser builds it** from `docs/TRAINING_QUIZ.md`, which holds the instructions, the 15 questions, the answer key, the feedback lines and the home page steps. Max signs in and approves the home page publish; nothing else is asked of him. No importable file for Forms is known (Unverified).
- **Provisional (Claude):** the Form is limited to people in the company, with names recorded, so that the completion record and the email receipt work (Max said "anyone"; if he meant people outside the company, change this one setting). Retakes are allowed and the correct answers are shown after each attempt. The Form emails Max for each response, and the respondent for a receipt, if Forms offers both (Unverified). The quiz covers only what the app and the SOP do today: the 30-day deadline and the $5,000 grant equipment approval wait for the adopted policy, when two questions can be added and the count and pass mark are Max's decision again. The answer key stays in the repository and is never saved to the SharePoint folder employees can open.
- **Checks made:** a fresh agent took the quiz using only SOP Part A and got 15 of 15, which found three stems to reword (Q2, Q8, Q12); a second agent checked every answer against the code and found two more (Q4 needed "The approver will buy it", Q9 needed "What should you do?" because changing the date works in the app when no receipt is attached). Option lengths were evened out so that the longest option is not always right. Q11 depends on the SOP's gloss "recurring software goes under Dues and Subscriptions", which is Claude's wording and not yet confirmed by Max.
- **Not verified:** how Forms behaves (quiz scoring, option comments, recording names, email receipts and notifications, Quick import). All of it is Unverified, since Microsoft's documentation is blocked here; the build instructions say to stop and report if a screen does not match.
- **Where a change goes:** the questions in `docs/TRAINING_QUIZ.md` first, then the Form. Whoever changes `purchaseRules.ts`, the Instructions text or the SOP checks the quiz (the drift rule is in the quiz file, section 6).


## P-046. A separate chat helps enter processed requests in QuickBooks

- **Date:** 2026-10-05
- **Status:** Decided (Max asked for it, 2026-10-05). How it works is open: the five first questions are in the briefing.
- **Decision:** One separate Claude chat, outside the app, helps Max (administrator) enter each processed purchase request in QuickBooks. `docs/QUICKBOOKS_HANDOFF.md` is the briefing Max pastes into it. It carries the folder and CSV format, the 13 category accounts, what each CSV column means, the existing process it must fit (SOP B4, `Clarus_Accounting_SOP.md`, the receipt skill), the hard rules and the first questions.
- **What does not change:** the app, the CSV and the flow still do not touch QuickBooks (P-025, P-038, `docs/STRATEGY.md` non-goals), and the build chat still does not use the QuickBooks connector. The new chat may write to QuickBooks only with Max's approval of each batch, starting with one test entry, and asks before any Microsoft 365 read.
- **Open (first batch, for Max and the new chat):** what "push" means (prepare an entry sheet, use the connector's import, or both), which account paid each row, how employee-paid rows are recorded, who decides Equipment and Other rows, and how duplicates and resubmissions are told apart.
- **Not verified:** what the QuickBooks connector can do. From tool names and one tool description (read 2026-10-05, no call made): its transaction import lists no account or attachment field and says it auto-categorizes, so it may not follow the 13-category mapping. All Unverified.
- **Where a change goes:** the briefing first. If a decision needs the app to change (a payment account or class column, a changed category), it goes to `app/src/export/csv.ts` or `app/src/domain/purchaseRules.ts` and then the records here.


## P-047. A visible attach button in the Files cell, and a quantity on every row

- **Date:** 2026-10-20
- **Status:** Decided (Max, 2026-10-20, after using the installed app: "do recommended" for both).
- **Decision:** (1) Each editable row's **Files** cell has a button that opens the file box directly: **+ Receipt** while the person buying attaches receipts, **+ Quote** while an employee sends a request the approver buys (employees attach quotes only), and a small **+** for another file once the row has one. A row that uses another row's receipt shows no button. The three-dot row menu keeps every choice it had. (2) A **Quantity** column (shown as **Qty**), a whole number from 1 to 999, 1 on a new row. **The Amount stays the total for the whole row** and is shown as **Total**: quantity changes no total, threshold, approval or vendor total. Quantity is in the CSV (new column, 32 in all, before Amount), on the review, administrator and "as sent" tables, and in the rows kept as sent.
- **Options considered:** for the files, separate Receipt and Quote columns (wider grid); for the quantity, Qty times price each equals the total (cleaner, but it changes pasting, the receipt reader and validation). Max took the recommendations.
- **Provisional (Claude):** Qty is left out of a spreadsheet paste, so a paste still means Date to Total; Ctrl+D copies it. A typed quantity that is not a whole number from 1 keeps the last good one. A new row, or a row made before the column existed, reads as 1. The package version is raised to 1.0.1.0 so the site takes the update, and Set-up (Check again) adds the Quantity column to the lines list.
- **Not verified:** that Set-up adds the column on the real site (the code does, and the in-memory fake of SharePoint tests it); how the new button looks in SharePoint's own page frame.
- **Where a change goes:** `AttachButton` and the Qty cell in `PurchaseGrid.tsx`; `domain/quantity.ts`; `schema.ts`, `mapping.ts`, `serviceRules.ts`; `csv.ts`.
- **Shipping and tax:** see P-048.


## P-048. Shipping and tax boxes in Open to buy

- **Date:** 2026-10-20
- **Status:** Decided (Max, 2026-10-20): the approver wants to make the amounts match the receipts, as two optional boxes rather than buttons ("two empty boxes that are optional to put info in"), per vendor and with the rules below ("recommended for both").
- **Decision:** While the approver buys (Open to buy), the **Vendor totals** card has two optional boxes for each vendor, **Shipping** and **Tax**. A box with an amount keeps one ordinary row for that vendor: **Shipping** in Shipping/Postage (6184), **Sales tax** in the category of that vendor's largest purchase that has one, with the vendor, the date of its first purchase and its receipt (the row shares it, shown as "Same as row N"), quantity 1, paid by the company. An emptied box, or 0, removes the row. The row is an ordinary row in the grid and the person buying can still change it. Each is its own line in the CSV and in QuickBooks, so the accounts stay right. The rows are labelled with a new `RowKind` column (`shipping` or `tax`, empty for a purchase), which is how a box finds its row again; the label changes no total, rule or file.
- **Provisional (Claude):** (superseded by P-049 on 2026-10-21: the boxes no longer wait for a receipt, and the new row has no pointer, because the vendor's receipt covers it) a box is greyed out until its vendor has a receipt attached to one of its rows; an amount that is not an amount makes no row and the box goes back to what is kept; an amount is read when the box is left or Enter is pressed, not while it is typed; the category of a tax row is chosen when the row is made and does not follow a later change to the purchases; the grid's "Add a row, such as shipping or tax" button is now **Add another row**, for anything else; only the approver buying sees the boxes (an employee who buys adds rows as before).
- **Known limits:** if the receipt a shipping or tax row shares is removed later, the row's "Same receipt as row" pointer breaks and Review flags it, as for any shared receipt. An employee who edits a list item directly could label their own row `shipping` or `tax`; the boxes would then change that row for its vendor, which only the person buying can see happen. A vendor with no name yet has no boxes.
- **Not verified:** that Set-up adds the Quantity and Row type columns on the real site (the code does, and the in-memory fake of SharePoint tests it); how the boxes look inside SharePoint's own page frame.
- **Where a change goes:** `domain/extraCharges.ts` (the rules, with tests), `VendorTotals.tsx` (the boxes), `setExtraCharge` in `RequestWorkspace.tsx`; the column in `schema.ts` and `mapping.ts`.


## P-049. One receipt covers all of a vendor's rows

- **Date:** 2026-10-21
- **Status:** Decided (Max, 2026-10-21): "I want each Vendor to only have one receipt. So if they put same Vendor down they just need one receipt across others." Of three options Max took the recommended one, A ("do recommended").
- **Decision:** Within one request, a receipt or invoice on any row of a vendor covers every row of that vendor, the way one quote already does (P-015). Vendors are matched exactly as the vendor totals match them (`vendorKey`: capitals, accents, spaces and punctuation ignored; "Amazon" and "Amazon.com" are two vendors). A row with no receipt of its own shows **Row N receipt** (N is the vendor's first row, in row order, that holds one); it is not asked for a receipt or a reason, on the employee's Submit or when the approver marks it purchased. A vendor with no receipt on any row still needs a receipt or a reason on each of its rows. More receipts per vendor are allowed, not required. The "Same receipt as row" choice in the row menu stays, but only for one receipt that covers rows with **different** vendor names (a typo, a trade name), and is not offered on a covered row. Existing pointers still work. The receipt is stored and copied to the package once, and a covered row's CSV "Receipt files" lists that copy.
- **Effects:** the shipping and tax boxes (P-048) no longer wait for a receipt and their rows carry no pointer; the vendor's receipt covers them whenever it is attached. Whether a vendor total "looks bought" (P-017) is unchanged, because it already asked whether any row of the vendor had a receipt.
- **Options considered:** B, the same but refusing a second receipt on another row of the vendor (cleanest data, but a vendor with two real orders in one request would need two requests); C, one receipt button on the vendor in Vendor totals (most visible, but the biggest change: the drop box that makes a row per file and the receipt reader would change).
- **Known limit:** a vendor with two separate orders can pass with a single receipt. The check is that the vendor has a receipt, not that it matches the amount. If the vendor's only receipt is removed, every row of that vendor needs a receipt or a reason again.
- **Where a change goes:** `vendorReceiptRow` and `receiptSourceRow` in `domain/receipts.ts` (every screen, check and the package follow it); `fileNamesForRow` in `domain/naming.ts`; the "Row N receipt" chips in `PurchaseGrid.tsx`, `AdminRequestPage.tsx` and the review table.


## P-050. The employee can unsend a request that is waiting for approval

- **Date:** 2026-11-09
- **Status:** Decided (Max, 2026-11-09: "agree" to all three recommendations).
- **Decision:** (1) Only the owner, and only while the request is **Awaiting approval**. (2) It becomes a **Draft**, editable and ready to send again, with nothing approved; what was sent and the earlier approvals stay in the record, and a resend is the next round (round 2). (3) **No new email**: the flow does not change. The request leaves the approver's Approvals list; an old email link opens a page that says the employee unsent it and offers no Approve or Return. The approval email already sent cannot be recalled. A request that is Draft with a round already recorded is how the app knows it was unsent, so there is no new column.
- **Refused with a plain message:** a request that was never sent, or the approver has approved or returned (the second of two actions at the same moment loses); anyone but the owner, administrators included.
- **Known limit:** SharePoint cannot make the check and the change one step, so an approval and an unsend at exactly the same moment could leave the request a Draft that still shows the approver's name. Both screens then treat it as a Draft and it can be sent again, which clears it.
- **Not done:** an Unsend button in the My requests list. The button is on the request page, one click from the list.
- **Where a change goes:** `unsendRequest` in the two data services, `notAllowed.unsendWhen`, the banner and dialog in `RequestWorkspace.tsx`, the banner in `AdminRequestPage.tsx`.

## P-051. An administrator can record a purchase they already made

- **Date:** 2026-11-09
- **Status:** Decided (Max, 2026-11-09: a new admin-side button; the same screen and folder as a normal request; your name as requester and buyer, no certification).
- **Decision:** A **Record a purchase** button at the top of the administrator's **Approvals** and **Requests to process** pages (employees never see it) starts a new request of the administrator's own that the approver buys. On its page the administrator adds rows, attaches the receipt (one per vendor covers the vendor, P-049), uses the shipping and tax boxes (P-048), and chooses **Record purchase**. It is checked as an approved purchase (receipts needed, no quote and no item link asked), has **no approval step and no certification**, and goes to processing like any purchase: a package submission, the folder with receipts and CSV in `Accounting/Purchases/Purchases_To_Process`, and the email to the administrator. Nothing is written until every check passes.
- **How it is marked:** the request is approved by the administrator as of the recording (the CSV shows "Approved by Max Wamsley (self-approved)"); its approval note is "Recorded by the administrator after buying."; the submission's certification sentence is "Recorded by the administrator after buying. No employee certification."; the CSV's "Certified by" says "Recorded by <name> (<email>)". No approval request is made, so no approval email is sent. The company is the payer of every row, as for any request the approver buys.
- **Provisional (Claude):** the button is on Approvals and Requests to process only. The administrator who recorded it can fix it and mark it purchased again if it is returned at processing (no employee certification is needed for a request they recorded and own). The status shown is Purchased, as when the approver buys.
- **Known limit:** an employee can edit their own list items directly (D-002), so one could write the "recorded" note on their own request; marking it purchased would then skip the employee's certification. The recorded rule also requires that the administrator is the request's owner and the one who approved it, which narrows this to a request that is already the administrator's.
- **Not verified:** the new request and its folder on the real site. Test it on the Test flow first.
- **Where a change goes:** `domain/recording.ts` (the rules), `recordPurchase` in the two data services, `RecordPurchaseButton.tsx`, recording mode in `RequestWorkspace.tsx`.

## P-052. The Ledger: bookkeepers work in the app, not in Excel

- **Date:** 2026-11-15 to 2026-11-16
- **Status:** Decided (Max, 2026-11-15 and 2026-11-16). He first asked for a live Excel and Markdown file the flow would add each purchase to; after Claude explained that the app cannot write to Excel and the flow could, he chose to keep everything in the app ("it might be a good idea to just have everything in the app so you dont have to go outside the app") and agreed to every recommendation below.
- **Decision:** A new **Ledger** page, for administrators and for the members of a new SharePoint group, **Purchase Bookkeepers**. It lists every purchase line of a request that has been bought and packaged (status Submitted or Processed), with filters Not posted, Posted and All, a search, the receipt links, and per line a **QuickBooks account**, a **class** and **Posted**. Bookkeepers can change only those three things. **Download Excel** builds a real .xlsx in the browser from the lines shown: no Excel connector, no Graph permission, nothing written to Excel by the flow. A bookkeeper who is not an administrator sees only the Ledger (and My requests) and opens on the Ledger.
- **Who is a bookkeeper:** a person in the SharePoint group **Purchase Bookkeepers**, which Max creates and gives Edit permission on the three lists (docs/UPDATE_1.0.3.0.md). The app asks SharePoint for the signed-in person's own groups; if that cannot be read, the person is not a bookkeeper. Internal people now; an outside bookkeeper would need a guest account (Unverified: depends on the tenant's external-sharing settings). No separate username and password is built: the app lives inside SharePoint, so everyone signs in with a Microsoft identity.
- **Stored on the line:** the existing Purchase Request Lines list gets five columns, added by Set-up: Ledger account, Ledger class, Posted, Posted by, Posted on (P-054; P-060 adds two more, Amount when posted and Ledger note). Employees can edit their own list items directly (D-002), so one could change those columns on their own line; the control is SharePoint version history, the Ledger showing who posted and when, and the backups (P-059). Accepted, as in P-029.
- **Options considered:** a live Excel workbook written by the flow (an Excel connection, a hand-made table, file locks, and nothing the app could show); a fourth list that only bookkeepers can write (a second permission model and a flow step to create its rows); Max's skill reading a Markdown file (the in-app Ledger and the download cover it).
- **Changed:** P-025 and P-038 said the class is a field the app does not set. The app now stores a class on each line, chosen in the Ledger. The CSV in each request folder still has the suggested account and no class: the class is chosen after the package is made.
- **Known limits:** a request returned after some of its lines were posted keeps the posted flags, while its rows can change; the bookkeeper sets such a line back to Not posted. The Ledger loads every line of every bought request, and SharePoint's 5,000-item list limit would apply (Unverified; years away at the current volume).
- **Where a change goes:** `domain/ledger.ts`, `domain/ledgerRows.ts`, `listLedger`, `updateLedgerEntry` and `setPosted` in the two data services, `ui/pages/admin/LedgerPage.tsx`, `export/ledgerExport.ts`.

---

## P-053. The account and class lists are QuickBooks' own, exported 2026-11-15

- **Date:** 2026-11-15
- **Status:** Decided (Max supplied both exports; the 12 category accounts matched).
- **Decision:** Max exported the QuickBooks Account List and the Class list on 2026-11-15 and sent both files. Claude read them (account number, name and type only; the balances in the Account List were not used and are not stored anywhere). **All 12 category accounts in `purchaseRules.ts` match the export exactly** (number and name), including 1415 Fixed Assets:Equipment, which the Equipment note names. Verified, 2026-11-15, against Max's file. Nothing was read from QuickBooks or Microsoft 365 by a connector.
- **Employee screens:** the category dropdowns now show the account number with the name, for example `6182 R&D Materials & Supplies`, so a choice reads as QuickBooks does. What is stored, and what the CSV and emails say, is unchanged. Other has no account and shows its name alone.
- **Where the lists live:** in `purchaseRules.ts` (`LEDGER_ACCOUNTS`, `LEDGER_CLASSES`), updated by a release when QuickBooks changes. An editable list in SharePoint was not chosen (more work for an almost unchanging list).
- **Where a change goes:** `purchaseRules.ts` and its tests.

---

## P-054. Which accounts and classes, and where they are stored

- **Date:** 2026-11-15 to 2026-11-16
- **Status:** Decided (Max: "recommended" for both choices).
- **Accounts: 56.** The 55 numbered Expense, Cost of Goods Sold and Other Expense accounts, plus 1415 Fixed Assets:Equipment (capitalized equipment). Left out: the nine accounts QuickBooks made without a number (Insurance, Office expenses, Purchases, Uncategorized Expense and so on), most of which duplicate numbered ones. A few of the 55 are unlikely for a purchase (payroll, depreciation); a bookkeeper simply does not choose them, and Max can ask for any to be removed. Sub-accounts show with their parent, as QuickBooks names them ("6052 Professional Services:Accounting Services").
- **Classes: 7 of the 9.** 1.01 NSF Phase 1 SBIR, 1.02 X Competition, 1.03 NSF Phase 2 SBIR, 2.0 Commercial, 5.0 Internal R&D, 8.0 Indirect Expenses and 9.0 Unallowable Expenses. Left out: the 1.0 Grants parent (a grant line always names its grant) and 3.0 Other Income (the app records spending). A grant class shows with its parent: `1.0 Grants:1.01 NSF Phase 1 SBIR`. **Unverified:** that QuickBooks shows it that way. Max to compare with one QuickBooks class dropdown.
- **Stored as the exact text** shown in QuickBooks, so what is posted is what was chosen even if a list is later renamed. Only items from the lists can be chosen; anything else typed into SharePoint is refused when posting.
- **Columns (lines list):** LedgerAccount, LedgerClass (text), LedgerPosted (yes/no), LedgerPostedBy, LedgerPostedOn (text, "YYYY-MM-DD HH:MM"). Set-up adds them and never changes or removes an existing column or value; a test builds a site as 1.0.2.0 left it, with requests at every stage, adds the columns, and proves nothing stored changed.

---

## P-055. The dropdowns: type to narrow, the likeliest choices first

- **Date:** 2026-11-16
- **Status:** Decided (Max: "I like that", layered; "as long as it doesn't make the code super complicated or make it slow or laggy").
- **Decision:** The account and class boxes open on a list stacked in layers, and typing narrows it (by number or by any word, in any case; every typed word must match). The layers, top to bottom; an item shows once, at the highest layer it qualifies for: **1. From this request** (the line's own category account; accounts only), **2. Used for this vendor before** (what the bookkeepers posted last time for the same vendor, matched the way vendor totals are), **3. Used most often** (the company's most posted, at most five), **4. Usual for Clarus** (Max's order, below), **5. All other accounts** (the rest, by number). Each layer has a heading in the list. A suggestion only decides the order: nothing is filled in by it, and the class is always the bookkeeper's choice. A line starts with its category's account shown as the account, and posting stores it.
- **Max's order, accounts (the "usual" layer, then the rest by number):** 6182 R&D Materials & Supplies, 6178 Computer H/W & S/W Supplies, 6180 Office Supplies, 6184 Shipping/Postage, 6150 Dues and Subscriptions, 6500 Advertising/Marketing/Website, 6175 Equipment, 1415 Fixed Assets:Equipment, 6215 Business Insurance, 6050 Professional Services, 6155 Training and Education, 6170 Repairs & maintenance, 6185 Telephone/Internet, 5050 COGS Expenses:Materials & Supplies. (Max's changes to Claude's first order: Equipment and Fixed Assets:Equipment moved down four places each; Business Insurance and Professional Services moved up three.)
- **Max's order, classes:** 5.0 Internal R&D, 1.01 NSF Phase 1 SBIR, 1.03 NSF Phase 2 SBIR, 1.02 X Competition, 8.0 Indirect Expenses, 2.0 Commercial, 9.0 Unallowable Expenses.
- **Speed:** see P-057.
- **Where a change goes:** `domain/ledgerSuggestions.ts` and the order in `purchaseRules.ts`.

---

## P-056. Posting rules

- **Date:** 2026-11-15 to 2026-11-16
- **Status:** Decided (Max, 2026-11-15: "Class is required for every QB item yes"; the Class warning setting in QuickBooks is on).
- **Decision:** A line cannot be marked **Posted** without an account and a class, both from the lists. Posting several lines is all or nothing: if one cannot be posted, none is, and the message names the line. A line already in the wanted state is left as it is, so the first poster stays on record. Posting records who and when. A **Posted** line is **locked**: its account and class cannot be changed until it is set back to Not posted, which keeps the account and class and clears who and when. Both bookkeepers and administrators can post and set back. A line is in the Ledger as soon as its request is bought and packaged, before the administrator marks the request processed (Posted is not Processed: Processed is the folder filed and the request closed; Posted is entered in QuickBooks).
- **Where a change goes:** `postProblem` and `entryChangeProblem` in `domain/ledger.ts`, `postWrites` in `serviceRules.ts`.

---

## P-057. Speed of the suggestions

- **Date:** 2026-11-16
- **Status:** Decided (Max asked that the layers not make the page slow).
- **Decision:** The history counts only the **500 most recently posted lines**, once when the page opens and after a posting, so it stays fast as years of data build up and follows recent practice. A box builds its list only when it is opened, and typing filters about 56 items already in memory: no request to SharePoint per keystroke. A unit test counts 5,000 posted lines once and builds and filters 1,000 dropdowns in a fraction of a second on a slow shared machine. The table draws 150 lines at a time ("Show more").
- **Where a change goes:** `LEDGER_HISTORY_LIMIT` in `purchaseRules.ts`.

---

## P-058. A permanent receipt archive, so receipt links keep working

- **Date:** 2026-11-15 to 2026-11-16
- **Status:** Decided (Max: option B, "recommended"). **A rule is relaxed with Max's approval:** until now the flow created folders and files only in `Purchases_To_Process` (and the `Purchases` folder itself).
- **Decision:** The Purchase Requests flow also copies each request's **receipts** (not the quotes or the CSV) into `Accounting/Purchases/Purchase_Receipts/<request folder name>/`, one level, one folder per request, never a year folder. The administrator files the request folder under its year as before, and the archive never moves, so the Ledger's receipt links keep working. The flow creates `Purchase_Receipts` once, creates the request's folder (reusing one left by an earlier attempt that stopped part-way), copies the receipts, then marks the submission Packaged and records the archive address in a new column, **Receipt archive link**, on the submission. It still creates only new files, never overwrites, moves or deletes, and the destination is fixed in the package (a Live package writes only under Accounting > Purchases; a Test package only in the test site's own library). Folder names for the archive are made the same way as the request folder's.
- **Links:** the Ledger builds each receipt's address from that column plus the file name, and uses it only if it is a plain web address. A request packaged before the archive existed has no archive address, so its links point at its request folder (marked "request folder"), which stop working once the folder is filed.
- **Bookkeepers' access:** they need read access to the Accounting > Purchases > Purchase_Receipts folder (Max's change in Microsoft 365).
- **Unverified:** that the connector's Create folder accepts the nested path, that the flow stays within Power Automate's nesting and action limits, and that the receipt content is read twice without trouble. All checked at the Test flow.
- **Where a change goes:** `export/flowPackage.ts` (`ARCHIVE_FOLDER_NAME`, `Archive_receipts`), `flow/FLOW.md`, `domain/ledgerRows.ts`.

---

## P-059. A nightly ledger backup flow

- **Date:** 2026-11-16
- **Status:** Decided (Max: "recommended", and the md file "in case something gets corrupted and we lose info"). **A rule is relaxed with Max's approval:** a second flow, and a second new place the flows write to.
- **Decision:** A second cloud flow, made by the Set-up page as its own import package (Test and Live), runs every night at **02:30 Central time**. It reads the Purchase Requests and Purchase Request Lines lists, keeps the lines of requests that are Submitted or Processed, and writes a **new dated pair of files**, `Ledger_<date>_<hhmm>.csv` and `.md`, into `Accounting/Purchases/Ledger_Backups/` (created on the first night). Each file holds, per line, the request and row, date, vendor, what was bought, category, quantity, amount, who paid, the QuickBooks account, class, Posted, posted by and posted on, and any no-receipt reason. **Nothing is overwritten, moved or deleted**: each night is a new pair. The CSV is protected against formulas as the app's CSV is; the Markdown table escapes pipes and line breaks. If a night fails, the administrator is emailed and nothing is changed.
- **Not built:** a Markdown log appended when each package is made (the nightly files already cover it, so no extra column on the submissions list); a live Excel workbook (P-052). The Markdown file is for safekeeping and for reading by an AI, not for posting.
- **Unverified:** the Recurrence time zone name, the Create CSV table action, reading up to 5,000 items, and a single list read past SharePoint's 5,000-item list view limit. All checked at the Test flow.
- **Where a change goes:** `export/backupFlow.ts`, `flow/FLOW.md`, `flow/example/backup_definition.json`.

---

## P-060. Ledger polish for the bookkeepers

- **Date:** 2026-11-17
- **Status:** Decided (Max: "do all of this", after the five recommended items and three optional ones were listed). Folded into version 1.0.3.0 because it is not installed yet.
- **Decision:**
  1. **A note on each line** (Ledger note, up to 255 characters). It saves when the box is left or Enter is pressed, and it can be written on a Posted line, because a note changes nothing that was posted.
  2. **A warning when a posted line changed.** The line's amount is recorded when it is marked Posted (Amount when posted) and cleared when it is set back. If the line's amount later differs, the row shows "Changed since posted: was $X, now $Y" and the page shows an amber banner with a button that lists only those lines. Only the amount is compared. A line posted before this existed has no recorded amount and is never flagged.
  3. **Apply to selected lines:** one account, one class, or both, given to every ticked line that is not Posted. All or nothing: every line is checked before any is written. Only what is chosen changes.
  4. **Show only** (Needs a class, Needs an account, Changed since posted, Administrator decides, with counts) and **Sort by** (request, vendor, purchase date, amount; ties keep the default order). **Administrator decides** is an amber tag on Equipment and Other lines whose category has not been confirmed by an administrator (P-038).
  5. **A count beside Ledger in the sidebar:** lines not yet Posted, refreshed when the page opens, every 60 seconds, and when the Ledger changes.
  6. **Documents:** `docs/LEDGER_QUICK_START.md` (one page), `docs/LEDGER_QUIZ.md` (eight questions for bookkeepers, draft for Max to approve), `docs/PROCESSING_SKILL_UPDATE.md` (draft text for Max's QuickBooks processing skill: the CSV has 32 columns, not 31; the Ledger, the archive and the class rule).
- **Not included:** guest access for bookkeepers outside Clarus (not recommended; a guest account is Max's Microsoft 365 decision).
- **Stored on the line:** two more columns on the Purchase Request Lines list, added by Set-up: Amount when posted (currency) and Ledger note (single line of text). Set-up now adds seven columns on that list in all (five in P-054). Employees can still edit their own items directly (P-029), so these are no more trustworthy than the other Ledger columns.
- **Backup:** the nightly CSV and Markdown gain two columns, Amount when posted and Note, so the import package changes and must be re-made from Set-up and re-imported (as the Purchase Requests flow already is for the archive).
- **Unverified:** the 60-second refresh and the "apply to selected" panel on a real site (checked in the preview with sample data only); that an administrator or bookkeeper can write the two new columns (the same permission as the other Ledger columns, so it follows P-054).
- **Where a change goes:** `domain/ledger.ts` (`changedSincePosted`, `needsAdministrator`, `filterLedger`, `sortLedgerBy`), `data/sharepoint/serviceRules.ts` (`bulkEntryWrites`, `postWrites`), `ui/pages/admin/LedgerPage.tsx`, `export/backupFlow.ts`.

---

## P-061. The bookkeeper TyWamsley is an Owner, not a group member

- **Date:** 2026-11-22
- **Status:** Decided (Max: "he can be an owner that is fine", after being told an Owner is also an approver).
- **Decision:** TyWamsley, who has a Clarus account, is added as an Owner of the Forms and Apps site rather than to the Purchase Bookkeepers group. He therefore has the Ledger and every administrator page, and is an approver. The Purchase Bookkeepers group (P-052) remains the way to give Ledger-only access to someone who must not approve.
- **Consequence:** the Purchase Requests flow package must be made again from Set-up and imported after any change of Owners, so the approval email reaches him (B9). The package made before he was added is not used.
- **Unverified:** that a second real person sees the Ledger lines; checked at the Test flow.
- **Where a change goes:** SharePoint site permissions (Max's Microsoft 365 change); `docs/SOP.md` Part D5.

---

## P-062. Delete a draft from My requests, and a color for each status

- **Date:** 2026-11-24
- **Status:** Decided (Max: asked for Delete on the draft rows; for the confirmation, "yes"; for the colors, he accepted both options, and Option B includes Option A, so Option B was built).
- **Decision:**
  1. **Delete on My requests:** a red Delete button at the end of every row that is a Draft, with a confirmation dialog ("Delete PR-0017?", Cancel and Delete draft). It uses the existing delete (drafts only, the owner only, moved to the site's recycle bin). It does not open the request. The dialog now says it cannot be restored from the app and that an Owner can restore it from the recycle bin; the same wording replaced "This cannot be undone" inside a draft, which was not accurate.
  2. **Status colors:** Draft light purple, Awaiting approval amber, Approved blue, Submitted teal, Purchased (the approver bought it) purple, Returned orange, Processed green, in every place the request status is shown. The line-approval and package badges keep their tones.
- **Not changed:** the receipt rule (a receipt or a reason is asked for only when a purchase already made is submitted). Max asked why; the answer is in the chat. Changing it would be part of the purchasing policy stage.
- **Version 1.0.4.0.** No new columns, no Set-up step, flows untouched (`docs/UPDATE_1.0.4.0.md`).
- **Where a change goes:** `domain/statuses.ts` (tones), `ui/theme.ts` (the three new badge colors), `ui/pages/MyRequestsPage.tsx`.

---

## P-063. The Purchasing policy is P4, drafted in Word, with a policy tracker

- **Date:** 2026-11-24
- **Status:** Decided (Max, in the policy workshop 2026-11-24). The draft is R1 and is not approved or published.
- **Decision:**
  1. **The policy is written before the SOP.** It is one official document for all employees, to be posted on the SharePoint policy tab.
  2. **Number P4.** P3 is the Travel Reimbursement policy (Max's example), which he will draft with the Travel app. P4 was the old purchasing policy's number.
  3. **Content:** `docs/POLICY.md` (R0, P-044) reshaped into the P3 layout, rules unchanged. Owners' own purchases are stated as the app does them (self-approval; Record a purchase, P-051). App step-by-step goes in the SOP.
  4. **Style:** the Clarus Labs Master Template and the brand style, with unnumbered headings as in the P3 example. Header: "P4 Purchasing Policy (Draft)".
  5. **Policy tracker:** an Excel register of all policies. One row now (P4); P3 is added later.
  6. **Placeholders:** effective date, record retention period; and in the tracker the next review date, where it is posted, and what it supersedes.
- **Not decided:** the policy's approval and publication (Max), and the SOP, which follows.
- **Unverified:** the federal basis of the $5,000 grant equipment rule (Max's decision, P-044).
- **Where a change goes:** `docs/policy/`, and `app/src/domain/purchaseRules.ts` if a number changes.

---

## P-064. The flows write to App Output on the Forms and Apps site, and never create the folders

- **Date:** 2026-11-25
- **Status:** Decided (Max, in the 2026-11-25 workshop, with the answers of the policy app: decisions D30 and D32 there). **Replaces P-008's fixed Live destination, and the destinations of P-058 and P-059.** Version 1.0.5.0.
- **Decision:**
  1. **The Executive Team site is retired and gets nothing.** The Live destination is the Forms and Apps site, `https://claruslabsusa.sharepoint.com/sites/FormsandApps`, library Documents (address `Shared Documents`), folder `App Output`.
  2. **Three folders inside it:** `Purchases_To_Process` (each request's `PR-####` folder, naming and files unchanged), `Purchase_Receipts` (the receipt archive, replaces P-058's place) and `Ledger_Backups` (the nightly backup, replaces P-059's place). Test mode is unchanged in place: `Purchases_Test` on the Forms and Apps site, with the same three names inside.
  3. **Max creates and restricts the folders.** Nothing in code creates them or sets permissions. The flows used to create the parent folders and the archive and backup folders on the first run; they now only check them, for Live and for Test alike (Max, option A). Only each request's own `PR-####` folder and its folder in the archive are made by the flow.
  4. **A missing folder is reported clearly:** Set-up makes no package and names the folder; a submitted request is marked Failed with the message and the administrator is emailed (Retry packaging after the folder is back); the nightly backup writes nothing and emails the administrator.
  5. **One place:** `app/src/export/outputDestination.ts` holds the site, library and folder names; the flow generator, the backup flow, the Set-up checks and the paths shown on screen read from it.
  6. **Filing:** Max files processed requests in Internal Records > Accounting and Receipts. The app writes nothing there. The screen text no longer says "Accounting > Purchases > year".
  7. **Which connection needs write access:** the SharePoint connection of whoever imports the flows (Max's account). It must keep Edit on `App Output` once Max restricts it.
- **Not changed:** existing requests and the three lists, the older folders on the Executive Team site (PR-0006 to PR-0013 stay there; nothing is moved or deleted), and the CSV and file contents.
- **Older requests:** receipt links on requests packaged before 1.0.5.0 may point to the retired site. They are left alone and Max lists them from the Purchase Submissions list (SOP B9a).
- **Unverified (checked at the Test flow, `flow/FLOW.md`, `docs/CHECKPOINT.md` Part 11):** that the folder check answers false for a missing or unreadable folder, and that Edit is enough for the flow to make its folders.
- **Where a change goes:** `app/src/export/outputDestination.ts`, then the flow packages are made again from Set-up and imported again.

---

## P-065. A filing reminder: links to the request folder and to the year folder in Internal Records

- **Date:** 2026-11-25
- **Status:** Decided (Max, 2026-11-25: question 1 "recommended", question 2 "B", "he has access"; asked to build it and double check). Version 1.0.6.0. Copied from the Travel Expense app's filing reminder (its D-080, commit ef0dc62, read only).
- **Decision:**
  1. **Where a processed request is filed, by hand:** Internal Records, `Accounting and Receipts / Accounting <year> / Purchase Requests`. The year is the year of the earliest purchase, the first four characters of the folder name (naming.ts, P-026), so a request bought in 2026 is filed under 2026 even when processed in 2027. If the name does not start with a year, the link goes to `Accounting and Receipts`.
  2. **Where the reminder appears (option B):** the submission email gets a line "When processed, move it to:" with the filing link beside the folder link; the request page's purple box shows **Folder to move** and **When you have processed it, move it to** as links; and choosing **Mark processed** first opens a box with the same two links and a note that moving between the sites is a copy (check the copy, then delete the original). Choosing Mark processed again in that box confirms; **Cancel** leaves the request Submitted. The app moves nothing.
  3. **One place:** `FILING_LOCATION` in `app/src/export/outputDestination.ts` (the Internal Records address, the `Purchase Requests` subfolder and the year folder pattern), beside the output folders. The flow, the pages and the tests read it from there.
  4. **Links are only links.** Internal Records is on a OneDrive. No flow action reads or writes it: a test checks that every SharePoint action in a Live or Test package uses only the app site or the output site with a relative `_api/web/` address, and that the Internal Records address appears in no action but the one email.
  5. **The request folder shows as a link** only when the stored link is a plain https address on `claruslabsusa.sharepoint.com` (`safeFolderLink`, as in travel); otherwise as its path in text. The stored link is list data an employee could edit (travel D-002).
  6. **Nothing created by code:** Max creates `Accounting 2026 / Purchase Requests` now, `Accounting 2027 / Purchase Requests` before January 2027, and one more each year (SOP B9a item 6). Whoever files needs access to `Accounting and Receipts` (Max says the person who processes has it).
  7. **The processing skill and the QuickBooks handoff** carry draft replacement text for Max to paste (`docs/PROCESSING_SKILL_UPDATE.md` Edit 7, `docs/QUICKBOOKS_HANDOFF.md`). Claude did not change the skill.
- **Not changed:** the files and folder names, the three lists, the Executive Team site (still retired), the receipt archive and the backups.
- **Unverified (checked at the Test flow, `docs/CHECKPOINT.md` Part 12):** that the flow's `isInt(substring(...))` year expression gives the year in the email, and that the link opens the year folder in Internal Records for the person who files.
- **Where a change goes:** `FILING_LOCATION` in `app/src/export/outputDestination.ts`; the flow package is then made again from Set-up and imported again.

---

## P-066. Start from a receipt: an online order page becomes a draft request

- **Date:** 2026-11-30
- **Status:** Decided (Max, 2026-11-30: "yes, ready, implement 1.0.7.0", after his answers 1 to 4 "recommended"). Version 1.0.7.0. **Condition Max set: it ships only if it reads his four real order PDFs exactly. It did (see Evidence).**
- **Decision:**
  1. **A second button on My requests, beside New request: "Start from a receipt."** The employee picks one or more PDFs or images and says whether they are receipts (already bought) or quotes or order confirmations (not bought yet). Every employee sees it (answers 1 and 2). Several files go into one new request (answer 3).
  2. **What it makes:** a draft with a row for each item: date (the order date), vendor (the shop, Amazon or Newegg, in the spelling the employee used before), description, quantity and total, with the date, vendor and amount marked **Suggested** so they must be confirmed before the request is sent. Shipping and tax go into the vendor's existing Shipping and Tax boxes as one row each, summed across files (answer 4, P-048). The file is attached to the vendor's first row and the vendor's other rows share it (P-049). Identical items (same words and unit price) become one row with the quantities added. The category stays the employee's choice (vendor memory may suggest one, as for typed rows). The card, the address and the names on the page are never read into the request.
  3. **Which pages:** the printed **Amazon** "Order Summary" and the printed **Newegg** "Order Details" (several shipments, several pages). Any other file is added as one row with the file attached, and the vendor, date and total read where possible, exactly as the drop box does today. The app says so in the box shown after it finishes.
  4. **How it reads:** in the browser, with the same text reader as before (nothing leaves the computer). The printed pages are pictures of text, not text, so each page is drawn at 3 times size (the earlier setting for scanned receipts was 2.5) and read with word positions. The position tells the item text from the product pictures beside it. If the result has a warning it is read again at 4 times and 2.5 times size and the reading with the fewest warnings is used. Up to 6 pages per file.
  5. **Every number is checked.** The items must add up to the order's own subtotal, and the subtotal, shipping and tax to its total. A mismatch is shown as a sentence ("The rows add up to $X, but the receipt's subtotal is $Y"). One price the reader missed is worked out from the subtotal, and one missing quantity is worked out when a single row's price repeated closes the gap; both are said in a note to check. Nothing else is guessed. The notes are shown in a box before the request opens.
  6. **No stored data changes.** It uses only the data service's existing methods: no list, column, flow or Set-up change, no "Update the lists" step.
  7. **Not changed:** the drop box, the purchase rules, the CSV, the flows, the Ledger.
- **Evidence (Verified, 2026-11-30):** Max's four PDFs (three Amazon pages with 1, 6 and 1 items, one two-page Newegg order with two shipments), uploaded through the new button in the running preview app with the real reader in Chromium, gave 12 rows (10 items and 2 tax rows) whose vendor, date, quantity, total and description matched what is printed, in 18 seconds with no warnings and no browser errors. The same four pages through the parser at three drawing sizes: exact at 3 times; at 2.5 times one Amazon price was missed (the app worked it out from the subtotal, correctly, with a note); at 4 times one quantity badge was missed (a note; the other size is then used). The real PDFs stay out of the repository; the tests use made-up pages in the same layouts.
- **Unverified:** other shops' layouts (McMaster, Digi-Key and others fall back to one row); pages with a text layer (they are drawn and read like pictures, which works but is slower); how long the first read takes on SharePoint (the reader downloads about 9 MB once); that the installed app reads the pages as the preview did (checked at the install, `docs/CHECKPOINT.md` Part 13).
- **Where a change goes:** `app/src/domain/orderReading.ts` (the layouts), `app/src/reading/engine.ts` (drawing size, pages), `app/src/ui/startFromReceipts.ts` (what is made).

---

## P-067. Business Taxes is a category, and tax rows use it

- **Date:** 2026-11-30
- **Status:** Decided (Max, 2026-11-30: "6235 Business Taxes", "yes"). Version 1.0.8.0.
- **Decision:** A category **Business Taxes** (QuickBooks 6235) is near the top of the category list. The tax row a Vendor totals box makes starts as Business Taxes whatever the vendor's purchases are; the shipping row starts as Shipping/Postage. The employee or approver can still change either.
- **Not changed:** the QuickBooks account list. A sub-account 6238 "Business Taxes:Taxes-Sales Tax" exists in QuickBooks; Max chose 6235.
- **Where a change goes:** `app/src/domain/purchaseRules.ts` (category), `app/src/domain/extraCharges.ts` (`TAX_CATEGORY`). Set-up "Update the lists" adds the new choice.

---

## P-068. An administrator can change a request while it awaits approval

- **Date:** 2026-11-30
- **Status:** Decided (Max, 2026-11-30: "i want to be able to change anything and everything"). The limits below are **Provisional (Claude, awaiting Max)**. Version 1.0.8.0.
- **Decision:**
  1. **Change this request** on the approval page opens the request for an administrator while its status is Awaiting approval: the details (business purpose, department, project code) and every row, including deleting rows. Changes save as they are made, and what was sent for approval follows what the administrator changed, so the approval is not refused (P-019). A change made outside the app is still refused.
  2. **Rows are added only when the approver buys the request** (the usual case). When the employee buys, the employee attaches the receipts, and SharePoint would hide an administrator's row from the employee; the administrator returns it so the employee adds the row.
  3. **One administrator's added rows at a time**, recorded in a new column **Changed by administrator** on Purchase Requests (set only while that administrator's rows are on the request).
  4. **Return and Unsend are blocked while rows an administrator added are on the request** (the employee could not see or remove them). Delete the rows first. Delete (P-070) is blocked for the same reason.
  5. **Who buys it cannot be changed here.** The category an administrator chooses is confirmed by them.
  6. **Not included:** changes after approval. The approver who buys already changes rows then (P-040).
- **Why:** the employee can read and change only their own items, so a row written by an administrator needs these limits (item-level permissions, P-019).
- **Unverified:** SharePoint item permissions on a row an administrator adds to an employee's request (tested only against the in-memory fake); checked at the install.
- **Where a change goes:** `app/src/domain/statuses.ts` (`mayReview`), `SharePointDataService.ts` and `MockDataService.ts` (`requestForChange`, `recordReview`), `app/src/ui/pages/RequestWorkspace.tsx`.

---

## P-069. The employee is emailed what the approver changed

- **Date:** 2026-11-30
- **Status:** Decided in principle (Max, 2026-11-30: "b sounds good either way", an email, no old-versus-new screen). The recipient and trigger rules are **Provisional (Claude, awaiting Max)**. Version 1.0.8.0.
- **Decision:**
  1. When the approver approves a request that differs from what the employee sent, the app makes a **changes notice** (a Purchase Submissions item of the new type "Approval changes notice") with plain text listing the changed details (was and now), the rows that were changed or removed, the rows that are new or changed now, the total was and now, and the approver's note.
  2. **No notice when nothing changed**, when the approver approves their own request, and for a request sent before 1.0.8.0 (the app did not keep a copy of what was sent, so there is nothing to compare).
  3. **The flow sends it** to the address of the person who created the request, read by the flow from the request item itself, never from text in the notice, and only for a notice created by one of the approvers' addresses written into the flow package. Anything else is marked Failed and sends nothing.
  4. The notice is created before the approval is written and handed to the flow after, so a failure creating it approves nothing.
- **Unverified:** the trigger's `Author` email, the REST read of the creator, the nesting of one more level; see `flow/FLOW.md` "Points to confirm for the 1.0.8.0 change".
- **Deployment order:** update the app, press Update the lists, then make and import the new Purchase Requests flow from Set-up (new On, old Off, never deleted). Until then the old flow marks a notice Failed (no files), so no changed request should be approved in that gap.
- **Where a change goes:** `app/src/export/changesNotice.ts` (text), `app/src/export/flowPackage.ts` (branch), `approveRequest` in both data services.

---

## P-070. Delete on My requests covers any request not yet sent for processing

- **Date:** 2026-11-30
- **Status:** Decided that a Delete button is wanted (Max, 2026-11-30: "i want a delete button on the my requests page"). Which requests it covers is **Provisional (Claude, awaiting Max)**. Version 1.0.8.0. Extends P-062.
- **Decision:** The owner can delete a request in Draft, Returned, Awaiting approval or Approved status when nothing was ever sent for processing (SubmissionCount 0), after a confirmation. Submitted and Processed requests, and a request returned after it was packaged, cannot be deleted: they have a folder, a CSV and Ledger rows on file. The request, its rows and its approval email and notice records go to the site's recycle bin. A request an administrator added rows to while it awaited approval cannot be deleted by the employee (P-068).
- **Why not Submitted or Processed:** deleting those would remove what the Ledger and the folders refer to. If Max wants an administrator delete for test requests, it is a separate decision.
- **Where a change goes:** `isDeletable` in `app/src/domain/statuses.ts`; `deleteRequest` in both data services.

---

## P-071. Open a file from the Files panel in a new browser tab

- **Date:** 2026-12-02
- **Status:** Decided (Max, 2026-12-02: "for open file do option A"). Version 1.0.9.0.
- **Decision:** In the Files panel (request page and approval page) the file name is a link and there is an **Open in new tab** button. Both open a copy the app fetches itself (as for the panel, so the site's download settings cannot block it), in a new tab. The tab is opened first, while the click still counts, and pointed at the copy when it is ready. The copy is not released until the page is closed.
- **Not chosen:** the archive address, as the Ledger does (B), and the plain attachment address (C), which SharePoint may download instead of showing (Unverified).
- **Where a change goes:** `app/src/ui/components/ReceiptPreview.tsx`.

---

## P-072. The Files panel can be resized and fills the window height

- **Date:** 2026-12-02
- **Status:** Decided that the panel can be dragged bigger (Max, 2026-12-02). The drag handle, the limits and the full-height frame are **Provisional (Claude, awaiting Max)**. Version 1.0.9.0.
- **Decision:** A handle on the panel's left edge (also the left and right arrow keys) sets its width, between 300 pixels and 85% of the window (at most 1100). The width is remembered in the browser (`ctx-files-width`) and applies beside the grid and over the page. The frame fills the window height instead of 460 pixels. Widening it beside the grid narrows the grid, which scrolls.
- **Where a change goes:** `useFilesWidth` in `ReceiptPreview.tsx`; `.ctx-preview*` in `app/src/ui/theme.ts`.

---

## P-073. An icon button at the top of the sidebar opens and closes it

- **Date:** 2026-12-02
- **Status:** Decided (Max, 2026-12-02: "sidebar do recommended", option A). Version 1.0.9.0.
- **Decision:** The Collapse button at the bottom of the sidebar is replaced by an icon button at the top, like QuickBooks'. It still closes the sidebar to the narrow icon strip, and the choice is remembered as before (`ctx-sidebar-collapsed`). The sidebar still closes by itself on narrow windows.
- **Where a change goes:** `app/src/ui/components/Sidebar.tsx`, `app/src/ui/App.tsx`.

---

## P-074. The Ledger shows one row for each request and vendor, with the items inside

- **Date:** 2026-12-02
- **Status:** Decided (Max, 2026-12-02: "i like the proposed ledgar except only have the receipt link in the main PR not the drop down items"; "yes one PR per vendor"; "shipping and tax should be included in the total PR row but it needs to be for each vendor... the total needs to be the actual total (item plus ship plus tax)"). Choosing an account or class on the row sets it on every item, shipping and tax lines included: that follows Max's rule for the PR row and is **Provisional (Claude, awaiting Max)**. Version 1.0.9.0. Extends P-052 to P-060.
- **Decision:**
  1. A group is one request and one vendor (vendor names matched ignoring capitals, spaces and punctuation, as for receipts). A line with no vendor is a group of its own. The row shows the vendor's total (every line: items, shipping, tax), who paid, the one receipt link, and the account and class.
  2. Items open under the row. They have no receipt link. A single-line group is one row.
  3. An account or class chosen on the row is set on every item that is not posted (all or nothing), and an item can still be changed alone. The row shows **Mixed** when its items differ.
  4. Mark Posted, Set back to Not posted, Apply to selected, the tabs, search, Show only, Sort by and the sidebar count work on the row. A row is shown whole if any of its items matches, and a part-posted row is in both tabs (the tab counts and the sidebar count are rows).
  5. **Nothing stored changes.** Account, class, note and Posted stay on each line (P-054); the grouping is only a view. Download Excel and the nightly backup stay one row for each line. No list change, no Update the lists, no flow change.
- **Where a change goes:** `app/src/domain/ledgerGroups.ts` (rules, tested), `app/src/ui/pages/admin/LedgerRows.tsx` and `LedgerPage.tsx`.

---

## Status of strategy items

Items in `docs/STRATEGY.md` labelled **Open** remain open until Max answers. See `docs/QUESTIONS_FOR_MAX.md`.
