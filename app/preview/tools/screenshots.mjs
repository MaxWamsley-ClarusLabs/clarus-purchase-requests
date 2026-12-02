// Captures the prototype screens into docs/prototype/ for review, and checks the
// behaviour that matters in a real browser: the defaults, the quote rule, the
// receipt reader, and the two whole paths. The usual one (P-037): Jane asks,
// certifies and sends, Max approves, buys, attaches the receipts and marks it
// purchased, and processes it. The other: Sam buys it himself, Max approves, Sam
// attaches his receipts and submits it, and Max processes it.
// The browser's clock is fixed at 2026-10-12, the day the sample data is set
// on, so the screenshots and the "dated before today" checks do not depend on
// the day the script is run.
// Start the preview first (npm run preview), then: node preview/tools/screenshots.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';

const BASE = process.env.PREVIEW_URL || 'http://127.0.0.1:5173/';
const outDir = fileURLToPath(new URL('../../../docs/prototype/', import.meta.url));
const fixtures = fileURLToPath(new URL('../../../test/fixtures/receipts/', import.meta.url));
const fixture = (name) => fixtures + name;
const TODAY = new Date('2026-10-12T09:00:00');
mkdirSync(outDir, { recursive: true });
// Start from nothing, so a screenshot that is no longer taken does not stay behind.
for (const f of readdirSync(outDir)) if (f.endsWith('.png')) unlinkSync(outDir + f);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
const problems = [];

/** A check that does not stop the run: every failure is reported at the end. */
function check(ok, message, details = '') {
  console.log(`${ok ? 'ok   ' : 'FAIL '}${message}`);
  if (!ok) problems.push(`${message}${details ? `: ${details}` : ''}`);
}

/**
 * Opens a page as one of the sample people. Every page is its own browser
 * context, so it starts with its own copy of the sample data and its own
 * session storage; `goTo` keeps the data between people within one page.
 */
async function open(user, hash, width = 1440, height = 900, extra = '') {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.clock.setFixedTime(TODAY);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', (m) => m.type() === 'error' && problems.push(`${user} ${hash}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${user} ${hash}: ${e.message}`));
  await page.goto(`${BASE}?user=${user}&shot=1${extra ? `&${extra}` : ''}${hash}`);
  await page.waitForSelector('.ctx-main');
  await page.waitForTimeout(700);
  return page;
}

/**
 * Opens a page for a check that depends on timing (saving, reading back), on
 * the real clock: a fixed clock changes the order of timers. The preview's
 * writes to its sample data are counted in window.__storeWrites.
 */
async function openLive(user, hash, width = 1440, height = 900) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript(() => {
    window.__storeWrites = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'purchase-requests-preview-store') window.__storeWrites += 1;
      return setItem.call(this, key, value);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', (m) => m.type() === 'error' && problems.push(`${user} ${hash}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${user} ${hash}: ${e.message}`));
  await page.goto(`${BASE}?user=${user}&shot=1${hash}`);
  await page.waitForSelector('.ctx-main');
  await page.waitForTimeout(700);
  return page;
}

/** The rows of a request as the preview has stored them. */
async function storedLines(page, requestId) {
  const store = await page.evaluate(() => JSON.parse(window.sessionStorage.getItem('purchase-requests-preview-store')));
  return store.lines.filter((l) => l.requestId === requestId).sort((a, b) => a.rowNumber - b.rowNumber);
}

/** Pastes text into a cell as a spreadsheet puts it on the clipboard. */
async function paste(locator, text) {
  await locator.focus();
  await locator.evaluate((el, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

/** Goes to another address in the same page, so the sample data kept in the session carries over. */
async function goTo(page, user, hash, extra = '') {
  await page.goto(`${BASE}?user=${user}&shot=1${extra ? `&${extra}` : ''}${hash}`);
  await page.waitForSelector('.ctx-main');
  await page.waitForTimeout(700);
}

/**
 * Opens a page on the real clock in which the preview's service calls can be
 * made slow: `slowCalls(page, n, ms)` makes the next n calls take `ms` instead
 * of their usual short pause (about 120 ms), so a save or a reading back can be
 * caught while it runs.
 */
async function openSlow(user, hash, width = 1440, height = 900) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript(() => {
    window.__slowCalls = { left: 0, ms: 0 };
    const setTimeoutAsUsual = window.setTimeout;
    window.setTimeout = function (fn, ms, ...rest) {
      if (ms >= 100 && ms <= 200 && window.__slowCalls.left > 0) {
        window.__slowCalls.left -= 1;
        ms = window.__slowCalls.ms;
      }
      return setTimeoutAsUsual.call(window, fn, ms, ...rest);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', (m) => m.type() === 'error' && problems.push(`${user} ${hash}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${user} ${hash}: ${e.message}`));
  await page.goto(`${BASE}?user=${user}&shot=1${hash}`);
  await page.waitForSelector('.ctx-main');
  await page.waitForTimeout(700);
  return page;
}
const slowCalls = (page, n, ms) => page.evaluate(([left, ms]) => (window.__slowCalls = { left, ms }), [n, ms]);

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}${name}.png`, fullPage });
  console.log('saved', name);
}

const exact = { exact: true };
const header = (page) => page.locator('.ctx-header');

try {
  // ---- Employee: the home page and a new request -------------------------------

  let p = await open('jane', '#/');
  await shot(p, '01-my-requests');
  await p.getByRole('button', { name: 'New request' }).click();
  await p.getByText('New purchase request').first().waitFor();
  await shot(p, '02-new-request-details');

  // The defaults, the item link and the quote rule when the approver buys, in a real browser (P-037, P-039, P-015).
  check(await p.getByRole('radio', { name: /The approver buys it/ }).isChecked(), 'A new request starts with "The approver buys it" chosen');
  await p.getByLabel('Business purpose', exact).fill('Assay supplies');
  await p.getByRole('button', { name: 'Next: Purchases' }).click();
  await p.getByRole('button', { name: 'Add purchase without a file' }).click();
  check((await p.getByLabel('Row 1 who paid', exact).count()) === 0, 'Nobody is asked who paid when the approver buys');
  const firstDate = await p.getByLabel('Row 1 date', exact).inputValue();
  check(firstDate === '2026-10-12', 'The date of a new row starts as today when the approver buys', firstDate);
  await p.getByLabel('Row 1 vendor', exact).fill('Acme Lab Supply');
  await p.waitForTimeout(300);
  const rememberedCategory = await p.getByLabel('Row 1 category', exact).inputValue();
  check(rememberedCategory === 'rdMaterials', 'The category comes from the vendor used before', rememberedCategory);
  await p.getByLabel('Row 1 what was bought and why', exact).fill('Pipette tips and centrifuge tubes');
  await p.getByLabel('Row 1 total', exact).fill('640');
  await p.waitForTimeout(300);
  check(
    await p.getByText('Attach a quote, or say why there is none.').first().isVisible(),
    'The quote rule message shows for a $640 vendor total with no quote'
  );
  check(await p.getByLabel('Row 1 reason there is no quote', exact).isVisible(), 'The "No quote: say why" box shows on the first row of that vendor');
  check((await p.getByLabel('Row 1 reason there is no receipt', exact).count()) === 0, 'The "No receipt: say why" box is not asked of the employee');
  check(
    await p.getByText('Add the web address of the item so the approver can buy it, or say why there is no web page.').first().isVisible(),
    'The item link, or a reason, is asked for when the approver buys'
  );
  check(await p.getByLabel('Row 1 reason there is no web page', exact).isVisible(), 'The "No web page: say why" box shows while the link is empty');
  await p.getByLabel('Row 1 item link', exact).fill('javascript:alert(1)');
  await p.waitForTimeout(300);
  check(await p.getByText('That is not a web address.').first().isVisible(), 'An address that is not a web address is refused');
  check((await p.getByLabel('Open the item link of row 1').count()) === 0, 'Text that is not a web address is never made a link');
  await p.getByLabel('Row 1 item link', exact).fill('https://www.acme-lab-supply.example/catalog/pipette-tips');
  await p.waitForTimeout(300);
  const openLink = p.getByLabel('Open the item link of row 1');
  check(
    (await openLink.getAttribute('target')) === '_blank' && /noopener/.test((await openLink.getAttribute('rel')) ?? ''),
    'A web address becomes a link that opens in a new tab with nothing passed on'
  );
  check((await p.getByLabel('Row 1 reason there is no web page', exact).count()) === 0, 'The reason box goes once there is a link');
  // A quote dropped on a request the approver buys becomes a row with a quote file; there is no switch, because receipts are the approver's (P-037).
  check((await p.getByRole('radio', { name: 'Quotes' }).count()) === 0, 'The drop box takes quotes only when the approver buys');
  await p.locator('input[type=file][multiple]').setInputFiles(fixture('harbor-software-quote.pdf'));
  await p.getByText('1 quote added as a new row.').waitFor();
  await p.waitForTimeout(1500);
  check((await p.locator('.ctx-receipt-chip.quote').count()) === 1, 'A dropped quote is attached to its row as a quote');
  check((await p.getByLabel('Row 2 vendor', exact).inputValue()) === '', 'A quote is not read for suggestions');

  // Choosing "I will buy it myself" brings back "Who paid" and its defaults (travel D-057; P-023).
  await p.getByRole('button', { name: /Request details/ }).click();
  await p.getByRole('radio', { name: /I will buy it myself/ }).check();
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Next: Purchases' }).click();
  const firstRowPaid = await p.getByLabel('Row 1 who paid', exact).inputValue();
  check(firstRowPaid === 'company', 'When the employee buys, the first row Who paid is Company', firstRowPaid);
  await p.getByRole('button', { name: 'Add purchase without a file' }).click();
  await p.getByLabel('Row 3 who paid', exact).selectOption('employee');
  await p.waitForTimeout(700);
  await p.getByRole('button', { name: 'Add purchase without a file' }).click();
  const fourthRowPaid = await p.getByLabel('Row 4 who paid', exact).inputValue();
  check(fourthRowPaid === 'employee', 'A new row copies Who paid from the row above', fourthRowPaid);
  check((await p.getByRole('radio', { name: 'Quotes' }).count()) === 1, 'The drop box offers receipts and quotes when the employee buys');
  check((await p.getByLabel('Row 1 reason there is no web page', exact).count()) === 0, 'The employee who buys is not asked for a web page');
  await p.close();

  // ---- Employee: the purchases step ----------------------------------------------

  // A typical laptop screen (1440 wide): the grid takes the full width; the files slide over. PR-0041 is a request the approver buys.
  p = await open('jane', '#/request/41/purchases');
  check(await p.getByText('Needed').first().isVisible(), 'Vendor totals show that every vendor total needs approval when the approver buys');
  check(await p.getByText('Attached').first().isVisible(), 'Vendor totals show that the quote is attached');
  check((await p.getByLabel('Row 1 who paid', exact).count()) === 0, 'The grid has no Who paid column when the approver buys');
  check((await p.getByLabel('Row 1 item link', exact).inputValue()).startsWith('https://www.acme-lab-supply.example'), "The grid shows each row's item link");
  await shot(p, '03-purchases-laptop');
  // Open the quote: it slides in from the right.
  await p.getByRole('button', { name: /acme-lab-supply-quote/ }).click();
  await p.getByRole('dialog', { name: 'Files' }).waitFor();
  await p.waitForTimeout(500);
  await shot(p, '04-purchases-quote-slide-over', false);
  // The file name is a link, and a button opens it in a new tab (P-071).
  const filesPanel = p.getByRole('dialog', { name: 'Files' });
  check((await filesPanel.getByRole('link', { name: 'acme-lab-supply-quote.pdf' }).count()) === 1, 'The Files panel shows the file name as a link');
  const [tab] = await Promise.all([p.context().waitForEvent('page'), filesPanel.getByRole('button', { name: 'Open in new tab' }).click()]);
  await tab.waitForURL((u) => u.href !== 'about:blank');
  check(tab.url() !== 'about:blank' && tab.url() !== '', 'Open in new tab opens the file in a new tab', tab.url());
  await tab.close();
  const [tab2] = await Promise.all([p.context().waitForEvent('page'), filesPanel.getByRole('link', { name: 'acme-lab-supply-quote.pdf' }).click()]);
  await tab2.waitForURL((u) => u.href !== 'about:blank');
  check(tab2.url() !== 'about:blank', 'Clicking the file name also opens it in a new tab', tab2.url());
  await tab2.close();
  // The panel can be made wider by dragging its left edge, and the width is remembered (P-072).
  const widthBefore = (await filesPanel.boundingBox()).width;
  const handle = await filesPanel.getByRole('separator').boundingBox();
  await p.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await p.mouse.down();
  await p.mouse.move(handle.x - 200, handle.y + handle.height / 2, { steps: 8 });
  await p.mouse.up();
  const widthAfter = (await filesPanel.boundingBox()).width;
  check(widthAfter > widthBefore + 150, 'Dragging the left edge makes the Files panel wider', `${widthBefore} to ${widthAfter}`);
  check((await p.evaluate(() => window.localStorage.getItem('ctx-files-width'))) === String(Math.round(widthAfter)), 'The chosen width is remembered');
  const frameHeight = (await filesPanel.locator('.ctx-preview-frame').boundingBox()).height;
  check(frameHeight > 500, 'The file fills the height of the window', String(frameHeight));
  await shot(p, '04b-files-panel-wider', false);
  await p.keyboard.press('Escape');
  check(
    (await p.getByRole('button', { name: 'Row 1: attach another quote', exact: true }).isVisible()) &&
      (await p.getByRole('button', { name: /Row 1: attach (a|another) receipt/ }).count()) === 0,
    'The Files column of a row shows a quote button, and no receipt button, when the approver buys'
  );
  check((await p.getByLabel('Row 1 quantity', exact).inputValue()) === '10', 'The quantity of a row shows beside its total (10 racks of tips)');
  await p.getByLabel('Row 1 quantity', exact).fill('0');
  await p.getByLabel('Row 1 quantity', exact).blur();
  check(
    (await p.getByLabel('Row 1 quantity', exact).inputValue()) === '10',
    'A quantity that is not a whole number from 1 is not kept: the last good one stays'
  );
  await p.getByLabel('Row 1 quantity', exact).fill('12');
  await p.getByLabel('Row 1 quantity', exact).blur();
  await p.waitForTimeout(400);
  check((await p.getByLabel('Row 1 quantity', exact).inputValue()) === '12', 'A new quantity is kept');
  await p.getByLabel('Row 1 quantity', exact).fill('10');
  await p.getByLabel('Row 1 quantity', exact).blur();
  await p.waitForTimeout(400);
  await p.getByLabel('Row 1 menu', exact).click();
  check(await p.getByRole('menuitem', { name: 'Attach a quote' }).isVisible(), 'The row menu offers "Attach a quote"');
  check(
    (await p.getByRole('menuitem', { name: 'Attach a receipt or invoice' }).count()) === 0,
    'The employee is not offered a receipt when the approver buys: the approver attaches it'
  );
  await shot(p, '05-purchases-row-menu', false);
  await p.close();

  // A wide screen (1920): the files sit beside the grid.
  p = await open('jane', '#/request/41/purchases', 1920, 1080);
  await p.getByRole('button', { name: /acme-lab-supply-quote/ }).waitFor();
  await p.getByLabel('Row 2 vendor', exact).click();
  await p.getByLabel('Row 1 vendor', exact).click();
  await p.waitForTimeout(500);
  await shot(p, '06-purchases-wide-screen');
  await p.close();

  // Receipt suggestions (travel D-074, D-078): three receipts dropped on a new request are
  // read in the browser, and what the app filled in is marked until it is confirmed.
  p = await open('jane', '#/');
  await p.getByRole('button', { name: 'New request' }).click();
  // The reader is for receipts, which the employee has only when buying it themselves (P-037).
  await p.getByRole('radio', { name: /I will buy it myself/ }).check();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Next: Purchases' }).click();
  await p
    .locator('input[type=file][multiple]')
    .setInputFiles(['northwind-office-receipt.png', 'quickship-postage-receipt.png', 'summit-training-receipt.pdf'].map(fixture));
  await p.getByText('Suggestions filled in on 3 rows').waitFor({ timeout: 90000 });
  const rowValues = async (n) => ({
    vendor: await p.getByLabel(`Row ${n} vendor`, exact).inputValue(),
    amount: await p.getByLabel(`Row ${n} total`, exact).inputValue(),
    date: await p.getByLabel(`Row ${n} date`, exact).inputValue()
  });
  const [northwind, quickship, summit] = [await rowValues(1), await rowValues(2), await rowValues(3)];
  const suggestedCells = await p.locator('.ctx-cell.suggested').count();
  check(
    northwind.vendor === 'Northwind Office Supply' && northwind.amount === '86.45' && northwind.date === '2026-10-07',
    'The reader fills in the Northwind receipt',
    JSON.stringify(northwind)
  );
  check(
    quickship.vendor === 'QuickShip Postage' && quickship.amount === '24.60' && quickship.date === '2026-10-08',
    'The reader fills in the QuickShip receipt',
    JSON.stringify(quickship)
  );
  check(
    summit.vendor === 'Summit Training Institute' && summit.amount === '450.00' && summit.date === '2026-10-05',
    'The reader fills in the Summit receipt',
    JSON.stringify(summit)
  );
  check(suggestedCells >= 9, 'What the reader filled in is marked as suggested', String(suggestedCells));
  await p.mouse.move(0, 0);
  await shot(p, '07-purchases-receipt-suggestions', false);
  await p.close();

  // ---- Employee: review, send for approval --------------------------------------

  // Sam's PR-0033 (the approver buys it) was returned at approval: a $900 vendor total has no quote and no reason.
  p = await open('sam', '#/request/33/review');
  check(await p.getByRole('heading', { name: 'Before you send' }).isVisible(), 'Review is checking the request for sending, not for submitting');
  check(await p.getByRole('button', { name: 'Send to the approver', exact: true }).isDisabled(), 'Send to the approver is disabled while a problem is open');
  await shot(p, '08-review-with-problems');
  await p.getByRole('button', { name: 'Fix' }).first().click();
  await p.getByLabel('Row 2 reason there is no quote', exact).fill('The supplier does not give quotes');
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Next: Review' }).click();
  await p.getByText('Everything is complete. You can send the request to the approver.').waitFor();
  check(
    await p.getByRole('button', { name: 'Send to the approver', exact: true }).isEnabled(),
    'Send to the approver is enabled once the quote reason is given'
  );
  await shot(p, '09-review-ready-to-send');
  await p.close();

  // A request the employee buys, with a purchase dated before today, looks already bought (P-017).
  p = await open('jane', '#/request/41/details');
  await p.getByRole('radio', { name: /I will buy it myself/ }).check();
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Next: Purchases' }).click();
  await p.getByLabel('Row 1 date', exact).fill('2026-10-01');
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Next: Review' }).click();
  await p.getByText('Check these. You can still send the request for approval:').waitFor();
  await p.getByRole('button', { name: 'Send for approval', exact: true }).click();
  const flagged = p.getByRole('dialog');
  check(await flagged.getByText('Acme Lab Supply', exact).isVisible(), 'The send dialog lists the vendor total that needs approval');
  check(
    await flagged.getByText('Acme Lab Supply looks already bought. It will be flagged Bought before approval. You can still send it.').isVisible(),
    'The send dialog says which vendor total, dated before today, looks already bought'
  );
  await shot(p, '10-send-dialog-bought-before-approval', false);
  await p.close();

  p = await open('jane', '#/request/41/purchases?panel=instructions');
  await shot(p, '11-instructions', false);
  await p.close();

  p = await open('sam', '#/');
  check(
    (await p.getByText('was returned to you by the approver.').count()) === 1 && (await p.getByText('was returned to you by the administrator.').count()) === 1,
    'Each returned request says who returned it'
  );
  await shot(p, '12-returned-requests');
  await p.close();

  // ---- The usual path, in one page, with the sample data kept between people (P-037) ---

  p = await open('jane', '#/request/41/review', 1440, 900, 'reset=1');
  await p.getByRole('button', { name: 'Send to the approver', exact: true }).click();
  const sendDialog = p.getByRole('dialog', { name: 'Send PR-0041 to the approver?' });
  check((await sendDialog.getByText('looks already bought').count()) === 0, 'Nothing is flagged as bought before approval when the approver buys');
  const sendButton = sendDialog.getByRole('button', { name: 'Send to the approver', exact: true });
  check(await sendButton.isDisabled(), 'Send to the approver stays disabled until the certification is ticked');
  await sendDialog.getByRole('checkbox').check();
  check(await sendButton.isEnabled(), 'Send to the approver is enabled once the certification is ticked');
  await shot(p, '13-send-for-approval-dialog', false);
  await sendButton.click();
  await p.getByText('Sent to the approver. They have been emailed.').waitFor();
  await header(p).getByText('Awaiting approval', exact).waitFor();
  check(true, 'Jane sent PR-0041 to the approver and certified it: Awaiting approval');
  check((await p.getByRole('button', { name: 'Send to the approver', exact: true }).count()) === 0, 'A request awaiting approval has no Send button');

  // The owner can take it back while it is still waiting (P-050): a draft again, off Max's list, and sent again as round 2.
  check(await p.getByRole('button', { name: 'Unsend', exact: true }).isVisible(), 'A request awaiting approval offers Unsend to its owner');
  await shot(p, '39-awaiting-approval-unsend', false);
  await p.getByRole('button', { name: 'Unsend', exact: true }).click();
  await p.getByRole('dialog', { name: 'Unsend PR-0041?' }).getByRole('button', { name: 'Unsend', exact: true }).click();
  await p.getByText('Unsent. It is a draft again').waitFor();
  await header(p).getByText('Draft', exact).waitFor();
  check(await p.getByText('You unsent this request.').isVisible(), 'After unsending, the page says the request is a draft again');
  await goTo(p, 'admin', '#/admin/approvals');
  await p.getByText('Waiting for approval').first().waitFor();
  check((await p.getByRole('row', { name: /PR-0041/ }).count()) === 0, "An unsent request leaves the approver's Approvals list");
  await goTo(p, 'admin', '#/admin/request/41');
  await header(p).getByText('PR-0041').waitFor();
  check(
    (await p.getByText('Jane Doe unsent this request.').isVisible()) && (await p.getByRole('button', { name: 'Approve', exact: true }).count()) === 0,
    "The approver's page says the request was unsent and offers no Approve"
  );
  await shot(p, '40-admin-sees-unsent', false);
  await goTo(p, 'jane', '#/request/41/review');
  await p.getByRole('button', { name: 'Send to the approver', exact: true }).click();
  const resendDialog = p.getByRole('dialog', { name: 'Send PR-0041 to the approver?' });
  await resendDialog.getByRole('checkbox').check();
  await resendDialog.getByRole('button', { name: 'Send to the approver', exact: true }).click();
  await p.getByText('Sent to the approver. They have been emailed.').waitFor();
  await header(p).getByText('Awaiting approval', exact).waitFor();
  check(true, 'An unsent request can be sent again');

  await goTo(p, 'admin', '#/admin/approvals');
  check(await p.getByRole('row', { name: /PR-0041/ }).isVisible(), 'Max sees PR-0041 under Approvals');
  await shot(p, '14-admin-approvals');
  await p.getByRole('row', { name: /PR-0041/ }).click();
  await header(p).getByText('PR-0041').waitFor();
  await p.getByLabel('Row 2 category', exact).selectOption('rdMaterials');
  await p.getByRole('button', { name: 'Approve', exact: true }).click();
  const approveDialog = p.getByRole('dialog');
  check(await approveDialog.getByText('Approving means you buy it.').isVisible(), 'The approve dialog says that approving means buying');
  check(await approveDialog.getByText('You changed 1 category.').isVisible(), 'The approve dialog counts the categories changed');
  await approveDialog.getByLabel('Note for the employee (optional)').fill('OK, I will order it today.');
  await approveDialog.getByRole('button', { name: 'Approve request' }).click();
  await p.getByText('PR-0041 approved.').waitFor();
  await header(p).getByText('Approved', exact).waitFor();
  check(true, 'Max approved PR-0041, with a changed category: Approved');
  check(
    (await p.getByRole('button', { name: 'Open to buy' }).isVisible()) && (await p.getByRole('button', { name: 'Return to the employee' }).isVisible()),
    'The approver of a request the approver buys is offered Open to buy, and Return to the employee'
  );
  await shot(p, '34-admin-approved-to-buy');

  await goTo(p, 'jane', '#/request/41/purchases');
  check(await p.getByText('Approved by Max Wamsley').isVisible(), 'Jane sees who approved it');
  check(await p.getByText('OK, I will order it today.').isVisible(), 'Jane sees the approver note');
  check(await p.getByText('You have nothing to do.').first().isVisible(), 'Jane is told she has nothing to do: the approver buys it');
  check(await p.getByLabel('Row 1 vendor', exact).isDisabled(), 'Jane cannot change the rows of a request the approver buys');
  check((await p.getByRole('button', { name: 'Submit request', exact: true }).count()) === 0, 'Jane has nothing to submit');
  check(
    (await p.getByText('Attach a receipt or invoice, or give a reason there is none.').count()) === 0,
    'Jane is not asked for a receipt on a request the approver buys: it is the approver to attach'
  );
  await shot(p, '15-approved-request');

  // Max buys it: he opens it from the approvals page, changes it to what he bought, and attaches the receipts.
  await goTo(p, 'admin', '#/admin/approvals');
  check(await p.getByText('You', exact).first().isVisible(), 'Under To buy, Max sees the request is his to buy');
  await p
    .getByRole('row', { name: /PR-0041/ })
    .last()
    .click();
  await header(p).getByText('PR-0041').waitFor();
  await p.getByRole('button', { name: 'Open to buy' }).click();
  await p.getByText('You buy it.').first().waitFor();
  check(await p.getByLabel('Row 1 vendor', exact).isEnabled(), 'Max can change the rows of the request he approved');
  await p.getByLabel('Row 1 total', exact).fill('655.20');
  // The receipt is attached with the button in the Files column, which opens the file box straight away.
  check(
    (await p.getByRole('button', { name: 'Row 1: attach a receipt', exact: true }).innerText()).includes('Receipt'),
    'While buying, the Files column of a row without a receipt shows a "+ Receipt" button'
  );
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Row 1: attach a receipt', exact: true }).click()]);
  await chooser.setFiles(fixture('acme-lab-supply-invoice.pdf'));
  await p.getByRole('button', { name: /acme-lab-supply-invoice/ }).waitFor();
  check(
    (await p.getByRole('button', { name: 'Row 1: attach another receipt', exact: true }).count()) === 1,
    'Once the row has a receipt, its button becomes a small + for another file'
  );
  await p.getByLabel('Row 2 menu', exact).click();
  await p.locator('.ctx-menu input[type=file]').first().setInputFiles(fixture('northwind-office-receipt.png'));
  await p.getByRole('button', { name: /northwind-office-receipt/ }).waitFor();
  // Shipping and tax are typed in the boxes beside each vendor in Vendor totals, once its receipt is attached.
  // Each makes an ordinary row that shares the vendor's receipt.
  const shippingBox = p.getByLabel('Shipping for Acme Lab Supply', exact);
  check(await shippingBox.isEnabled(), 'The shipping box of a vendor can be used');
  await shippingBox.fill('15.20');
  await shippingBox.press('Enter');
  await p.getByLabel('Row 3 total', exact).waitFor();
  const shippingRow = {
    vendor: await p.getByLabel('Row 3 vendor', exact).inputValue(),
    what: await p.getByLabel('Row 3 what was bought and why', exact).inputValue(),
    category: await p.getByLabel('Row 3 category', exact).inputValue(),
    total: await p.getByLabel('Row 3 total', exact).inputValue(),
    quantity: await p.getByLabel('Row 3 quantity', exact).inputValue()
  };
  check(
    shippingRow.vendor === 'Acme Lab Supply' &&
      shippingRow.what === 'Shipping' &&
      shippingRow.category === 'shipping' &&
      shippingRow.total === '15.20' &&
      shippingRow.quantity === '1',
    'A filled shipping box makes a Shipping row for that vendor in the shipping category',
    JSON.stringify(shippingRow)
  );
  check((await p.getByText('Row 1 receipt', exact).count()) === 1, "The shipping row is covered by the vendor's receipt on row 1, with no step of its own");
  check((await shippingBox.inputValue()) === '15.20', 'The shipping box shows what is kept');
  const taxBox = p.getByLabel('Tax for Northwind Office Supply', exact);
  await taxBox.fill('2.10');
  await taxBox.press('Enter');
  await p.getByLabel('Row 4 total', exact).waitFor();
  check(
    (await p.getByLabel('Row 4 what was bought and why', exact).inputValue()) === 'Sales tax' &&
      (await p.getByLabel('Row 4 category', exact).inputValue()) === 'taxes' &&
      (await p.getByLabel('Row 4 total', exact).inputValue()) === '2.10',
    'A filled tax box makes a Sales tax row in the Business Taxes category (P-067)'
  );
  await taxBox.fill('');
  await taxBox.press('Enter');
  await p.getByLabel('Row 4 total', exact).waitFor({ state: 'detached' });
  check((await taxBox.inputValue()) === '', 'An emptied tax box removes its row');
  await p.waitForTimeout(900);
  check((await p.getByRole('heading', { name: 'As sent for approval' }).count()) === 1, 'The rows as the employee sent them are kept on the page');
  check(await p.getByText('The rows above were changed when the request was bought.').isVisible(), 'The page says the rows were changed when bought');
  await shot(p, '35-buying-purchases');
  await taxBox.fill('abc');
  await taxBox.press('Enter');
  await p.getByText('Enter an amount like 15.20, or leave the box empty.').first().waitFor();
  check(
    (await p.getByLabel('Row 4 total', exact).count()) === 0 && (await taxBox.inputValue()) === '',
    'A tax amount that is not an amount makes no row, and the box goes back to what is kept'
  );
  await p.getByRole('button', { name: 'Next: Review' }).click();
  await p.getByText('Everything is complete. You can mark it purchased.').waitFor();
  await p.getByRole('button', { name: 'Mark purchased', exact: true }).click();
  const purchaseDialog = p.getByRole('dialog');
  check(
    await purchaseDialog.getByText(/Jane Doe certified the request when they sent it/).isVisible(),
    'The dialog says the employee certified the request when sending it'
  );
  check((await purchaseDialog.getByRole('checkbox').count()) === 0, 'The approver ticks no certification: the employee did');
  await shot(p, '16-submit-dialog', false);
  await purchaseDialog.getByRole('button', { name: 'Mark purchased', exact: true }).click();
  await p.getByText('Marked purchased. The administrator has been notified.').waitFor();
  await header(p).getByText('Purchased', exact).waitFor();
  check(true, 'Max marked PR-0041 purchased: Purchased');
  await p.waitForTimeout(3600);
  await shot(p, '17-submitted');

  await goTo(p, 'admin', '#/admin/process');
  check(await p.getByRole('row', { name: /PR-0041/ }).isVisible(), 'Max sees PR-0041 under Requests to process');
  await shot(p, '18-admin-requests-to-process');
  await p.getByRole('row', { name: /PR-0041/ }).click();
  await header(p).getByText('PR-0041').waitFor();
  await p.getByRole('tab', { name: 'CSV file' }).click();
  check(
    (await p.getByRole('cell', { name: '6182 R&D Materials & Supplies' }).count()) === 2,
    'The CSV names the QuickBooks account, number and name, on each row'
  );
  await p.getByRole('tab', { name: 'Purchases' }).click();
  const filingLink = p.getByRole('link', { name: /Internal Records > Accounting and Receipts > Accounting \d{4} > Purchase Requests/ });
  check((await filingLink.count()) === 1, 'The request page links to the purchase year folder in Internal Records');
  check(
    ((await filingLink.getAttribute('href')) ?? '').includes('claruslabsusa-my.sharepoint.com') && (await filingLink.getAttribute('target')) === '_blank',
    'The filing link opens Internal Records in a new tab'
  );
  await p.getByRole('button', { name: 'Mark processed' }).click();
  const processedDialog = p.getByRole('dialog');
  await processedDialog.getByText('Folder to move:').waitFor();
  check(
    (await processedDialog.getByRole('link', { name: /Accounting \d{4} > Purchase Requests/ }).count()) === 1,
    'Mark processed first reminds Max where to file the folder'
  );
  await shot(p, '18b-mark-processed-dialog', false);
  await processedDialog.getByRole('button', { name: 'Cancel' }).click();
  check((await header(p).getByText('Purchased', exact).count()) === 1, 'Cancel leaves the request Purchased');
  await p.getByRole('button', { name: 'Mark processed' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Mark processed', exact: true }).click();
  await p.getByText('PR-0041 marked processed.').waitFor();
  await header(p).getByText('Processed', exact).waitFor();
  check(true, 'Max marked PR-0041 processed: Processed');
  await shot(p, '19-admin-request-processed');
  await goTo(p, 'jane', '#/request/41/review');
  await header(p).getByText('Processed', exact).waitFor();
  check(true, 'Jane sees PR-0041 as Processed');
  await p.close();

  // ---- The other path: Sam buys it himself (PR-0032 needs approval, then he submits) ----

  p = await open('admin', '#/admin/request/32', 1440, 900, 'reset=1');
  await p.getByRole('button', { name: 'Approve', exact: true }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Approve request' }).click();
  await p.getByText('PR-0032 approved.').waitFor();
  await goTo(p, 'sam', '#/request/32/purchases');
  check(
    await p.getByText('Buy, attach your receipts and invoices, then submit.').first().isVisible(),
    'Sam, who buys it himself, is told to buy, attach and submit'
  );
  check((await p.getByLabel('Row 1 who paid', exact).count()) === 1, 'Sam is asked who paid');
  await goTo(p, 'sam', '#/request/32/details');
  check(
    (await p.getByRole('radio', { name: /The approver buys it/ }).isDisabled()) && (await p.getByRole('radio', { name: /I will buy it myself/ }).isDisabled()),
    'Who buys this is locked once the request has been approved'
  );
  await goTo(p, 'sam', '#/request/32/purchases');
  await p.getByLabel('Row 1 menu', exact).click();
  await p.locator('.ctx-menu input[type=file]').first().setInputFiles(fixture('northwind-office-receipt.png'));
  await p.getByRole('button', { name: /northwind-office-receipt/ }).waitFor();
  await p.getByRole('button', { name: 'Next: Review' }).click();
  await p.getByText('Everything is complete. You can submit.').waitFor();
  await p.getByRole('button', { name: 'Submit request', exact: true }).click();
  const submitDialog = p.getByRole('dialog');
  const submitButton = submitDialog.getByRole('button', { name: 'Submit request', exact: true });
  check(await submitButton.isDisabled(), 'Submit stays disabled until the certification is ticked');
  await submitDialog.getByRole('checkbox').check();
  check(await submitButton.isEnabled(), 'Submit is enabled once the certification is ticked');
  await shot(p, '36-employee-submit-dialog', false);
  await submitButton.click();
  await p.getByText('Request submitted. The administrator has been notified.').waitFor();
  await header(p).getByText('Submitted', exact).waitFor();
  check(true, 'Sam submitted PR-0032, which he bought himself: Submitted');
  await p.close();

  // ---- Administrator ------------------------------------------------------------

  p = await open('admin', '#/admin/request/40');
  await shot(p, '20-admin-request-awaiting-approval');
  await p.getByLabel('Row 2 category', exact).selectOption('computer');
  await p.getByRole('button', { name: 'Approve', exact: true }).click();
  await p.getByLabel('Note for the employee (optional)').fill('OK, use the company card.');
  await shot(p, '21-admin-approve-dialog', false);
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Return with a note' }).click();
  await p.getByLabel('What needs correcting? The employee sees this note.').fill('Please add a second quote for the software license.');
  await shot(p, '22-admin-return-dialog', false);
  await p.keyboard.press('Escape');
  await p.getByRole('tab', { name: 'Approval email' }).click();
  check(
    await p.getByText('Every vendor total needs your approval').isVisible(),
    'The approval email says every vendor total needs approval when the approver buys'
  );
  await shot(p, '23-admin-approval-email');
  await p.close();

  p = await open('admin', '#/admin/request/37');
  check(await p.getByText('Bought before approval:').first().isVisible(), 'A request bought before approval is flagged for the administrator');
  await p.getByRole('tab', { name: 'Submission email' }).click();
  await shot(p, '24-admin-submission-email');
  await p.getByRole('tab', { name: 'CSV file' }).click();
  await shot(p, '25-admin-csv');
  await p.getByRole('tab', { name: 'Folder contents' }).click();
  await shot(p, '26-admin-folder-contents');
  await p.close();

  // A request Max bought for Jane: the rows as sent, the approver as buyer, the CSV and the folder.
  p = await open('admin', '#/admin/request/39');
  check(await p.getByRole('heading', { name: 'As sent for approval' }).isVisible(), 'The administrator sees the rows as the employee sent them');
  await shot(p, '37-admin-request-purchased');
  await p.getByRole('tab', { name: 'Submission email' }).click();
  check(await p.getByText('Bought by the approver: Max Wamsley (max.wamsley@example.com)').isVisible(), 'The submission email names the approver as the buyer');
  await p.close();

  p = await open('admin', '#/admin/approvals');
  check(await p.getByRole('heading', { name: 'To buy' }).isVisible(), 'Approvals lists the requests to buy');
  check(await p.getByRole('row', { name: /PR-0038/ }).isVisible(), 'PR-0038, approved by Max, is under To buy');
  await shot(p, '38-admin-approvals-to-buy');
  await p.close();

  p = await open('admin', '#/admin/attention');
  check(
    (await p.getByText('Approval email failed').count()) > 0 && (await p.getByText('Packaging failed').count()) > 0,
    'Needs attention lists a failed approval email and a failed package'
  );
  check(await p.getByText('Same file').isVisible(), 'Needs attention lists the duplicate between two employees');
  await shot(p, '27-admin-needs-attention');
  await p.close();

  p = await open('admin', '#/admin/request/35');
  await shot(p, '28-admin-failed-package');
  await p.close();

  p = await open('admin', '#/admin/all');
  await shot(p, '29-admin-all-requests');
  await p.close();

  // A new site: the administrator sees only Set-up until the lists exist (travel D-063).
  p = await open('admin', '#/admin/process', 1440, 900, 'setup=new');
  await shot(p, '30-admin-setup-new-site');
  await p.getByRole('button', { name: 'Create the lists' }).click();
  await p.getByText('The lists are ready.').waitFor();
  await shot(p, '31-admin-setup-done');
  // Step 2: the flow package for the test site (travel D-047).
  const download = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Download flow package' }).click();
  const file = await download;
  check(file.suggestedFilename() === 'PurchaseRequests_Flow_Test.zip', 'The test flow package has its name', file.suggestedFilename());
  await p.getByText('downloaded.').waitFor();
  check(await p.getByText(/Approval emails go to/).isVisible(), 'Set-up says where the approval emails go');
  // The earlier message ("The lists are ready.") would sit over the card in the picture: wait for it to go.
  await p
    .locator('.ctx-toast')
    .first()
    .waitFor({ state: 'detached', timeout: 15000 })
    .catch(() => undefined);
  await shot(p, '32-admin-flow-package');
  await p.close();

  // An employee on a site that is not set up yet.
  p = await open('jane', '#/', 1440, 900, 'setup=new');
  check(await p.getByText('Purchase Requests is not set up on this site yet').isVisible(), 'An employee on a new site sees the not-set-up message');
  await shot(p, '33-employee-site-not-set-up', false);
  await p.close();

  // ---- The Ledger (P-052 to P-057, grouped by request and vendor in P-074) ---------

  // A bookkeeper lands on the Ledger and sees nothing else an administrator can do.
  p = await open('bea', '');
  await p.waitForSelector('.ctx-ledger-table');
  check(await p.getByRole('heading', { name: 'Ledger' }).first().isVisible(), 'A bookkeeper opens on the Ledger');
  check((await p.getByRole('button', { name: 'Approvals' }).count()) === 0, 'A bookkeeper does not see the administrator pages');
  check((await p.locator('.ctx-user').textContent()).includes('Bookkeeper'), 'The sidebar says the person is a bookkeeper');
  check(
    (await p.getByRole('tab', { name: /^Not posted \(3\)/ }).count()) === 1,
    'The Ledger counts three entries not posted (one for each request and vendor) and two posted'
  );
  check(await p.getByRole('tab', { name: /^Posted \(2\)/ }).isVisible(), 'The Posted tab counts two entries');
  // The sidebar's open and close button is an icon at the top, and the choice is remembered (P-073).
  const toggle = p.getByRole('button', { name: 'Collapse sidebar', exact: true });
  check(
    (await toggle.count()) === 1 && (await p.getByRole('button', { name: /^Collapse$/ }).count()) === 0,
    'The sidebar has one icon button to close it, and no Collapse button at the bottom'
  );
  check((await toggle.boundingBox()).y < (await p.locator('.ctx-brand').boundingBox()).y, 'The sidebar button is at the top of the sidebar');
  await toggle.click();
  check((await p.locator('.ctx-app.ctx-collapsed').count()) === 1, 'The button closes the sidebar to its icons');
  check(
    (await p.getByRole('button', { name: 'Expand sidebar', exact: true }).getAttribute('aria-expanded')) === 'false',
    'The button says it can open the sidebar'
  );
  await p.reload();
  await p.waitForSelector('.ctx-ledger-table');
  check((await p.locator('.ctx-app.ctx-collapsed').count()) === 1, 'A closed sidebar stays closed when the page is opened again');
  await p.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
  check((await p.locator('.ctx-app.ctx-collapsed').count()) === 0, 'The button opens the sidebar again');
  const groupRows = p.locator('tr.ctx-ledger-group');
  check((await groupRows.count()) === 3, 'The Not posted tab has one row for each request and vendor');
  const cobalt = groupRows.filter({ hasText: 'PR-0039' });
  check(
    (await cobalt.locator('.ctx-ledger-total').textContent()) === '$234.00',
    'A vendor row shows the whole total: the item plus its shipping ($215.50 + $18.50)'
  );
  check((await p.locator('tr.ctx-ledger-item').count()) === 0, 'The items are hidden until a row is opened');
  check((await cobalt.locator('.ctx-ledger-receipt a').count()) === 1, 'The receipt link is on the vendor row');
  await shot(p, '43-ledger');

  // Open a vendor row: its items show, with no receipt link of their own.
  await p.getByRole('button', { name: /Show the 2 items of PR-0039, Cobalt Biosupply/ }).click();
  check((await p.locator('tr.ctx-ledger-item').count()) === 2, 'Opening a vendor row shows its two items');
  check((await p.locator('tr.ctx-ledger-item .ctx-ledger-receipt a').count()) === 0, 'The items have no receipt link: it is only on the vendor row');
  check(
    (await p.getByLabel('PR-0039 Cobalt Biosupply account', exact).inputValue()) === '',
    'The vendor row shows Mixed while its items have different accounts'
  );
  check(
    (await p.getByLabel('PR-0039 Cobalt Biosupply account', exact).getAttribute('placeholder')) === 'Mixed: 2 accounts',
    'The vendor row says how its items differ'
  );
  await shot(p, '43b-ledger-opened');

  // The account list opens on the layers, in order, with the line's own category first.
  const account = p.getByLabel('PR-0039 row 1 account', exact);
  await account.click();
  const headings = await p.locator('.ctx-combo-heading').allTextContents();
  check(
    headings.join('|') === 'From this request|Used most often|Usual for Clarus|All other accounts' ||
      headings.join('|') === 'From this request|Used most often|Usual for Clarus',
    'The account list shows its layers in order',
    headings.join('|')
  );
  check((await p.locator('.ctx-combo-option').nth(1).textContent()) === '6182 R&D Materials & Supplies', "The line's own category account comes first");
  await shot(p, '44-ledger-account-list', false);
  // Typing narrows it: by number, by word.
  await p.keyboard.type('6178');
  check((await p.locator('.ctx-combo-option').count()) === 1, 'Typing an account number narrows the list to that account');
  await p.keyboard.press('Control+a');
  await p.keyboard.type('computer');
  check((await p.locator('.ctx-combo-option').first().textContent()) === '6178 Computer, H/W & S/W Supplies', 'Typing a word finds the account');
  await p.keyboard.press('Control+a');
  await p.keyboard.type('zzzz');
  check(await p.getByText('Nothing in the list matches').isVisible(), 'Typing something that is not in the list says so, and keeps nothing');
  await p.keyboard.press('Escape');
  check((await account.inputValue()) === '6182 R&D Materials & Supplies', 'Escape closes the list and leaves the account as it was');

  // Choose with the keyboard: arrow down, Enter. The next item after the line's own category is "used most often".
  await account.focus();
  await p.keyboard.press('ArrowDown'); // opens the list on the account chosen now
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('input[aria-label="PR-0039 row 1 account"]').value === '6180 Office Supplies');
  check(true, 'The arrow keys and Enter choose an account');

  // An account chosen on the vendor row is set on every item of it.
  const groupAccount = p.getByLabel('PR-0039 Cobalt Biosupply account', exact);
  await groupAccount.click();
  await p.locator('.ctx-combo-option', { hasText: '6182 R&D Materials & Supplies' }).first().click();
  await p.waitForFunction(
    () =>
      document.querySelector('input[aria-label="PR-0039 row 1 account"]').value === '6182 R&D Materials & Supplies' &&
      document.querySelector('input[aria-label="PR-0039 row 2 account"]').value === '6182 R&D Materials & Supplies'
  );
  check(
    (await groupAccount.inputValue()) === '6182 R&D Materials & Supplies',
    'An account chosen on the vendor row is set on every item, and the row shows it'
  );

  // Posting an entry with an item that has no class is refused, and says which line (row 2 has none yet).
  await p.getByLabel('Select PR-0039 Cobalt Biosupply', exact).check();
  await p.getByRole('button', { name: /Mark 1 selected Posted/ }).click();
  await p.getByText('PR-0039 row 2: choose a class before posting').waitFor();
  check(true, 'Posting an entry with an item that has no class is refused, naming the line');
  check((await p.getByLabel('PR-0039 row 1 class', exact).inputValue()) === '5.0 Internal R&D', 'A class chosen before is shown');
  // Choose a class on the vendor row: it is set on both items. Then post.
  const klass = p.getByLabel('PR-0039 Cobalt Biosupply class', exact);
  await klass.click();
  await p.locator('.ctx-combo-option', { hasText: '1.0 Grants:1.01 NSF Phase 1 SBIR' }).click();
  await p.waitForFunction(
    () =>
      document.querySelector('input[aria-label="PR-0039 row 1 class"]').value === '1.0 Grants:1.01 NSF Phase 1 SBIR' &&
      document.querySelector('input[aria-label="PR-0039 row 2 class"]').value === '1.0 Grants:1.01 NSF Phase 1 SBIR'
  );
  check(true, 'A class chosen on the vendor row is set on both items');
  await p.getByRole('button', { name: /Mark 1 selected Posted/ }).click();
  await p.getByText('Marked 1 entry Posted.').waitFor();
  await p.getByRole('tab', { name: /^Not posted \(2\)/ }).waitFor();
  check(true, 'Marking an entry Posted moves it out of Not posted');
  await p.getByRole('tab', { name: /^Posted \(3\)/ }).click();
  check(
    await p.locator('tr.ctx-ledger-group', { hasText: 'PR-0039' }).getByText('Posted', exact).first().isVisible(),
    'The posted entry shows in the Posted tab'
  );
  check(await p.getByLabel('PR-0039 Cobalt Biosupply class', exact).isDisabled(), 'A Posted entry is locked');
  check(await p.getByLabel('PR-0039 row 2 class', exact).isDisabled(), 'Each item of a Posted entry is locked');
  await shot(p, '45-ledger-posted');
  // Set it back, and it can be changed again.
  await p.getByLabel('Select PR-0039 Cobalt Biosupply', exact).check();
  await p.getByRole('button', { name: /back to Not posted/ }).click();
  await p.getByText('Set 1 entry back to Not posted.').waitFor();
  check(true, 'A Posted entry can be set back to Not posted');
  // The polish (P-060): a note, the changed-since-posted warning, narrower looks, sorting, the sidebar count, apply to selected.
  await p.getByRole('tab', { name: /^Posted \(2\)/ }).click();
  check(
    await p
      .getByText(/Changed since posted: was \$/)
      .first()
      .isVisible(),
    'A posted entry with a line whose amount changed says so'
  );
  check(await p.getByText(/1 posted line has changed since it was posted/).isVisible(), 'The Ledger warns at the top about the changed line');
  await p.getByRole('tab', { name: /^Not posted/ }).click();
  const noteBox = p.locator('.ctx-ledger-note:not([disabled])').first();
  await noteBox.fill('Split with the next line');
  await noteBox.press('Enter');
  await p.waitForTimeout(300);
  check((await noteBox.inputValue()) === 'Split with the next line', 'A note is kept after Enter');
  await p.getByRole('tab', { name: /^Posted \(/ }).click();
  const postedNote = p.locator('.ctx-ledger-note').first();
  check(!(await postedNote.isDisabled()), 'A note can be written on a Posted item');
  await p.getByRole('button', { name: 'Show it' }).click();
  check((await p.locator('.ctx-ledger-table tbody tr').count()) === 1, 'Show it narrows the Ledger to the one entry with a changed line');
  await shot(p, '46-ledger-changed');
  await p.getByLabel('Show only', exact).selectOption('any');
  await p.getByRole('tab', { name: /^Not posted/ }).click();
  const needsClass = await p.getByLabel('Show only', exact).locator('option', { hasText: 'Needs a class' }).textContent();
  check(/Needs a class \(\d+\)/.test(needsClass ?? ''), 'The Show only list counts the entries that need a class', needsClass ?? '');
  await p.getByLabel('Show only', exact).selectOption('needsClass');
  const needing = await p.locator('tr.ctx-ledger-group').count();
  check(needing > 0 && `Needs a class (${needing})` === needsClass, 'Show only Needs a class lists exactly those entries');
  await p.getByLabel('Show only', exact).selectOption('any');
  await p.getByLabel('Sort by', exact).selectOption('amount');
  const amounts = (await p.locator('tr.ctx-ledger-group .ctx-ledger-total').allTextContents()).map((t) => Number(t.replace(/[^0-9.]/g, '')));
  check(amounts.length > 1 && amounts[0] >= amounts[1], 'Sort by amount puts the largest entry first');
  await p.getByLabel('Sort by', exact).selectOption('request');
  const badge = await p.locator('.ctx-nav-count').first().textContent();
  check(/\d/.test(badge ?? ''), 'The sidebar shows how many entries are still to post', badge ?? '');
  // Apply to selected: one class to every item of every entry shown, and Posted items are left out.
  await p.getByLabel('Select all entries shown', exact).check();
  const bulkClass = p.getByLabel('Class for the selected entries', exact);
  await bulkClass.click();
  await p.locator('.ctx-combo-option', { hasText: '5.0 Internal R&D' }).first().click();
  await shot(p, '47-ledger-apply-to-selected', false);
  await p.getByRole('button', { name: /^Apply to \d+$/ }).click();
  await p.getByText(/^Updated \d+ entr(y|ies)\.$/).waitFor();
  check(
    (await p.getByLabel('PR-0039 row 2 class', exact).inputValue()) === '5.0 Internal R&D',
    'Apply to selected gives every item of every selected entry the chosen class'
  );
  // The download is a file named for the day, and still lists every line.
  await p.getByRole('tab', { name: /^All/ }).click();
  const xlsx = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Download Excel' }).click();
  const workbook = await xlsx;
  check(workbook.suggestedFilename() === 'Purchases_Ledger_2026-10-12.xlsx', 'Download Excel saves a file named for the day', workbook.suggestedFilename());
  await p.close();

  // My requests: a Delete button on each draft, and a color for each status (P-062).
  p = await open('jane', '#/', 1440, 900, 'reset=1');
  await p.locator('tbody tr').first().waitFor();
  const deleteButtons = p.getByRole('button', { name: /^Delete PR-/ });
  const deletable = await deleteButtons.count();
  const draftRows = await p
    .locator('tbody tr')
    .filter({ has: p.locator('.ctx-badge', { hasText: /^Draft$/ }) })
    .count();
  // A request not yet sent for processing can be deleted (P-070); one sent for processing cannot.
  const sentRowsWithDelete = await p
    .locator('tbody tr')
    .filter({ has: p.locator('.ctx-badge', { hasText: /^(Submitted|Purchased|Processed)$/ }) })
    .filter({ has: p.getByRole('button', { name: /^Delete PR-/ }) })
    .count();
  check(
    deletable >= 1 && deletable >= draftRows && sentRowsWithDelete === 0,
    'Every draft row has a Delete button, and a request sent for processing has none',
    `${deletable} buttons, ${draftRows} drafts, ${sentRowsWithDelete} sent rows with one`
  );
  const colors = await p.$$eval('tbody tr .ctx-badge', (els) => els.map((el) => [el.textContent.trim(), getComputedStyle(el).backgroundColor]));
  const byLabel = new Map(colors);
  const distinct = new Set(byLabel.values()).size;
  check(
    byLabel.size >= 4 && distinct === byLabel.size,
    'Each status shown on My requests has its own color',
    [...byLabel].map(([k, v]) => `${k} ${v}`).join('; ')
  );
  await shot(p, '01-my-requests');
  const firstDelete = deleteButtons.first();
  const draftNumber = (await firstDelete.getAttribute('aria-label')).replace('Delete ', '');
  await firstDelete.click();
  await p.getByRole('heading', { name: `Delete ${draftNumber}?` }).waitFor();
  check(p.url().endsWith('#/'), 'Delete does not open the request');
  await shot(p, '48-delete-draft-dialog', false);
  await p.getByRole('button', { name: 'Cancel' }).click();
  check((await deleteButtons.count()) === deletable, 'Cancel keeps the draft');
  await firstDelete.click();
  await p.getByRole('button', { name: 'Delete draft' }).click();
  await p.getByText(`${draftNumber} deleted.`).waitFor();
  check((await deleteButtons.count()) === deletable - 1, 'Delete draft removes the row');
  await p.close();

  // An employee cannot open it, and an administrator can.
  p = await open('jane', '#/ledger');
  check(await p.getByRole('heading', { name: 'My requests' }).first().isVisible(), 'An employee who opens the Ledger address is shown My requests');
  check((await p.getByText('Bookkeeping', exact).count()) === 0, 'An employee does not see the Bookkeeping section');
  await p.close();
  p = await open('admin', '#/ledger');
  await p.waitForSelector('.ctx-ledger-table');
  check(await p.getByText('Bookkeeping', exact).isVisible(), 'An administrator sees the Bookkeeping section');
  check(await p.getByRole('link', { name: 'PR-0039' }).first().isVisible(), 'An administrator can open a request from the Ledger');
  await p.close();

  // The category dropdown shows the QuickBooks number with the name (P-053).
  p = await open('jane', '#/request/41/purchases');
  const categoryOptions = await p.locator('select[aria-label="Row 1 category"] option').allTextContents();
  check(
    categoryOptions.includes('6182 R&D Materials & Supplies') && categoryOptions.includes('6175 Equipment'),
    'The category list shows the account numbers',
    categoryOptions.join(' | ')
  );
  check(categoryOptions.includes('Other'), 'Other has no account number, so it shows its name alone');
  await p.close();

  // ---- Regression checks, no screenshots ------------------------------------------

  // What is typed while a row is added shows on screen and is what is saved.
  p = await openLive('jane', '#/request/41/purchases');
  await p.getByRole('button', { name: 'Add purchase without a file' }).click();
  await p.waitForTimeout(150);
  await p.getByLabel('Row 2 total', exact).fill('123.45');
  await p.waitForTimeout(1600);
  await p.locator('.ctx-page-title').click();
  const typedLines = await storedLines(p, 41);
  const storedTotal = typedLines.reduce((sum, l) => sum + (l.amountCents ?? 0), 0);
  const shownTotal = await p.locator('.ctx-metric').filter({ hasText: 'Request total' }).locator('.ctx-metric-value').innerText();
  check(
    (await p.getByLabel('Row 2 total', exact).inputValue()) === '123.45' && typedLines[1].amountCents === 12345 && typedLines.length === 3,
    'An amount typed while a row is added shows on screen and is saved'
  );
  check(shownTotal.trim() === `$${(storedTotal / 100).toFixed(2)}`, 'The request total on screen matches what is saved', `${shownTotal} / ${storedTotal}`);
  // Saving waits for a pause in typing: 30 characters typed one by one are written once or twice.
  await p.getByLabel('Row 2 what was bought and why', exact).click();
  await p.keyboard.press('Control+A');
  await p.keyboard.press('Delete');
  await p.waitForTimeout(1200);
  const writesBefore = await p.evaluate(() => window.__storeWrites);
  await p.keyboard.type('Thirty characters typed slowly', { delay: 80 });
  await p.waitForTimeout(1500);
  const writes = (await p.evaluate(() => window.__storeWrites)) - writesBefore;
  check(writes <= 2, 'Typing 30 characters saves at most twice, not on every keystroke', `${writes} writes`);
  await p.close();

  // Pasting rows from a spreadsheet: quoted cells, dates, rows that do not fit, cells that cannot be used.
  p = await openLive('jane', '#/request/41/purchases');
  await paste(
    p.getByLabel('Row 1 date', exact),
    '10/15/2026\tAcme Lab Supply\t"Tips,\r\n""sterile"" pack"\tR&D Materials & Supplies\t$1,234.5\r\n' +
      '14/10/2026\tNorthwind Office Supply\tLabels\tStationery\t12,50\r\n' +
      '2026-10-17\tQuickShip Postage\tPostage\tShipping/Postage\t24.60\r\n'
  );
  await p.waitForTimeout(1500);
  const pasted = await storedLines(p, 41);
  check(
    pasted[0].date === '2026-10-15' && pasted[0].description === 'Tips, "sterile" pack' && pasted[0].amountCents === 123450,
    'A pasted row is read: a US date, a quoted cell with a line break, an amount',
    JSON.stringify([pasted[0].date, pasted[0].description, pasted[0].amountCents])
  );
  check(pasted[1].date === '2026-10-14' && pasted[1].amountCents === null, 'A pasted date that cannot be read is not used; a bad amount empties the amount');
  const pasteToasts = (await p.locator('.ctx-toast').allInnerTexts()).join(' ');
  check(
    pasteToasts.includes('1 row was not pasted') &&
      pasteToasts.includes('2 cells were not pasted') &&
      pasteToasts.includes('1 amount was not a number and was left empty'),
    'One warning says which rows and cells were not pasted, and which amount was left empty, and why',
    pasteToasts
  );
  // A date box takes no year outside the app's range: the date is emptied and the cell says why.
  await p.getByLabel('Row 2 date', exact).fill('0026-10-14');
  await p.getByLabel('Row 2 vendor', exact).click();
  await p.waitForTimeout(1200);
  check(
    (await storedLines(p, 41))[1].date === '' && (await p.getByText('Enter a date between 2000 and 2099').count()) > 0,
    'A date with a year like 0026 is not saved, and the cell says why'
  );
  await p.close();

  // The keyboard: dialogs take the focus and give it back, the row menu closes on Escape, list rows open with Enter.
  p = await openLive('jane', '#/request/41/review');
  await p.getByRole('button', { name: 'Send to the approver', exact: true }).focus();
  await p.keyboard.press('Enter');
  await p.getByRole('dialog', { name: 'Send PR-0041 to the approver?' }).waitFor();
  const inDialog = () => p.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  let kept = await inDialog();
  for (let i = 0; i < 4; i++) {
    await p.keyboard.press('Tab');
    kept = kept && (await inDialog());
  }
  check(kept, 'A dialog takes the focus and keeps Tab inside it');
  await p.keyboard.press('Escape');
  check(
    await p.evaluate(() => document.activeElement?.textContent?.trim() === 'Send to the approver' && !document.activeElement.closest('[role="dialog"]')),
    'Escape closes the dialog and the focus returns to the button that opened it'
  );
  await goTo(p, 'jane', '#/request/41/purchases');
  await p.getByLabel('Row 1 menu', exact).focus();
  await p.keyboard.press('Enter');
  await p.getByRole('menu').waitFor();
  await p.keyboard.press('Escape');
  check(
    (await p.getByRole('menu').count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Row 1 menu',
    'Escape closes the row menu and the focus returns to its button'
  );
  await goTo(p, 'admin', '#/admin/approvals');
  await p.getByRole('row', { name: 'Open PR-0040' }).focus();
  await p.keyboard.press('Enter');
  await header(p).getByText('PR-0040').waitFor();
  check(true, 'A row of the Approvals list opens with Enter');
  // The approver opens the quote the approval rests on.
  await p.getByRole('button', { name: 'Quote harbor-software-quote.pdf' }).click();
  await p.getByRole('dialog', { name: 'Files' }).locator('iframe[title="Quote harbor-software-quote.pdf"]').waitFor();
  check(true, 'The approver opens the Harbor quote of PR-0040 in the preview');
  await p.keyboard.press('Escape');
  await p.close();

  // The purchases grid at common laptop and desktop widths: every row's menu (the three dots, which attaches files
  // and deletes rows) is in the window and in the grid's visible area; from 1366 wide no column is scrolled out of sight.
  for (const width of [1280, 1366, 1600, 1920]) {
    p = await open('jane', '#/request/41/purchases', width, 900);
    const grid = await p.evaluate(() => {
      const area = document.querySelector('.ctx-grid-wrap');
      const box = area.getBoundingClientRect();
      return {
        scrolls: area.scrollWidth > area.clientWidth + 1,
        menus: Array.from(document.querySelectorAll('.ctx-row-menu-button')).map((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= box.left && r.right <= box.right && r.left >= 0 && r.right <= window.innerWidth;
        })
      };
    });
    check(
      grid.menus.length === 2 && grid.menus.every(Boolean) && (width < 1366 || !grid.scrolls),
      `At ${width} wide, every row menu of the grid is in view${width < 1366 ? '' : ', and no column is hidden'}`,
      JSON.stringify(grid)
    );
    await p.close();
  }

  // Saving: a slow save of an amount finishes before Send for approval sends the request, so what is sent is what is on screen.
  p = await openSlow('jane', '#/request/41/purchases');
  await p.getByLabel('Row 1 total', exact).fill('700');
  await slowCalls(p, 1, 2500);
  await p.waitForTimeout(700);
  await p.getByRole('button', { name: 'Next: Review' }).click();
  await p.getByRole('button', { name: 'Send to the approver', exact: true }).click();
  await p.getByRole('dialog').getByRole('checkbox').check();
  await p.getByRole('dialog').getByRole('button', { name: 'Send to the approver', exact: true }).click();
  await p.getByText('Sent to the approver. They have been emailed.').waitFor();
  const sentRequest = await p.evaluate(() => JSON.parse(window.sessionStorage.getItem('purchase-requests-preview-store')).requests.find((r) => r.id === 41));
  check(
    sentRequest.approval.sent.length === 2 && sentRequest.approval.sent[0].cents === 70000,
    'Send to the approver waits for a slow save: the amount sent is the amount typed',
    JSON.stringify(sentRequest.approval.sent)
  );
  check(sentRequest.approval.rows.length === 2 && sentRequest.approval.rows[0].amountCents === 70000, 'The rows as sent are kept with the amount typed');
  await p.close();

  // While a file is being attached, the row menu cannot attach, remove or share files, or delete a row; Escape still closes it.
  p = await openSlow('jane', '#/request/41/details');
  await p.getByRole('radio', { name: /I will buy it myself/ }).check();
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Next: Purchases' }).click();
  await slowCalls(p, 1, 3000);
  await p.getByLabel('Row 2 menu', exact).click();
  await p.locator('.ctx-menu input[type=file]').first().setInputFiles(fixture('northwind-office-receipt.png'));
  await p.waitForTimeout(300);
  await p.getByLabel('Row 1 menu', exact).click();
  const busyMenu = p.getByRole('menu');
  const turnedOff = {
    attach: (await busyMenu.getByRole('menuitem', { name: 'Attach a quote' }).getAttribute('aria-disabled')) === 'true',
    attachInput: await busyMenu.locator('input[type=file]').first().isDisabled(),
    remove: await busyMenu.getByRole('menuitem', { name: /Remove the quote/ }).isDisabled(),
    share: await busyMenu.getByLabel('Row 1 same receipt as row').isDisabled(),
    deleteRow: await busyMenu.getByRole('menuitem', { name: 'Delete row 1' }).isDisabled()
  };
  await p.keyboard.press('Escape');
  check(
    Object.values(turnedOff).every(Boolean) && (await p.getByRole('menu').count()) === 0,
    'While a file is attached, the row menu cannot attach, remove, share or delete, and Escape closes it',
    JSON.stringify(turnedOff)
  );
  await p.close();

  // A category description the data layer clears when the category changes is cleared on screen too (P-024).
  p = await openLive('jane', '#/request/41/purchases');
  await p.getByLabel('Row 2 category', exact).selectOption('other');
  await p.getByLabel('Row 2 category description', exact).fill('Lab safety audit');
  await p.waitForTimeout(1200);
  await p.getByLabel('Row 2 category', exact).selectOption('office');
  await p.waitForTimeout(1200);
  await p.getByLabel('Row 2 category', exact).selectOption('other');
  await p.waitForTimeout(1200);
  const describedOnScreen = await p.getByLabel('Row 2 category description', exact).inputValue();
  const describedSaved = (await storedLines(p, 41))[1].categoryOther;
  check(
    describedOnScreen === describedSaved && describedSaved === '',
    'Other, then another category, then Other again: the description on screen is the one saved (none)',
    JSON.stringify({ describedOnScreen, describedSaved })
  );
  await p.close();

  // Retry is offered exactly when the services allow it (P-030): for a failed approval email or package while the request
  // is still at that step, and for one that has not finished within 30 minutes; not once the request has moved on.
  p = await open('admin', '#/admin/request/32');
  check(await p.getByRole('button', { name: 'Retry approval email' }).isVisible(), 'PR-0032, approval email failed: Retry approval email is offered');
  await p.getByRole('button', { name: 'Approve', exact: true }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Approve request' }).click();
  await p.getByText('PR-0032 approved.').waitFor();
  await header(p).getByText('Approved', exact).waitFor();
  check(
    (await p.getByRole('button', { name: 'Retry approval email' }).count()) === 0,
    'Once PR-0032 is approved, its failed approval email is not offered for Retry'
  );
  await goTo(p, 'admin', '#/admin/request/35');
  check(await p.getByRole('button', { name: 'Retry packaging' }).isVisible(), 'PR-0035, package failed: Retry packaging is offered');
  // &flow=off keeps waiting work waiting; PR-0037's package is set back to waiting (it was made on 2026-09-24).
  await goTo(p, 'admin', '#/admin/all', 'flow=off');
  await p.evaluate(() => {
    const key = 'purchase-requests-preview-store';
    const kept = JSON.parse(window.sessionStorage.getItem(key));
    Object.assign(
      kept.submissions.find((s) => s.requestId === 37 && s.type === 'package'),
      { packageStatus: 'Ready', packagedAt: '', folderLink: '' }
    );
    window.sessionStorage.setItem(key, JSON.stringify(kept));
  });
  await goTo(p, 'admin', '#/admin/request/37', 'flow=off');
  await p.reload();
  await p.waitForSelector('.ctx-main');
  await p.waitForTimeout(700);
  check(
    (await p.getByRole('button', { name: 'Retry packaging' }).isVisible()) &&
      (await p.getByText('The folder has not been created for more than 30 minutes.').first().isVisible()),
    'PR-0037, package waiting for more than 30 minutes without failing: Retry packaging is offered, and the banner says so'
  );
  await p.close();

  // Laptop and phone widths: no sideways scrolling of the page, and nothing outside its card.
  for (const [width, user, hash] of [
    [1024, 'admin', '#/admin/process'],
    [1024, 'admin', '#/admin/request/40'],
    [1024, 'jane', '#/'],
    [375, 'jane', '#/request/41/purchases'],
    [375, 'jane', '#/request/40/review'],
    [375, 'admin', '#/admin/request/37'],
    [375, 'sam', '#/request/33/review']
  ]) {
    p = await openLive(user, hash, width, 800);
    const layout = await p.evaluate(() => ({
      sideways: document.documentElement.scrollWidth - window.innerWidth,
      outside: Array.from(
        document.querySelectorAll('.ctx-main .ctx-card, .ctx-main .ctx-header, .ctx-main .ctx-banner, .ctx-main .ctx-drop, .ctx-main .ctx-metric')
      )
        .filter((box) => box.scrollWidth > box.clientWidth + 1)
        .map((box) => box.className)
    }));
    check(layout.sideways <= 0 && layout.outside.length === 0, `At ${width} wide, ${hash} fits its cards`, JSON.stringify(layout));
    await p.close();
  }

  // ---- Administrator: record a purchase already made (P-051) ---------------------

  p = await open('admin', '#/admin/process');
  await header(p).getByText('Requests to process').waitFor();
  check(await p.getByRole('button', { name: 'Record a purchase' }).isVisible(), 'The administrator sees Record a purchase');
  check((await (await open('jane', '#/')).getByRole('button', { name: 'Record a purchase' }).count()) === 0, 'An employee does not see Record a purchase');
  await p.getByRole('button', { name: 'Record a purchase' }).click();
  await p.getByText('New purchase request').first().waitFor();
  await p.getByLabel('Business purpose', exact).fill('Printer toner bought at the store');
  const department = p.getByLabel('Department', exact);
  if ((await department.inputValue()) === '') await department.fill('Operations');
  await p.getByRole('button', { name: 'Next: Purchases' }).click();
  await p.getByRole('button', { name: 'Add a purchase' }).click();
  check(
    (await p.getByText('You are recording a purchase you already made.').isVisible()) &&
      (await p.getByRole('button', { name: 'Send to the approver' }).count()) === 0,
    'A request the administrator records says so, and offers no approval step'
  );
  await p.getByLabel('Row 1 vendor', exact).fill('Northwind Office Supply');
  await p.getByLabel('Row 1 what was bought and why', exact).fill('Printer toner');
  await p.getByLabel('Row 1 category', exact).selectOption('office');
  await p.getByLabel('Row 1 total', exact).fill('64.20');
  await p.waitForTimeout(400);
  check(
    (await p.getByText('Add the web address of the item so the approver can buy it').count()) === 0 &&
      (await p.getByLabel('Row 1 reason there is no quote', exact).count()) === 0,
    'A purchase being recorded is asked for no web address and no quote'
  );
  const [recordChooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Row 1: attach a receipt', exact: true }).click()]);
  await recordChooser.setFiles(fixture('northwind-office-receipt.png'));
  await p.getByRole('button', { name: /northwind-office-receipt/ }).waitFor();
  await shot(p, '41-recording-a-purchase');
  await p.getByRole('button', { name: 'Next: Review' }).click();
  await p.getByText('Everything is complete. You can record this purchase.').waitFor();
  await p.getByRole('button', { name: 'Record purchase', exact: true }).click();
  const recordDialog = p.getByRole('dialog', { name: /as purchased\?/ });
  check((await recordDialog.getByRole('checkbox').count()) === 0, 'Recording a purchase has no certification tick box');
  await recordDialog.getByRole('button', { name: 'Record purchase', exact: true }).click();
  await p.getByText('Recorded. The folder is being made for processing.').waitFor();
  await header(p).getByText('Purchased', exact).waitFor();
  check(true, 'The administrator recorded a purchase: it is Purchased, with no approval and no certification');
  await goTo(p, 'admin', '#/admin/process');
  await p.getByText('Printer toner bought at the store').first().waitFor();
  check(true, 'The recorded purchase is under Requests to process');
  await shot(p, '42-recorded-under-process');

  // ---- Start from a receipt (P-066): the button, the dialog, and a file that is not an online order page ----

  const start = await open('jane', '#/', 1440, 900, 'reset=1');
  await start.getByRole('button', { name: 'Start from a receipt' }).click();
  const startDialog = start.getByRole('dialog', { name: 'Start from a receipt' });
  await startDialog.waitFor();
  check(await startDialog.getByRole('button', { name: 'Create the request' }).isDisabled(), 'Start from a receipt waits until a file is chosen');
  check(await startDialog.getByRole('radio', { name: /Receipts: I already bought it/ }).isChecked(), 'Start from a receipt starts with receipts chosen');
  await shot(start, '43-start-from-a-receipt', false);
  await startDialog.locator('input[type=file]').setInputFiles(fixture('acme-lab-supply-invoice.pdf'));
  await startDialog.getByText('acme-lab-supply-invoice.pdf').waitFor();
  await startDialog.getByRole('button', { name: 'Create the request' }).click();
  const startDone = start.getByRole('dialog');
  await startDone.getByRole('heading', { name: /started/ }).waitFor({ timeout: 120000 });
  check((await startDone.innerText()).includes('1 row was made'), 'Start from a receipt made a row from the file');
  check((await startDone.innerText()).includes('not read as an online order'), 'A file that is not an online order is said to be one row to fill in');
  await shot(start, '44-start-from-a-receipt-done', false);
  await startDone.getByRole('button', { name: 'Open the request' }).click();
  await start.getByLabel('Row 1 vendor', exact).waitFor();
  check((await start.getByText('acme-lab-supply-invoice').count()) > 0, 'The file is attached to the row it made');
  await start.close();
} catch (e) {
  problems.push(`The run stopped early: ${e instanceof Error ? e.message : String(e)}`);
}

await browser.close();
if (problems.length) {
  console.log('\nBrowser problems:\n' + problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('\nNo browser errors.');
}
