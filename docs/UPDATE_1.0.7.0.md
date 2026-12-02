# Updating the Purchase Requests app to version 1.0.7.0 (Start from a receipt)

For Max. **Use this package instead of 1.0.6.0.** It contains everything in 1.0.6.0 (the filing reminder), 1.0.5.0 (the flows write to `App Output`) and 1.0.4.0, plus the new button. **The steps are the same as `docs/UPDATE_1.0.5.0.md` and `docs/UPDATE_1.0.6.0.md`** (the folders, the app, the two flow packages, turning off the old flow once, the test). **This version changes nothing stored and nothing in the flows:** no list change, no "Update the lists", and the flow packages from 1.0.6.0 are the same.

## What is new in 1.0.7.0 (P-066)

- **Start from a receipt**, beside **New request** on My requests, for every employee. Pick one or more receipt or order PDFs (or images); say whether they are receipts (already bought) or quotes (not bought yet).
- Online **order pages from Amazon and Newegg** become a draft with a row for each item (order date, vendor, quantity, total, marked Suggested), the shipping and tax in the vendor's Shipping and Tax rows, and the file on the vendor's first row. Identical items become one row with the quantities added.
- Anything else becomes one row with the file attached and the vendor, date and total read where possible, as the drop box does.
- The rows are checked against the order's own subtotal and total. A box lists anything to check before the request opens.
- It reads in the browser. Nothing leaves the computer, and the card and address on an order page are never read in.

## Test it

After the app is replaced, run `docs/CHECKPOINT.md` Part 13 (steps 69 to 72) with your own order PDFs.

## Tested before this package was made

Your four real PDFs (three Amazon pages, one two-page Newegg order) through the running app with the real reader: all 12 rows exact in 18 seconds, with no warnings. **Not yet tried on the real site.** The first read downloads the reader (about 9 MB) once.

## Unverified

- Other shops' layouts: they become one row. Tell me which shops you use most and send me an example of each, and I will add them.
- Pages with real text inside (not pictures) are read as pictures, which works but is slower.

## The way back

Re-upload the 1.0.6.0 package. Nothing stored changes in this version.
