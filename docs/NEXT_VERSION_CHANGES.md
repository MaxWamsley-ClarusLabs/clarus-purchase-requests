# Changes collected for the next version (after 1.0.8.0)

A running list. Nothing here is built until Max answers the questions and says go (iterative workshop). Each item says what the app does today, the options, and the recommendation.

## 1. Open a receipt or quote in a new browser tab (asked 2026-12-02)

**Today:** the Files panel (request page and approval page) shows the file in a frame. Its only button is Hide or Close. There is no way to open the file in its own tab.
**Max's note (2026-12-02):** he likes how the Ledger does it: its receipt link opens the file in a new tab. He wants the same feel here.
**How the Ledger does it:** an ordinary link to the file in the SharePoint library (the receipt archive), opened in a new tab by SharePoint's own viewer. That is Verified on Max's real site. It works for the archive copy because that is a library file. The files on the request page are list attachments, which SharePoint may download instead of showing (Unverified), and the app shows them from a memory copy on purpose, so the site's download settings cannot block the preview.
**Options:** (A) make the **file name in the Files panel a link**, like the Ledger's, and add an **Open in new tab** button, both opening the app's memory copy in a new tab (works the same for every file, even a draft; the tab's address is a temporary `blob:` address that cannot be bookmarked or shared); (B) A, but for a request already packaged the link opens the archive copy exactly as the Ledger does (a normal SharePoint address), and the memory copy is used only before that; (C) link straight to the attachment's SharePoint address, like the Ledger (simplest; may download instead of showing).
**Recommendation:** A. B only if you want the address to be a normal SharePoint link after packaging.
**Status: DECIDED 2026-12-02 (Max: "for open file do option A"), BUILT in 1.0.9.0 (P-071).** The file name in the Files panel becomes a link and an Open in new tab button is added; both open the app's memory copy in a new tab.

## 2. A bigger Files panel (asked 2026-12-02)

**Today:** on a wide screen the panel is a fixed side column (about 40% of the width) and the file frame is a fixed 460 pixels tall. On a narrow screen it slides over the page at a fixed 460 pixels wide. Neither can be resized, so a wider panel alone would still show a short frame.
**Options:** (A) a drag handle on the panel's left edge, with a minimum and maximum width, the width remembered in the browser; (B) buttons for Small, Large and Full screen; (C) both.
**Also:** whichever is chosen, the frame should fill the window height instead of a fixed 460 pixels.
**Recommendation:** A, plus the full-height frame.
**Status: BUILT in 1.0.9.0 (P-072).** Drag handle with remembered width, plus a full-height frame (Max asked for the entire package, 2026-12-02).

## 3. A button to open and close the left sidebar (asked 2026-12-02)

**Today:** the sidebar already has a Collapse button, at the bottom, which shrinks it to a narrow icon strip. It is remembered in the browser, and the app collapses it by itself on narrow windows. Max's circled QuickBooks button sits at the top.
**Options:** (A) an icon button at the top of the sidebar, like QuickBooks, replacing the bottom button; (B) A, keeping the bottom button too; (C) A, plus a full hide (no strip at all) with a small menu button in the page header to bring it back; (D) collapse automatically while the Files panel is open.
**Recommendation:** A. C only if the narrow strip (76 pixels) still takes too much room.
**Status: DECIDED and BUILT in 1.0.9.0 (P-073).** Option A (Max: "do recommended").

## 4. Ledger: one row per PR with its total, items in a drop-down (asked 2026-12-02)

**Max's reason:** QuickBooks is posted with the whole amount, so with one Ledger row per item the total of a PR cannot be found. He wants a PR row with its total that opens to show its items, and an account or class chosen on the PR row to be set on every item inside.
**Today:** one row per purchase line (`ui/pages/admin/LedgerPage.tsx`); nothing groups lines by request. Account, class, note and Posted are stored on each line.
**Mock-up (not built):** `ledger-proposed-1-before.png` and `ledger-proposed-2-after.png` (sent to Max in the chat, made on the real Ledger styling with sample data): a tinted PR row (chevron, PR number, vendor, item count, **PR total**, receipt, account, class) that opens to its item rows. A PR whose items have different accounts shows **Mixed** on the PR row. Choosing an account or class on the PR row sets it on every item inside; an item inside can still be changed alone. Single-item PRs show as one row.
**Defaults assumed unless Max says otherwise:** the PR total is all of the PR's lines (items, shipping and tax); Mark Posted on a PR row posts all its items; a part-posted PR shows "2 of 3 posted" and an apply skips the Posted items (they are locked); filters, search and sort work on the PR; **no stored data changes** (still one stored line each, no list change, no Update the lists); Download Excel and the nightly backup stay one row per item.
**Open questions for Max:** (1) when a PR has several vendors, is one QuickBooks entry made for the whole PR, or one per vendor? Options: A, one PR row (recommended if one entry per PR); B, a PR row with vendor sub-totals inside; (2) when an account is set on the PR row, should the PR's shipping and tax lines also take it (A, all items, as Max said) or keep their own account (B, 6184 for shipping and 6235 for tax unless set)?
**Status: DECIDED and BUILT in 1.0.9.0 (P-074).** Max: one row per request and vendor, the receipt link only on that row, the total includes shipping and tax for that vendor, the account or class on the row sets every item.

