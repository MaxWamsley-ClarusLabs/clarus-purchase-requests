# Update to version 1.0.8.0

**What is new (P-067 to P-070):** a Business Taxes category (6235); an administrator can change a request that is waiting for approval (the details and any row); the employee is emailed what the approver changed; Delete on My requests now works for any request not yet sent for processing.

**Do the three steps in this order.** The flow packages are made by the app's Set-up page with your real list IDs, so the app comes first.

1. **Update the app.** In the app catalog, upload `clarus-purchase-requests.sppkg` (version 1.0.8.0) and choose Replace, then update the app on the site.
2. **Open Set-up and choose Update the lists, once.** It adds the Business Taxes choice, the new column "Changed by administrator", and the new submission type "Approval changes notice". It never removes anything.
3. **Make and import the two new flow packages.** On the Set-up page choose Live, then **Download flow package** and **Download backup flow package**. Import each in Power Automate (Import Package, Legacy) as before. Turn the **new** Purchase Requests flow On and the **old** one Off, and do the same for the backup flow (its Ledger filter was fixed). Never delete the old ones.

**Until step 3 is finished, do not approve a request you changed.** The old flow would try to package the changes email and mark it Failed (it creates nothing, and shows under Needs attention). Approving unchanged requests is fine.

**Try it (Test flow first if you can):**
- Send a request as an employee, open it as the approver, choose Change this request, change a price, go back, approve. The employee should get one email listing what changed. Approve a request without changing anything: no email.
- On My requests, a request waiting for approval now has a Delete button.

**Unverified until you try it:** the email recipient lookup and the sender check in the flow, and the item permissions for rows an administrator adds. If the email does not arrive, the notice shows Failed under Needs attention with the reason. Nothing else is affected.

**Requests sent for approval before this update** have no saved copy of what was sent, so approving them with changes sends no email.

**Way back:** upload the 1.0.7.0 package again and turn the old flow back On and the new one Off. The new column and choices stay and do no harm.
