# Update to version 1.0.9.0

**What is new (P-071 to P-074):**
- **Ledger:** one row for each request and vendor, with the vendor's whole total (items, shipping and tax). Click the arrow to see the items. The receipt link is only on the vendor row. An account or class chosen on the row is set on every item that is not posted. Mark Posted, Apply and the tabs work on the row. Download Excel and the nightly backup are unchanged (one row for each line).
- **Files panel:** the file name is a link and there is an Open in new tab button. Drag the panel's left edge to make it wider (remembered). The file fills the window height.
- **Sidebar:** an icon button at the top opens and closes it (replaces the Collapse button at the bottom).

**One step:** in the app catalog, upload `clarus-purchase-requests.sppkg` (version 1.0.9.0), choose Replace, make sure "Only enable this app" is chosen, then update the app on the site. Refresh the app page with Ctrl+F5.

**Nothing else to do.** No list change (do not press Update the lists for this version), no flow change. The 1.0.8.0 flow packages are still needed if they were never imported (`docs/UPDATE_1.0.8.0.md` step 3).

**Try it:** open Ledger. Open a vendor row, choose a class on the row, and see every item take it. Open a request's Purchases step, click a file name, then Open in new tab. Drag the Files panel wider. Click the icon at the top of the sidebar.

**Unverified until you try it:** the new tab for a file on the real site (the app fetches the file itself, as it already does for the panel), and the Ledger on your real data (every vendor of every bought request becomes one row).

**Way back:** upload the 1.0.8.0 package again. Nothing stored changes in either direction.
