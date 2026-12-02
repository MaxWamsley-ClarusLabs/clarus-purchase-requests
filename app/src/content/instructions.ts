// The employee instructions (SOP Part A, travel D-036). The Instructions panel
// shows this text, and docs/SOP.md Part A is generated from it ("npm run sop");
// a test fails if the two differ. Every number and every rule below comes from
// domain/purchaseRules.ts, so a change of policy changes this text and the SOP
// check then asks for "npm run sop".

import { OUTPUT_DESTINATION } from '../export/outputDestination';
import {
  APPROVAL_THRESHOLD_TEXT,
  BUYER_OPTIONS,
  CATEGORIES,
  CERTIFICATION,
  OVERRUN_TOLERANCE_PERCENT,
  PAID_BY_OPTIONS,
  PROJECT_QUICK_PICKS,
  QUOTE_THRESHOLD_TEXT
} from '../domain/purchaseRules';

export interface InstructionSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

const QUICK_PICKS = PROJECT_QUICK_PICKS.length > 0 ? ` or click the quick pick (${PROJECT_QUICK_PICKS.map((p) => `"${p}"`).join(', ')})` : '';

export const INSTRUCTIONS: InstructionSection[] = [
  {
    heading: 'What goes in a purchase request',
    paragraphs: [
      'Purchases that are not travel: materials, supplies and equipment, software, website and marketing costs, office supplies, training, shipping and postage, and insurance. One request covers one business purpose and can hold several purchases.',
      'Travel costs (airfare, lodging, meals, ground transportation, registration and travel fees) do not belong here. Use the Travel app for those.',
      'This app replaces the Word purchase request form and posting it in the Purchasing Receipt Team on Teams. The app records the request, the approval and the receipts, so you do not post anything in Teams.'
    ]
  },
  {
    heading: 'Starting a request',
    bullets: [
      'Click New request. On Request details, enter your department and the business purpose in one line, for example "Lab supplies for the Phase 1 assay". The business purpose is also the name of the request.',
      `The project or grant code is optional. Type it${QUICK_PICKS}. Nothing is filled in for you.`,
      `Choose who buys it. ${BUYER_OPTIONS[0].label} is the usual choice and is chosen for you: you say what to buy, and the approver (the site Owners) approves it, buys it and finishes the request. Choose ${BUYER_OPTIONS[1].label} only when you will buy it and submit your own receipts.`,
      "Have the receipt, or an order page, already? On My requests, choose Start from a receipt instead of New request. Pick one or more PDFs or images, say whether they are receipts (you already bought it) or quotes (not bought yet), and choose Create the request. The app reads them in your browser, and nothing leaves your computer. It makes a draft with a row for each item and fills in the date, vendor, quantity and total, with the shipping and tax in the Shipping and Tax boxes beside the vendor. The file is attached to the vendor's first row. It reads online order pages from Amazon and Newegg item by item; any other receipt becomes one row with the vendor, date and total filled in where they could be read. Everything it fills in is marked Suggested, and a box lists anything to check, such as rows that do not add up to the receipt's subtotal. Open the request, check each row against the receipt, then fill in the business purpose, the categories and the rest.",
      'Everything saves automatically. You can leave and come back.',
      "Started a request you do not need? On My requests, choose Delete at the end of the draft's row and confirm. You can delete any of your requests that has not been sent for processing (a draft, a returned request, one waiting for approval or one that is approved), and only the person who made it can. Once it has been sent for processing it cannot be deleted here. A deleted request goes to the site's recycle bin, from where an Owner can restore it.",
      'The colored label on each request shows where it stands: Draft (light purple), Awaiting approval (amber), Approved (blue), Submitted (teal) or Purchased (purple), Returned (orange) and Processed (green).'
    ]
  },
  {
    heading: 'When the approver buys it',
    bullets: [
      'On the Purchases step, add one row for each thing to buy: the vendor, what it is and why, the category, the quantity (Qty), the estimated price for all of them (Total), and the web address of the item. Paste the address into "Item link". If there is no web page, say why in the "No web page: say why" box that appears. Nobody is asked who paid: the company pays for what the approver buys.',
      'The date starts as today. It is the day the purchase should be made; the approver sets the actual date when buying.',
      `For a vendor total of ${QUOTE_THRESHOLD_TEXT} or more, attach a quote (drop it into the box, or choose "+ Quote" in the row's Files column), or say why there is none in the "No quote: say why" box on the vendor's first row. You attach no receipt: the approver does that after buying.`,
      'On Review and send, fix anything marked in red, then choose Send to the approver. Every request goes to the approver, whatever the amount. You tick the certification then (see Certification below), because you submit nothing afterwards.',
      'The request is locked and the approver is emailed. Its status is Awaiting approval. If the approver returns it, it shows as Returned with their note. Correct it and send it again.',
      'When it is approved, the approver buys it, attaches the receipt and marks it purchased. You have nothing more to do. The status changes to Purchased and then to Processed. If the approver changed anything in your request before approving it, you get an email that shows what was changed.',
      'Sent it by mistake, or want to change it? While it is still Awaiting approval, open it and choose Unsend. It becomes a draft again, which you can change and send again. The approver already got the email, which cannot be recalled, but they cannot approve a draft. Once the approver has approved or returned it, it cannot be unsent: ask the approver to return it.'
    ]
  },
  {
    heading: 'Adding purchases',
    bullets: [
      'On the Purchases step, add one row for each purchase: date, vendor, what was bought and why, category, quantity (Qty), the price for all of them (Total), and who paid when you buy it yourself. Total is always the whole row, so 2 items at $10 each is Qty 2 and Total 20.00. Press Enter to move down a column. Ctrl+D copies the value from the row above.',
      'You can paste several rows from a spreadsheet. Put its columns in the order of the grid (date, vendor, what was bought and why, category, amount, and who paid when you buy it yourself), add enough rows first, click the cell where the first value goes, and paste. Write dates like 2026-10-14, 10/14/2026 or Oct 14, 2026, categories as they are named in the list, and amounts like 45.10. A value the app cannot read is not used, and a message says how many there were and why.',
      'Have the files? Drop them into the box at once (PDF, JPG, PNG or HEIC, up to 15 MB each). Each file becomes a row. When you buy it yourself, the switch in the box says whether the files are receipts or invoices, or quotes. When the approver buys it, the box takes quotes only.',
      'When you buy it yourself, the app reads each receipt or invoice and fills in the date, amount and vendor it finds. For a vendor you have used before, typed or read, it also fills in the category and who paid last time. Values taken from the receipt, and a "Who paid" changed this way, are highlighted: check each one against the receipt, correct anything wrong, then click Confirm on the row. A row with highlighted values cannot be sent or submitted until you confirm it.',
      'The app only fills in empty boxes: anything you typed stays as you typed it. Quotes, unclear photos and HEIC files are not read; type those rows yourself. Receipts are read on your own computer; nothing is sent anywhere else to read them.',
      'You need only one receipt for each vendor in a request. If you list the same vendor on several rows, attach the receipt or invoice to any one of them and the other rows show "Row N receipt", meaning they use that row\'s receipt. The vendor is matched by name, ignoring capitals, spaces and punctuation, so "Acme Lab Supply" and "Acme Lab Supply Inc" are different vendors. For one receipt that covers rows with different vendor names, use the row menu (the three dots) and choose "Same receipt as row". A row that holds its own receipt file cannot also use another row\'s.',
      'Each row has a "+ Receipt" button in its Files column: choose it to attach that row\'s receipt or invoice. Another file for the row, such as a second page? Choose the small + beside the first file. A quote? Use the row menu (the three dots) and choose "Attach a quote".',
      "To look at a file, click its name in the Files column and it opens in the Files panel. In the panel, click the file name or Open in new tab to open the file in its own browser tab. Drag the panel's left edge to make it wider; the app remembers the width. The icon at the top of the left menu closes the menu to a narrow strip and opens it again; the app remembers that too."
    ]
  },
  {
    heading: 'When you buy it yourself: approval and quotes',
    bullets: [
      `Approval is worked out by vendor within one request. If the purchases from one vendor add up to ${APPROVAL_THRESHOLD_TEXT} or more, you need the approver's approval before you buy. Splitting a purchase across rows does not avoid it. The Vendor totals table on the Purchases step shows each vendor's total and what it needs.`,
      `For a vendor total of ${QUOTE_THRESHOLD_TEXT} or more, attach a quote (drop it as a quote, or use the row menu), or say why there is none in the "No quote: say why" box on the vendor's first row.`,
      'When the request is ready, go to Review and submit and choose Send for approval. The request is locked and the approver (the site Owners) is emailed. Its status is Awaiting approval.',
      'If the approver returns the request, it shows as Returned with their note. Correct it and send it for approval again.',
      'Once it is approved, you can buy. Then attach your receipts and invoices, and submit (see Submitting).',
      `If a vendor total later rises more than ${OVERRUN_TOLERANCE_PERCENT}% above the amount that was approved, or another vendor reaches ${APPROVAL_THRESHOLD_TEXT}, send the request for approval again. A small rise (for example tax or shipping) and any lower amount do not need approval again.`,
      `If every vendor total is under ${APPROVAL_THRESHOLD_TEXT}, no approval is needed. You still submit the request with your receipts.`
    ]
  },
  {
    heading: 'Bought something before approval?',
    bullets: [
      `If you buy it yourself and a purchase of ${APPROVAL_THRESHOLD_TEXT} or more has already been made, you can still send the request for approval. The app flags it as "Bought before approval" when a row is dated before today or already has a receipt or invoice attached.`,
      'The approver and the administrator both see the flag. The approver still has to approve the request, and may return it.',
      'Ask for approval before you buy whenever you can. When the approver buys it, nothing is flagged.'
    ]
  },
  {
    heading: 'Categories',
    paragraphs: [
      'Each category is a QuickBooks account, named exactly as it is in QuickBooks, and the list shows its number with its name (for example 6182 R&D Materials & Supplies), so your choice is the account. You suggest a category for each row. The approver, when approving, or the administrator can confirm or change it. Equipment is account 6175, or 1415 Fixed Assets:Equipment if it is capitalized, and Other has no account: the administrator decides both, and confirms them before the request is processed. Choose Other only when nothing fits, and describe the category in the box that appears.'
    ],
    bullets: CATEGORIES.map((c) => `${c.label}: ${c.covers}.`)
  },
  {
    heading: 'Who paid',
    paragraphs: ['You are asked who paid only when you buy it yourself. When the approver buys it, the company pays.'],
    bullets: PAID_BY_OPTIONS.map((p) => `${p.label}: ${p.help}`)
  },
  {
    heading: 'No receipt?',
    paragraphs: [
      'When you buy it yourself, every vendor needs a receipt or invoice on one of its rows before you submit, or a reason there is none, for example "Receipt lost". Type the reason in the "No receipt: say why" box on the row. A quote is not a receipt. Use "Add purchase without a file" to add a row you will fill in by hand. When the approver buys it, the approver attaches the receipts.'
    ]
  },
  {
    heading: 'Submitting',
    bullets: [
      'This is for a request you buy yourself. When the approver buys it, you send it to the approver and submit nothing.',
      'On Review and submit, fix anything marked in red, and confirm any rows the app filled in. Amber items are warnings: check them, but you can still go on.',
      `To submit, tick the certification: "${CERTIFICATION}" It is recorded with your account; no signature is needed.`,
      'After you submit, the request is locked. The administrator is emailed and a folder with your receipts, quotes and a spreadsheet of the purchases is created for processing.',
      'If the administrator returns the request, you will see their note. Correct it and submit again.'
    ]
  },
  {
    heading: 'Certification',
    paragraphs: [
      `You certify the request with this sentence: "${CERTIFICATION}" It is recorded with your account; no signature is needed. When the approver buys it, you tick it when you send the request to the approver. When you buy it yourself, you tick it when you submit.`
    ]
  },
  {
    heading: 'For the approver: approving and buying',
    bullets: [
      'Under Approvals, "Waiting for approval" lists the requests sent to you, and "To buy" lists the approved requests that are waiting to be bought, with "You" beside the ones you approved (only the Owner who approved a request can buy it). You also get an email for each request sent for approval.',
      'Open a request to read it. Item links open the item in a new tab; only a web address that starts with https:// or http:// is a link. Approve confirms the categories shown (change one first if it is wrong) and records every vendor total as approved. Or return it with a note. To change anything first, choose Change this request: you can edit the details and any row, and delete a row, while it waits (add a row only when the approver buys the request, and only one administrator at a time). When you approve a request you changed, the employee is emailed what changed.',
      "To buy it, open the approved request and choose Open to buy. Change each row to what you bought: the vendor, the quantity, the total, the date. For shipping and tax, type them from the receipt in the Shipping and Tax boxes beside the vendor in Vendor totals. Each makes a row (shipping in Shipping/Postage, tax in the category of that vendor's largest purchase) that you can still change, and an emptied box removes it. Use Add another row for anything else. The rows as the employee sent them stay on the page. You may spend more than was approved.",
      'Attach each vendor\'s receipt or invoice to one of its rows (the "+ Receipt" button in its Files column): it covers all of that vendor\'s rows, including shipping and tax. Use "Same receipt as row" only when one receipt covers rows with different vendor names. On Review and mark purchased, choose Mark purchased. A folder with the receipts, the quotes and a spreadsheet is made for the administrator, who is emailed.',
      'If you cannot buy it, return it to the employee with a note from its page. Delete any rows you added first. If the administrator returns it to you after you marked it purchased, fix it and mark it purchased again.',
      'Only the approver who approved a request buys it. Another site Owner can read it and can return it to the employee with a note, so it is never stuck, but cannot change its rows or mark it purchased.',
      'Bought something yourself and need it on record? Choose Record a purchase, at the top of Approvals or Requests to process. Add a row for each purchase, attach the receipt or invoice (one per vendor is enough) and choose Record purchase. There is no approval and no certification: it goes straight to Requests to process with its folder and spreadsheet, marked as recorded by you. Only administrators see this button.'
    ]
  },
  {
    heading: 'For bookkeepers: the Ledger',
    paragraphs: [
      'Administrators and members of the Purchase Bookkeepers group see Ledger in the sidebar. It lists every purchase of a request that has been bought, ready to enter in QuickBooks, with one row for each request and vendor. That row shows the request, the vendor, the total of everything bought from that vendor (the items, the shipping and the tax), who paid, the one link to the receipt, a QuickBooks account and a class. Click the arrow beside the request number to see the items inside it.'
    ],
    bullets: [
      "Choose the account and the class from the lists. Click a box, then choose from the list or type to narrow it: type an account number (6182) or any word (ship, supplies). The list is shown in layers so the likeliest choice is on top: From this request (the line's own category), Used for this vendor before, Used most often, Usual for Clarus, and All other accounts. An item shows once, at the highest layer it fits. The layers only decide the order; nothing is filled in for you, and you always choose the class.",
      'An account or a class chosen on a vendor row is set on every item inside it that is not posted. If the items have different accounts (an item and its shipping, say), the box shows Mixed until you choose one. To give one item its own account or class, open the row and choose it on that item. QuickBooks needs a class on every line, so a row cannot be marked Posted until every item has an account and a class.',
      'When you have entered a vendor row in QuickBooks, tick it and choose Mark Posted. Every item in it is posted, and each records your name and the time. If one selected item cannot be posted, none is, and the message names it. A Posted item is locked: choose the Posted tab, tick the row and choose Set back to Not posted to change it.',
      'Each item has a note box under its description (a vendor with one item shows it on the row), for things like "split with PR-0042 row 2". A note saves when you click away or press Enter, and can be written at any time, even on a Posted line.',
      'To give several rows the same account or class, tick them, choose the account and class in the bar that appears and choose Apply. Only what you choose is changed, on every item inside, Posted items are left out, and if any selected item cannot be changed, none is. Open all items shows every item at once.',
      'Show only narrows a tab to the rows that have a line that Needs a class, Need an account, Changed since posted, or where the Administrator decides (Equipment and Other lines whose account has not been confirmed). Sort by changes the order: request, vendor, purchase date or amount. The number beside Ledger in the sidebar is how many vendor rows are still not posted. A row that is part posted shows in both tabs.',
      'If a Posted line was changed afterwards (a request was returned and fixed, say), the Ledger shows a red note "Changed since posted: was $X, now $Y" and a warning at the top. Check QuickBooks, then either set the line back to Not posted and post it again, or add a note.',
      'Click the receipt on a vendor row to open the copy kept in the receipt archive; the items inside have no receipt link of their own. A request bought before the archive existed links to its request folder instead, which stops working when the folder is filed under its year.',
      `Download Excel saves every line of the rows you are looking at (the tab and the search) as an Excel file, one row for each line, with a clickable link to each receipt. A copy of the whole ledger is also saved every night in ${OUTPUT_DESTINATION.live.parentFolder}, ${OUTPUT_DESTINATION.live.backupFolder}.`
    ]
  },
  {
    heading: 'What this app does not cover',
    bullets: [
      'Travel: use the Travel app.',
      'Foreign currency: enter the dollar amount from your card or bank statement, and note the foreign amount in "What was bought and why".'
    ]
  }
];

/** Part A of docs/SOP.md: the same sections as the Instructions panel, as Markdown. */
export function instructionsMarkdown(): string {
  const out: string[] = [];
  for (const section of INSTRUCTIONS) {
    out.push(`### ${section.heading}`, '');
    for (const p of section.paragraphs ?? []) out.push(p, '');
    if (section.bullets) out.push(...section.bullets.map((b) => `- ${b}`), '');
  }
  return out.join('\n').trimEnd() + '\n';
}
