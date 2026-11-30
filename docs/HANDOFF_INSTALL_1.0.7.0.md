# Handoff prompt: install Purchase Requests 1.0.7.0 for Max

Paste everything below the line into the other chat as its first message. Before you do: put `clarus-purchase-requests.sppkg` (version 1.0.7.0) in the folder the chat can open. The chat downloads the two flow packages itself from the app's Set-up page.

---

You will operate my browser and my computer's folders to install an update of the Clarus Purchase Requests app on SharePoint, step by step. I am signed in to Microsoft 365 and I am watching. This is my own company's site and I am asking you to do exactly the steps below, nothing more.

## Rules

1. Follow the numbered steps in order. Work one Part at a time. At the end of each Part, STOP, report what you saw, and wait for me to say "go".
2. If a screen does not match a step, or anything unexpected appears (an error, a warning, a permission or licensing prompt, a different version number), STOP and tell me exactly what the screen shows. Do not improvise and do not retry more than once.
3. Do not delete anything. Do not turn off or turn on anything that a step does not name. Do not change permissions except where a step says so, and then only as it says.
4. Never type a password or ask me for one. If a sign-in or approval is needed, STOP and tell me.
5. Do not read or open Outlook mail, Teams, calendar or any other SharePoint site or folder beyond what a step names.
6. Do not touch: the Executive Team site, `Internal Records`, QuickBooks, Entra ID or Microsoft 365 settings other than the ones named, or any file in my folders except the ones named.
7. If you cannot choose a file in a file chooser or cannot download a file, STOP and tell me. Do not look for another way.
8. After each Part, give a short report: what you did, what each screen showed, a screenshot of the end state, and anything that differed from a step.

## The facts

- The app is **Clarus Purchase Requests**, a SharePoint app on the site `https://claruslabsusa.sharepoint.com/sites/FormsandApps` (Forms and Apps). Its app page is called **Purchase Requests** on that site.
- **Installed today: version 1.0.3.0.** I am installing **1.0.7.0** (the file `clarus-purchase-requests.sppkg` in the folder). Keep the file name exactly as it is.
- The three SharePoint lists (Purchase Requests, Purchase Request Lines, Purchase Submissions) are already set up and show Ready. **This update changes no list.** In the app's Set-up page do NOT choose "Update the lists". If the page asks for it, STOP and tell me.
- Two Power Automate flows must be made again and imported again, because where they write has changed. The app's **Set-up** page makes the two packages (**Download flow package**, **Download backup flow package**, with the **Live** choice). You then import them in Power Automate under my account.
- The flows write to the Forms and Apps site, in the **Documents** library, in the folder **App Output**: `Purchases_To_Process`, `Purchase_Receipts` and `Ledger_Backups`. I already checked that all three exist with exactly those names. The Executive Team site is retired and must receive nothing.
- Two copies of the Purchase Requests flow must never be on at the same time, or they would package the same request twice.

## Part 0. Look before changing anything (read only)

1. Open `https://claruslabsusa.sharepoint.com/sites/FormsandApps`, then **Site contents**. Report the Purchase Requests app and its version, if shown.
2. Open the **Purchase Requests** page, then **All requests**. Report how many requests there are and take a screenshot. I will compare this after the update.
3. Open **Documents**, then **App Output**. Confirm it contains `Purchases_To_Process`, `Purchase_Receipts` and `Ledger_Backups`. Report the exact names. Change nothing.
4. Open Power Automate (`https://make.powerautomate.com`), **My flows**. Report the name and On or Off state of every flow whose name mentions Purchase or Ledger.

STOP. Report. Wait for "go".

## Part 1. Restrict App Output (only if I say "do Part 1")

I have not restricted the `App Output` folder yet. I will decide who may open it, so in this Part you only make it possible and then list.

5. In **Documents**, select the `App Output` folder, choose **Manage access**, then **Advanced**.
6. Choose **Stop Inheriting Permissions** and confirm with **OK**.
7. Do not remove anything. List every person and group on the page, each with its permission level, mark which one is my own account, and take a screenshot.

STOP. I will tell you what to remove. Remove nothing until I name it. Keep my own account with Edit or Full control, because the flows run under my account.

## Part 2. Replace the app

8. Open `https://claruslabsusa-admin.sharepoint.com`, then **More features**, **Apps**, **Open** (this is the classic App Catalog). If you are sent to a different screen, STOP.
9. Choose **Upload**, pick `clarus-purchase-requests.sppkg` from the folder, and when it asks to replace the existing file, choose **Replace it**.
10. In the "Enable app" box choose **Only enable this app**, then **Enable app**. Do not choose any option that adds the app to all sites.
11. Report the app's row: it must show version **1.0.7.0**, **Enabled: Yes**, **Added to all sites: No**.
12. Return to the Forms and Apps site, open the **Purchase Requests** page and press **Ctrl+F5**. Open **Set-up** and choose **Check again**. All three lists must show **Ready**. Do not choose "Update the lists".
13. Open **All requests**. The count and the statuses must match what you saw in Part 0. Report any difference.

STOP. Report. Wait for "go".

## Part 3. The Purchase Requests flow

14. In **Set-up**, under **2. Flow package**, choose **Live**. The page says the folders go to `App Output > Purchases_To_Process` on the Forms and Apps site. Choose **Download flow package**. If the page says a folder was not found, STOP and tell me. A file ending in `.zip` is saved to Downloads. Report its name.
15. In Power Automate, **My flows**: tell me the name of every existing Purchase Requests flow and wait. I will tell you which one to turn off. **Turn off** only that one. Do not delete it.
16. Choose **Import**, **Import Package (Legacy)**, upload the downloaded `.zip`, and for **SharePoint** and **Office 365 Outlook** choose my own connections (choose "Select during import" and pick the existing ones; if a connection is missing, STOP). Choose **Create as new**, then **Import**.
17. Open the new flow and choose **Turn on**. Report its name and that it is On.

STOP. Report. I will then submit one small test request myself and tell you when to continue.

## Part 4. The backup flow

18. In **Set-up**, under **3. Ledger backup flow**, choose **Download backup flow package** (Live). Import it the same way as in step 16, then **Turn on**.
19. Choose **Run** on the new backup flow. Within a few minutes the folder `App Output / Ledger_Backups` must hold a new `Ledger_<date>_<time>.csv` and a `.md` file. Open that folder (read only) and report the two file names.

STOP. Report. Wait for "go".

## Part 5. Check the new feature (only if I put order PDFs in the folder and say "do Part 5")

20. In the Purchase Requests app, **My requests**, there must be a button **Start from a receipt** beside **New request**. Report that it is there.
21. Choose it, keep **Receipts: I already bought it**, choose **Choose files**, pick the PDFs I named, and choose **Create the request**. The first read downloads the reader (about 9 MB) so allow up to a minute.
22. Report what the box says, and open the request. For each row report the vendor, date, quantity and total, and whether the date, vendor and amount are marked Suggested. I will compare them with the PDFs. Do not click Send, Submit or Mark purchased on it. Do not delete it.

## What to tell me at the end

- The app version now installed, and the state of the two new flows.
- Every step where the screen differed from what I wrote.
- Anything that looks wrong or unexpected, even small. Include any red message exactly as shown, and a screenshot.

I have not tested these steps in my real site yet, so I would rather you stop and ask than guess.
