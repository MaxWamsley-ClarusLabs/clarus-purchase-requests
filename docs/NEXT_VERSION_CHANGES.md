# Changes collected for the next version (after 1.0.8.0)

A running list. Nothing here is built until Max answers the questions and says go (iterative workshop). Each item says what the app does today, the options, and the recommendation.

## 1. Open a receipt or quote in a new browser tab (asked 2026-12-02)

**Today:** the Files panel (request page and approval page) shows the file in a frame. Its only button is Hide or Close. There is no way to open the file in its own tab.
**Max's note (2026-12-02):** he likes how the Ledger does it: its receipt link opens the file in a new tab. He wants the same feel here.
**How the Ledger does it:** an ordinary link to the file in the SharePoint library (the receipt archive), opened in a new tab by SharePoint's own viewer. That is Verified on Max's real site. It works for the archive copy because that is a library file. The files on the request page are list attachments, which SharePoint may download instead of showing (Unverified), and the app shows them from a memory copy on purpose, so the site's download settings cannot block the preview.
**Options:** (A) make the **file name in the Files panel a link**, like the Ledger's, and add an **Open in new tab** button, both opening the app's memory copy in a new tab (works the same for every file, even a draft; the tab's address is a temporary `blob:` address that cannot be bookmarked or shared); (B) A, but for a request already packaged the link opens the archive copy exactly as the Ledger does (a normal SharePoint address), and the memory copy is used only before that; (C) link straight to the attachment's SharePoint address, like the Ledger (simplest; may download instead of showing).
**Recommendation:** A. B only if you want the address to be a normal SharePoint link after packaging.
**Status:** proposed, waiting for Max.

## 2. A bigger Files panel (asked 2026-12-02)

**Today:** on a wide screen the panel is a fixed side column (about 40% of the width) and the file frame is a fixed 460 pixels tall. On a narrow screen it slides over the page at a fixed 460 pixels wide. Neither can be resized, so a wider panel alone would still show a short frame.
**Options:** (A) a drag handle on the panel's left edge, with a minimum and maximum width, the width remembered in the browser; (B) buttons for Small, Large and Full screen; (C) both.
**Also:** whichever is chosen, the frame should fill the window height instead of a fixed 460 pixels.
**Recommendation:** A, plus the full-height frame.
**Status:** proposed, waiting for Max.

## 3. A button to open and close the left sidebar (asked 2026-12-02)

**Today:** the sidebar already has a Collapse button, at the bottom, which shrinks it to a narrow icon strip. It is remembered in the browser, and the app collapses it by itself on narrow windows. Max's circled QuickBooks button sits at the top.
**Options:** (A) an icon button at the top of the sidebar, like QuickBooks, replacing the bottom button; (B) A, keeping the bottom button too; (C) A, plus a full hide (no strip at all) with a small menu button in the page header to bring it back; (D) collapse automatically while the Files panel is open.
**Recommendation:** A. C only if the narrow strip (76 pixels) still takes too much room.
**Status:** proposed, waiting for Max.
