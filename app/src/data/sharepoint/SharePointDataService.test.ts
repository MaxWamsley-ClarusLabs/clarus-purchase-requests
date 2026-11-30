// The SharePoint data service against an in-memory fake of SharePoint's REST
// interface (src/testing/FakeSharePoint.ts). The rules both services follow are
// in ../mock/dataServiceContract.ts and run here too. Real SharePoint behaviour
// is confirmed on a test site at the checkpoint (docs/CHECKPOINT.md).

import { messages } from '../../domain/messages';
import { CERTIFICATION } from '../../domain/purchaseRules';
import { PurchaseRequest } from '../../domain/types';
import { buildBackupFlowPackage } from '../../export/backupFlow';
import { MAX_APPROVERS, checkFlowConfig } from '../../export/flowPackage';
import { PurchaseDataService } from '../PurchaseDataService';
import { FakeOwner, FakeSharePoint, FakeUser } from '../../testing/FakeSharePoint';
import { uniqueName } from '../files';
import { BEA, Harness, JANE, MAX, OLIVE, Person, SAM, describeDataServiceRules } from '../mock/dataServiceContract';
import { SharePointRequestError, SpClient, SpFetch } from './http';
import { LISTS, SUBMISSION_TYPE_LABELS } from './schema';
import { notAllowed } from './serviceRules';
import { NotAllowedError, SharePointDataService, hasPermission } from './SharePointDataService';

const FAKE_USERS: Record<string, FakeUser> = {
  [MAX.email]: { id: 1, title: MAX.name, email: MAX.email, admin: true },
  [JANE.email]: { id: 7, title: JANE.name, email: JANE.email, admin: false },
  [SAM.email]: { id: 8, title: SAM.name, email: SAM.email, admin: false },
  [OLIVE.email]: { id: 9, title: OLIVE.name, email: OLIVE.email, admin: true },
  // A bookkeeper: in the Purchase Bookkeepers group, with Edit permission on the lists (P-052).
  [BEA.email]: { id: 10, title: BEA.name, email: BEA.email, admin: false, groups: ['Purchase Bookkeepers'], editsLists: true }
};
const FAKE_MAX = FAKE_USERS[MAX.email];
const FAKE_JANE = FAKE_USERS[JANE.email];
const FAKE_SAM = FAKE_USERS[SAM.email];

const NOW = new Date(2026, 9, 16, 9, 30);
const PAGE = 'https://contoso.sharepoint.com/sites/FormsAndApps/SitePages/Purchase-Requests.aspx';

function serviceFor(site: FakeSharePoint, user: FakeUser, now = NOW): SharePointDataService {
  const client = new SpClient(site.fetchAs(user), site.webUrl, site.webPath, async () => undefined);
  return new SharePointDataService(client, () => now);
}

function file(name: string, content = `synthetic ${name}`): File {
  return new File([content], name, { type: name.endsWith('.pdf') ? 'application/pdf' : 'image/png' });
}

async function setUpSite(): Promise<FakeSharePoint> {
  const site = new FakeSharePoint();
  await serviceFor(site, FAKE_MAX).runSetup(() => undefined);
  return site;
}

async function harness(): Promise<Harness & { site: FakeSharePoint }> {
  const site = await setUpSite();
  return {
    site,
    as: (person: Person, now?: Date) => serviceFor(site, FAKE_USERS[person.email], now),
    setSubmissionState: (id, status, errorMessage = '', madeAt) => {
      const item = site.listByUrlName('PurchaseSubmissions')!.items.get(id)!;
      item.fields.PackageStatus = status;
      item.fields.ErrorMessage = errorMessage;
      if (madeAt) {
        item.fields.Created = madeAt.toISOString();
        item.fields.Modified = madeAt.toISOString();
      }
    },
    editLineDirectly: (lineId, edit) => {
      const fields = site.listByUrlName('PurchaseRequestLines')!.items.get(Number(lineId))!.fields;
      if (edit.amountCents !== undefined) fields.Amount = edit.amountCents / 100;
      if (edit.vendor !== undefined) fields.Vendor = edit.vendor;
      if (edit.date !== undefined) fields.PurchaseDate = edit.date;
    },
    addUploadingSubmission: (owner, request, type, number) => {
      const list = site.listByUrlName('PurchaseSubmissions')!;
      const id = list.nextId++;
      const author = FAKE_USERS[owner.email];
      list.items.set(id, {
        fields: {
          Id: id,
          Title: `${request.requestNumber} ${type === 'approval' ? 'approval' : 'submission'} ${number}`,
          AuthorId: author.id,
          Author: { Id: author.id, Title: author.title, EMail: author.email },
          RequestId: request.id,
          SubmissionType: SUBMISSION_TYPE_LABELS[type],
          SubmissionNumber: number,
          PackageStatus: 'Uploading',
          Created: '2026-10-16T09:30:00Z',
          Modified: '2026-10-16T09:30:00Z'
        },
        attachments: []
      });
      return id;
    },
    leaveApproval: (requestId, approver, approved) => {
      const fields = site.listByUrlName('PurchaseRequests')!.items.get(requestId)!.fields;
      const record = JSON.parse(String(fields.ApprovalRecord));
      const person = FAKE_USERS[approver.email];
      fields.ApprovalRecord = JSON.stringify({ ...record, approved });
      fields.ApprovedOn = new Date(2026, 9, 14, 10, 5).toISOString();
      fields.ApprovedById = person.id;
      fields.ApprovedBy = { Id: person.id, Title: person.title, EMail: person.email };
      fields.ApprovalNote = 'Left by an edit';
    }
  };
}

/** A new request the employee buys (P-037): most tests here are about that case, as in the first build. The approver-buys tests say so. */
async function createOwn(svc: PurchaseDataService): Promise<PurchaseRequest> {
  const created = await svc.createRequest();
  return svc.updateRequest(created.id, { buyer: 'self' });
}

/** Jane fills in a request that needs no approval, with a receipt and a quote, and returns its ID. */
async function janeRequest(site: FakeSharePoint): Promise<{ id: number; lineId: string }> {
  const jane = serviceFor(site, FAKE_JANE);
  const request = await createOwn(jane);
  await jane.updateRequest(request.id, {
    businessPurpose: 'Lab supplies for the Phase 1 assay',
    department: 'R&D',
    projectCode: 'NSF SBIR Phase 1 (Award # 2528301)'
  });
  const [line] = await jane.addLinesFromFiles(request.id, [file('invoice.pdf')], 'receipt');
  await jane.updateLine(line.id, {
    date: '2026-10-12',
    vendor: 'Acme Lab Supply',
    description: 'Pipette tips',
    category: 'rdMaterials',
    amountCents: 45230,
    paidBy: 'employee'
  });
  await jane.addFileToLine(line.id, file('quote.pdf'), 'quote');
  return { id: request.id, lineId: line.id };
}

const stored = (site: FakeSharePoint, urlName: string, id: number): Record<string, unknown> => site.listByUrlName(urlName)!.items.get(id)!.fields;

describeDataServiceRules('SharePointDataService', harness);

describe('SharePoint permissions', () => {
  it('reads SharePoint permission masks, including values above 2^31', () => {
    expect(hasPermission({ High: '2147483647', Low: '4294967295' }, 31)).toBe(true);
    expect(hasPermission({ High: '432', Low: '1011028719' }, 31)).toBe(false);
    expect(hasPermission({ High: 0, Low: 1 }, 1)).toBe(true);
  });

  it('keeps file names unique on a row', () => {
    expect(uniqueName('receipt.pdf', new Set())).toBe('receipt.pdf');
    expect(uniqueName('receipt.pdf', new Set(['receipt.pdf', 'receipt (2).pdf']))).toBe('receipt (3).pdf');
    expect(uniqueName('Receipt.PDF', new Set(['receipt.pdf']))).toBe('Receipt (2).PDF');
  });

  it('compares email addresses in lower case', async () => {
    const site = await setUpSite();
    const mixed: FakeUser = { id: 9, title: 'Jane Doe', email: 'Jane.Doe@Example.com', admin: false };
    const jane = serviceFor(site, mixed);
    expect(await jane.getCurrentUser()).toEqual({ displayName: 'Jane Doe', email: 'jane.doe@example.com', isAdministrator: false, isBookkeeper: false });
    const created = await jane.createRequest();
    expect(created.ownerEmail).toBe('jane.doe@example.com');
    await jane.updateRequest(created.id, { department: 'R&D' });
    expect((await jane.listMyRequests()).map((r) => r.id)).toEqual([created.id]);
  });
});

describe('Site set-up (travel D-063)', () => {
  it('creates the three lists with their columns, own-items permissions and version history', async () => {
    const site = new FakeSharePoint();
    const admin = serviceFor(site, FAKE_MAX);
    expect((await admin.getSetupStatus()).ready).toBe(false);
    const steps: string[] = [];
    const status = await admin.runSetup((s) => steps.push(s));
    expect(status.ready).toBe(true);
    expect(status.lists.map((l) => l.key)).toEqual(['requests', 'lines', 'submissions']);
    expect(status.lists.map((l) => l.title)).toEqual(['Purchase Requests', 'Purchase Request Lines', 'Purchase Submissions']);
    expect(status.lists.map((l) => l.address)).toEqual(['Lists/PurchaseRequests', 'Lists/PurchaseRequestLines', 'Lists/PurchaseSubmissions']);
    expect(status.lists.every((l) => l.ownItemsOnly && l.versioning && l.attachments && l.listId)).toBe(true);
    expect(steps[0]).toBe('Creating the Purchase Requests list');
    expect(steps).toContain('Creating the Purchase Submissions list');
    expect(site.listByUrlName('PurchaseRequests')!.info.Title).toBe('Purchase Requests');
    expect(String(site.listByUrlName('PurchaseRequests')!.info.Description).startsWith('Purchase Requests app:')).toBe(true);
    for (const def of Object.values(LISTS)) {
      const list = site.listByUrlName(def.urlName)!;
      const names = list.fields.map((f) => f.InternalName);
      for (const field of def.fields) expect(names).toContain(field.name);
      expect(list.fields.find((f) => f.InternalName === 'Title')!.Title).toBe(def.titleDisplayName);
      expect(list.fields.find((f) => f.InternalName === 'Title')!.Required).toBe(false);
    }
  });

  it('indexes the columns the app filters on, and the built-in Author column', async () => {
    const site = await setUpSite();
    const indexed = (urlName: string) =>
      site
        .listByUrlName(urlName)!
        .fields.filter((f) => f.Indexed)
        .map((f) => f.InternalName)
        .sort();
    expect(indexed('PurchaseRequests')).toEqual(['Author', 'RequestStatus']);
    expect(indexed('PurchaseRequestLines')).toEqual(['RequestId']);
    expect(indexed('PurchaseSubmissions')).toEqual(['PackageStatus', 'RequestId']);
  });

  it('creates the choice columns with the choices from the domain', async () => {
    const site = await setUpSite();
    const choices = (urlName: string, name: string) => site.listByUrlName(urlName)!.fields.find((f) => f.InternalName === name)!.Choices;
    expect(choices('PurchaseRequests', 'RequestStatus')).toEqual(['Draft', 'Awaiting approval', 'Approved', 'Submitted', 'Returned', 'Processed']);
    expect(choices('PurchaseRequests', 'ReturnStage')).toEqual(['Approval', 'Processing']);
    expect(choices('PurchaseRequestLines', 'PaidBy')).toEqual(['Company', 'Employee']);
    expect(choices('PurchaseRequestLines', 'Category')).toHaveLength(14);
    expect(choices('PurchaseRequests', 'Buyer')).toEqual(['The approver buys it', 'I will buy it myself']);
    expect(choices('PurchaseRequestLines', 'Category')).toContain('R&D Materials & Supplies');
    expect(choices('PurchaseSubmissions', 'SubmissionType')).toEqual(['Approval request', 'Processing package', 'Approval changes notice']);
    expect(choices('PurchaseSubmissions', 'PackageStatus')).toEqual(['Uploading', 'Ready', 'Processing', 'Packaged', 'Failed']);
  });

  it('only adds what is missing when run again, and never removes anything', async () => {
    const site = await setUpSite();
    const requests = site.listByUrlName('PurchaseRequests')!;
    requests.fields = requests.fields.filter((f) => f.InternalName !== 'ApprovalRecord');
    const submissions = site.listByUrlName('PurchaseSubmissions')!;
    submissions.fields = submissions.fields.filter((f) => f.InternalName !== 'QuoteCount');
    const before = site.log.length;
    const admin = serviceFor(site, FAKE_MAX);
    const check = await admin.getSetupStatus();
    expect(check.ready).toBe(false);
    expect(check.lists[0].missingFields).toEqual(['ApprovalRecord']);
    expect(check.lists[2].missingFields).toEqual(['QuoteCount']);
    await admin.runSetup(() => undefined);
    expect((await admin.getSetupStatus()).ready).toBe(true);
    expect(site.log.slice(before).filter((r) => r.url.endsWith('/_api/web/lists'))).toEqual([]);
    expect(site.log.slice(before).filter((r) => r.method === 'DELETE')).toEqual([]);
  });

  it('adds a choice a newer version of the app uses, keeping the ones already there', async () => {
    const site = await setUpSite();
    const status = site.listByUrlName('PurchaseRequests')!.fields.find((f) => f.InternalName === 'RequestStatus')!;
    status.Choices = ['Draft', 'Submitted', 'Custom status'];
    const admin = serviceFor(site, FAKE_MAX);
    const check = await admin.getSetupStatus();
    expect(check.ready).toBe(false);
    expect(check.lists[0].missingChoices).toEqual(['Status: Awaiting approval', 'Status: Approved', 'Status: Returned', 'Status: Processed']);
    await admin.runSetup(() => undefined);
    expect(status.Choices).toEqual(['Draft', 'Submitted', 'Custom status', 'Awaiting approval', 'Approved', 'Returned', 'Processed']);
    expect((await admin.getSetupStatus()).ready).toBe(true);
  });

  it('indexes a column that was not indexed', async () => {
    const site = await setUpSite();
    site.listByUrlName('PurchaseSubmissions')!.fields.find((f) => f.InternalName === 'PackageStatus')!.Indexed = false;
    const admin = serviceFor(site, FAKE_MAX);
    expect((await admin.getSetupStatus()).lists[2].unindexedFields).toEqual(['PackageStatus']);
    const steps: string[] = [];
    await admin.runSetup((s) => steps.push(s));
    expect(steps).toContain('Indexing PackageStatus on Purchase Submissions');
    expect((await admin.getSetupStatus()).ready).toBe(true);
  });

  it('is not ready if the own-items permission could not be set, so the page can show the manual steps', async () => {
    const site = new FakeSharePoint();
    site.refuseItemLevelPermissions = true;
    const status = await serviceFor(site, FAKE_MAX).runSetup(() => undefined);
    expect(status.ready).toBe(false);
    expect(status.lists.every((l) => !l.ownItemsOnly)).toBe(true);
  });

  it('is for administrators only', async () => {
    const site = new FakeSharePoint();
    await expect(serviceFor(site, FAKE_JANE).runSetup(() => undefined)).rejects.toBeInstanceOf(NotAllowedError);
    expect(site.lists.size).toBe(0);
  });

  it('leaves alone a list at one of its addresses that another app made (travel D-077)', async () => {
    for (const [urlName, key] of [
      ['PurchaseRequests', 'requests'],
      ['PurchaseRequestLines', 'lines'],
      ['PurchaseSubmissions', 'submissions']
    ] as const) {
      const site = new FakeSharePoint();
      const other = site.addOtherList(urlName, ['Status']);
      const steps: string[] = [];
      const status = await serviceFor(site, FAKE_MAX).runSetup((s) => steps.push(s));
      expect(status.ready).toBe(false);
      const check = status.lists.find((l) => l.key === key)!;
      expect(check.notOurs).toBe(true);
      expect(steps).toContain(`Left Lists/${urlName} unchanged: that list was not made by this app`);
      // The other list keeps its own columns and settings.
      expect(other.fields.map((f) => f.InternalName)).not.toContain('SubmissionNumber');
      expect(other.fields.map((f) => f.InternalName)).not.toContain('RequestId');
      expect(other.info.ReadSecurity).toBe(1);
      expect(other.info.EnableVersioning).toBe(false);
      // The two lists that were free are created as usual.
      expect(status.lists.filter((l) => l.key !== key).every((l) => l.exists && !l.notOurs && l.ownItemsOnly)).toBe(true);
      await expect(serviceFor(site, FAKE_MAX).getFlowSettings('test', PAGE)).rejects.toThrow();
    }
  });

  it("shares the site with the travel app's lists without touching them", async () => {
    const site = new FakeSharePoint();
    const travel = [site.addOtherList('TravelReports', ['ReportNumber']), site.addOtherList('TravelSubmissions', ['ReportId'])];
    const status = await serviceFor(site, FAKE_MAX).runSetup(() => undefined);
    expect(status.ready).toBe(true);
    expect(travel.every((l) => l.info.ReadSecurity === 1 && l.fields.length < 12)).toBe(true);
  });

  it('still treats its own list as its own when the description was edited', async () => {
    const site = await setUpSite();
    site.listByUrlName('PurchaseRequests')!.info.Description = 'Edited by an owner';
    const status = await serviceFor(site, FAKE_MAX).getSetupStatus();
    expect(status.ready).toBe(true);
    expect(status.lists.every((l) => !l.notOurs)).toBe(true);
  });
});

describe('what is stored in the lists (docs/DATA_MODEL.md)', () => {
  it("writes a request's header, totals, approval record and number as columns", async () => {
    const site = await setUpSite();
    const { id } = await janeRequest(site);
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({
      Title: 'Lab supplies for the Phase 1 assay',
      RequestNumber: 'PR-0001',
      Department: 'R&D',
      ProjectCode: 'NSF SBIR Phase 1 (Award # 2528301)',
      RequestStatus: 'Draft',
      SubmissionCount: 0,
      ApprovalRounds: 0,
      TotalReimburse: 452.3,
      TotalCompany: 0,
      TotalRequest: 452.3,
      BoughtBeforeApproval: false,
      ApprovalRecord: '{"sent":[],"approved":[],"earlier":[]}',
      AuthorId: FAKE_JANE.id
    });
  });

  it("writes a row's values with choice labels and dollars, and each file's kind with its fingerprint", async () => {
    const site = await setUpSite();
    const { lineId } = await janeRequest(site);
    const fields = stored(site, 'PurchaseRequestLines', Number(lineId));
    expect(fields).toMatchObject({
      Title: 'PR-0001 row 1',
      RequestId: 1,
      RowNumber: 1,
      PurchaseDate: '2026-10-12',
      Vendor: 'Acme Lab Supply',
      Description: 'Pipette tips',
      Category: 'R&D Materials & Supplies',
      Amount: 452.3,
      PaidBy: 'Employee'
    });
    const prints = JSON.parse(String(fields.FileFingerprints));
    expect(prints).toEqual([
      { fileName: 'invoice.pdf', sizeBytes: 'synthetic invoice.pdf'.length, fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/), kind: 'receipt' },
      { fileName: 'quote.pdf', sizeBytes: 'synthetic quote.pdf'.length, fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/), kind: 'quote' }
    ]);
    expect(
      site
        .listByUrlName('PurchaseRequestLines')!
        .items.get(Number(lineId))!
        .attachments.map((a) => a.name)
    ).toEqual(['invoice.pdf', 'quote.pdf']);
  });

  it("stores unconfirmed suggestions in the grid's order", async () => {
    const site = await setUpSite();
    const { lineId } = await janeRequest(site);
    await serviceFor(site, FAKE_JANE).updateLine(lineId, { suggested: ['paidBy', 'amount'] });
    expect(stored(site, 'PurchaseRequestLines', Number(lineId)).SuggestedFields).toBe('amount,paidBy');
  });

  it('keeps the receipt after a file is removed: the fingerprints list loses only that file', async () => {
    const site = await setUpSite();
    const { lineId } = await janeRequest(site);
    const jane = serviceFor(site, FAKE_JANE);
    await jane.removeFileFromLine(lineId, 'quote.pdf');
    const prints = JSON.parse(String(stored(site, 'PurchaseRequestLines', Number(lineId)).FileFingerprints));
    expect(prints.map((p: { fileName: string; kind: string }) => [p.fileName, p.kind])).toEqual([['invoice.pdf', 'receipt']]);
    expect(
      site
        .listByUrlName('PurchaseRequestLines')!
        .items.get(Number(lineId))!
        .attachments.map((a) => a.name)
    ).toEqual(['invoice.pdf']);
  });

  it('relabels the rows after a deletion, so the list reads right to anyone viewing it directly', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    const [a, b, c] = await jane.addLinesFromFiles(request.id, [file('a.pdf'), file('b.pdf'), file('c.pdf')], 'receipt');
    const titles = () => [1, 2, 3, 4].map((n) => site.listByUrlName('PurchaseRequestLines')!.items.get(n)?.fields.Title);
    expect(titles()).toEqual(['PR-0001 row 1', 'PR-0001 row 2', 'PR-0001 row 3', undefined]);
    await jane.deleteLine(a.id);
    expect(titles()).toEqual([undefined, 'PR-0001 row 1', 'PR-0001 row 2', undefined]);
    expect([b.id, c.id]).toEqual(['2', '3']);
  });

  it('records the approver as a person column and the time, and clears them when the approval is taken back', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Lab supplies', department: 'R&D' });
    const line = await jane.addEmptyLine(request.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'Acme Lab Supply',
      description: 'Pipette tips',
      category: 'rdMaterials',
      amountCents: 100000
    });
    await jane.addFileToLine(line.id, file('quote.pdf'), 'quote');
    await jane.sendForApproval(request.id);
    // A first send leaves the approver, the time and the return stage as they were made: empty (see "what a first send writes").
    expect(stored(site, 'PurchaseRequests', request.id)).toMatchObject({
      RequestStatus: 'Awaiting approval',
      ApprovalRounds: 1,
      SentForApprovalOn: NOW.toISOString(),
      BoughtBeforeApproval: false,
      ReturnNote: '',
      ReturnStage: null,
      ApprovedOn: null,
      ApprovedBy: null
    });
    expect(JSON.parse(String(stored(site, 'PurchaseRequests', request.id).ApprovalRecord))).toMatchObject({
      sent: [{ key: 'acmelabsupply', vendor: 'Acme Lab Supply', cents: 100000, bought: false }],
      approved: [],
      earlier: []
    });

    const max = serviceFor(site, FAKE_MAX, new Date(2026, 9, 17, 10, 5));
    await max.approveRequest(request.id, { note: 'OK', categories: {} });
    expect(stored(site, 'PurchaseRequests', request.id)).toMatchObject({
      RequestStatus: 'Approved',
      ApprovedOn: new Date(2026, 9, 17, 10, 5).toISOString(),
      ApprovedById: FAKE_MAX.id,
      ApprovedBy: { Id: FAKE_MAX.id, Title: 'Max Wamsley', EMail: 'max.wamsley@example.com' },
      ApprovalNote: 'OK'
    });
    expect(stored(site, 'PurchaseRequestLines', 1)).toMatchObject({ CategoryConfirmedBy: 'Max Wamsley', Category: 'R&D Materials & Supplies' });

    // Back to awaiting approval, then returned: the person and the time are cleared, the stage is written.
    await jane.updateLine(line.id, { amountCents: 130000 });
    await jane.sendForApproval(request.id);
    expect(stored(site, 'PurchaseRequests', request.id)).toMatchObject({ ApprovedBy: null, ApprovedOn: null, ApprovalNote: '' });
    await max.returnRequest(request.id, 'Please add a quote.');
    expect(stored(site, 'PurchaseRequests', request.id)).toMatchObject({
      RequestStatus: 'Returned',
      ReturnNote: 'Please add a quote.',
      ReturnStage: 'Approval',
      ApprovedBy: null
    });
  });

  it('writes the return stage Processing and keeps the approval when a submitted request is returned', async () => {
    const site = await setUpSite();
    const { id, lineId } = await janeRequest(site);
    const jane = serviceFor(site, FAKE_JANE);
    await jane.submitRequest(id, CERTIFICATION);
    await serviceFor(site, FAKE_MAX).returnRequest(id, 'Please attach the itemized invoice.');
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({
      RequestStatus: 'Returned',
      ReturnStage: 'Processing',
      ReturnNote: 'Please attach the itemized invoice.'
    });
    await jane.updateLine(lineId, { description: 'Pipette tips, second box' });
    await jane.submitRequest(id, CERTIFICATION);
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({ RequestStatus: 'Submitted', ReturnNote: '', ReturnStage: null, SubmissionCount: 2 });
  });

  it("writes the submission as the app does, and the flow's columns stay empty", async () => {
    const site = await setUpSite();
    const { id } = await janeRequest(site);
    const jane = serviceFor(site, FAKE_JANE);
    const submission = await jane.submitRequest(id, CERTIFICATION);
    expect(stored(site, 'PurchaseSubmissions', submission.id)).toMatchObject({
      Title: 'PR-0001 submission 1',
      RequestId: id,
      SubmissionType: 'Processing package',
      SubmissionNumber: 1,
      PackageStatus: 'Ready',
      FolderName: '2026-10-12_Jane-Doe_Lab-supplies-for-the-Phase-1-assay_PR-0001',
      PreviousFolderName: '',
      SubmitterName: 'Jane Doe',
      SubmitterEmail: 'jane.doe@example.com',
      CertificationText: CERTIFICATION,
      BusinessPurpose: 'Lab supplies for the Phase 1 assay',
      Department: 'R&D',
      ProjectCode: 'NSF SBIR Phase 1 (Award # 2528301)',
      PurchaseDates: '2026-10-12',
      TotalReimburse: 452.3,
      TotalCompany: 0,
      TotalRequest: 452.3,
      ReceiptCount: 1,
      QuoteCount: 1,
      RowsWithoutReceipt: 0,
      BoughtBeforeApproval: false,
      ApprovedBy: '',
      ApprovedOn: '',
      EmailSubject: 'Purchase request submitted: Jane Doe, Lab supplies for the Phase 1 assay (PR-0001)'
    });
    const fields = stored(site, 'PurchaseSubmissions', submission.id);
    for (const flowColumn of ['FolderLink', 'PackagedAt', 'ErrorMessage']) expect(fields[flowColumn] ?? null).toBeNull();
    expect(String(fields.EmailSummary)).toContain('Submitted by: Jane Doe (jane.doe@example.com)');
  });

  it('writes an approval request as its own type, titled "approval", with no attachments', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Lab supplies', department: 'R&D' });
    const line = await jane.addEmptyLine(request.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'Acme Lab Supply',
      description: 'Pipette tips',
      category: 'rdMaterials',
      amountCents: 100000
    });
    await jane.addFileToLine(line.id, file('quote.pdf'), 'quote');
    const approval = await jane.sendForApproval(request.id);
    expect(stored(site, 'PurchaseSubmissions', approval.id)).toMatchObject({
      Title: 'PR-0001 approval 1',
      SubmissionType: 'Approval request',
      SubmissionNumber: 1,
      PackageStatus: 'Ready',
      FolderName: '',
      CertificationText: '',
      QuoteCount: 1,
      ReceiptCount: 0
    });
    expect(site.listByUrlName('PurchaseSubmissions')!.items.get(approval.id)!.attachments).toEqual([]);
  });

  it('attaches the package files with their content, and the CSV with a byte-order mark', async () => {
    const site = await setUpSite();
    const { id } = await janeRequest(site);
    const submission = await serviceFor(site, FAKE_JANE).submitRequest(id, CERTIFICATION);
    const attachments = site.listByUrlName('PurchaseSubmissions')!.items.get(submission.id)!.attachments;
    expect(attachments.map((a) => a.name).sort()).toEqual(['PR-0001_Purchases.csv', 'Q01_quote.pdf', 'R01_invoice.pdf']);
    const content = async (name: string) => attachments.find((a) => a.name === name)!.content.text();
    expect(await content('R01_invoice.pdf')).toBe('synthetic invoice.pdf');
    expect(await content('Q01_quote.pdf')).toBe('synthetic quote.pdf');
    // The stored file starts with the UTF-8 byte-order mark (travel D-045); reading it as text drops the mark.
    const csv = attachments.find((a) => a.name === 'PR-0001_Purchases.csv')!;
    expect(Array.from(new Uint8Array(await csv.content.arrayBuffer())).slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
    expect(await serviceFor(site, FAKE_JANE).getSubmissionCsv(submission.id)).toContain('Jane Doe (jane.doe@example.com)');
  });

  it('reads items that were edited directly in SharePoint without being fooled or failing (travel D-002)', async () => {
    const site = await setUpSite();
    const { id, lineId } = await janeRequest(site);
    const fields = stored(site, 'PurchaseRequests', id);
    fields.RequestStatus = 'Approved!';
    fields.ApprovalRecord = '{not json';
    fields.ReturnStage = 'Whenever';
    fields.TotalReimburse = 'lots';
    fields.SubmissionCount = -5;
    const line = stored(site, 'PurchaseRequestLines', Number(lineId));
    line.Category = 'Snacks';
    line.FileFingerprints = '[not json';
    const jane = serviceFor(site, FAKE_JANE);
    const { request, lines } = await jane.getRequest(id);
    expect(request).toMatchObject({
      status: 'Draft',
      approval: { sent: [], approved: [], earlier: [] },
      returnStage: '',
      totalReimburseCents: 0,
      submissionCount: 0
    });
    expect(lines[0]).toMatchObject({ category: '' });
    // With the record of the files gone, neither counts as the receipt.
    expect(lines[0].files.map((f) => [f.fileName, f.kind, f.fingerprint])).toEqual([
      ['invoice.pdf', 'quote', ''],
      ['quote.pdf', 'quote', '']
    ]);
  });
});

describe('what the REST calls do, and in what order', () => {
  const methods = (site: FakeSharePoint, from: number) => site.log.slice(from).filter((r) => r.method !== 'GET');

  it('hands a package to the flow last: created Uploading, files attached, request locked, then Ready', async () => {
    const site = await setUpSite();
    const { id } = await janeRequest(site);
    const before = site.log.length;
    await serviceFor(site, FAKE_JANE).submitRequest(id, CERTIFICATION);
    const writes = methods(site, before);
    const kinds = writes.map((r) => {
      if (r.url.includes('PurchaseSubmissions') && r.url.endsWith('/items')) return 'create submission';
      if (r.url.includes('PurchaseSubmissions') && r.url.includes('AttachmentFiles')) return 'attach file';
      if (r.url.includes('PurchaseRequests')) return 'update request';
      if (r.url.includes('PurchaseSubmissions')) return 'update submission';
      return `other ${r.url}`;
    });
    expect(kinds).toEqual(['create submission', 'attach file', 'attach file', 'attach file', 'update request', 'update submission']);
    expect(JSON.parse(writes[0].body!)).toMatchObject({ PackageStatus: 'Uploading', SubmissionType: 'Processing package' });
    expect(JSON.parse(writes[4].body!)).toMatchObject({ RequestStatus: 'Submitted', SubmissionCount: 1 });
    expect(JSON.parse(writes[5].body!)).toEqual({ PackageStatus: 'Ready' });
    expect(writes.every((r) => r.user === JANE.email)).toBe(true);
  });

  it('hands an approval request to the flow last: created Uploading with no files, request locked, then Ready', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Lab supplies', department: 'R&D' });
    const line = await jane.addEmptyLine(request.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'Acme Lab Supply',
      description: 'Pipette tips',
      category: 'rdMaterials',
      amountCents: 100000
    });
    await jane.addFileToLine(line.id, file('quote.pdf'), 'quote');
    const before = site.log.length;
    await jane.sendForApproval(request.id);
    const writes = methods(site, before);
    expect(writes.map((r) => [r.method, r.url.includes('PurchaseSubmissions') ? 'submissions' : 'requests', r.url.endsWith('/items')])).toEqual([
      ['POST', 'submissions', true],
      ['MERGE', 'requests', false],
      ['MERGE', 'submissions', false]
    ]);
    expect(JSON.parse(writes[0].body!)).toMatchObject({ PackageStatus: 'Uploading', SubmissionType: 'Approval request' });
    expect(JSON.parse(writes[1].body!)).toMatchObject({ RequestStatus: 'Awaiting approval' });
    expect(JSON.parse(writes[2].body!)).toEqual({ PackageStatus: 'Ready' });
  });

  it('moves rows and requests to the recycle bin instead of deleting them, rows first', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    const [a] = await jane.addLinesFromFiles(request.id, [file('a.pdf'), file('b.pdf')], 'receipt');
    const before = site.log.length;
    await jane.deleteLine(a.id);
    expect(methods(site, before).some((r) => r.method === 'DELETE' && r.url.includes('/items('))).toBe(false);
    expect(methods(site, before)[0].url).toMatch(/PurchaseRequestLines.*items\(1\)\/recycle\(\)$/);
    const second = site.log.length;
    await jane.deleteRequest(request.id);
    const recycles = methods(site, second).filter((r) => r.url.endsWith('/recycle()'));
    expect(recycles.map((r) => (r.url.includes('PurchaseRequestLines') ? 'line' : 'request'))).toEqual(['line', 'request']);
    expect(methods(site, second).filter((r) => r.method === 'DELETE')).toEqual([]);
    expect(site.listByUrlName('PurchaseRequests')!.items.size).toBe(0);
    expect(site.listByUrlName('PurchaseRequestLines')!.items.size).toBe(0);
  });

  it("asks SharePoint only for the signed-in person's own requests when listing their requests", async () => {
    const site = await setUpSite();
    const before = site.log.length;
    await serviceFor(site, FAKE_JANE).listMyRequests();
    const reads = site.log.slice(before).filter((r) => decodeURIComponent(r.url).includes('PurchaseRequests'));
    expect(reads).toHaveLength(1);
    expect(decodeURIComponent(reads[0].url)).toContain(`$filter=AuthorId eq ${FAKE_JANE.id}`);
    expect(decodeURIComponent(reads[0].url)).toContain('ApprovedBy/EMail');
    expect(decodeURIComponent(reads[0].url)).toContain('$expand=Author,ApprovedBy,ProcessedBy');
  });

  it('keeps the request totals current from the stored fingerprints, without reading the attachments', async () => {
    const site = await setUpSite();
    const { id, lineId } = await janeRequest(site);
    const before = site.log.length;
    await serviceFor(site, FAKE_JANE).updateLine(lineId, { amountCents: 50000 });
    // The row itself is read with its attachments; the read of all the request's rows for the totals is not.
    const reads = site.log.slice(before).filter((r) => r.method === 'GET' && decodeURIComponent(r.url).includes('$filter=RequestId eq'));
    expect(reads).toHaveLength(1);
    expect(decodeURIComponent(reads[0].url)).not.toContain('AttachmentFiles');
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({ TotalReimburse: 500, TotalRequest: 500 });
  });
});

describe('the approvers (P-018, P-020)', () => {
  const owners: FakeOwner[] = [
    { Title: 'Max Wamsley', Email: 'Max.Wamsley@Example.com', PrincipalType: 1 },
    { Title: 'Pat Rivera', Email: 'pat.rivera@example.com', PrincipalType: 1 },
    { Title: 'Clarus Admins', Email: 'admins@example.com', PrincipalType: 4 },
    { Title: 'Site Owners', Email: '', PrincipalType: 8 },
    { Title: '  ', Email: 'blank.title@example.com', PrincipalType: 1 },
    { Title: 'Max Wamsley (second account)', Email: 'max.wamsley@example.com', PrincipalType: 1 },
    { Title: 'No Mail', Email: '', PrincipalType: 1 }
  ];

  it('lists the names of the people in the Owners group, skipping groups and blank names', async () => {
    const site = await setUpSite();
    site.owners = owners;
    expect(await serviceFor(site, FAKE_MAX).listApprovers()).toEqual(['Max Wamsley', 'Pat Rivera', 'Max Wamsley (second account)', 'No Mail']);
    // Anyone may ask; an employee who cannot read the group gets an empty list.
    expect(await serviceFor(site, FAKE_JANE).listApprovers()).toEqual(['Max Wamsley', 'Pat Rivera', 'Max Wamsley (second account)', 'No Mail']);
    site.owners = [];
    expect(await serviceFor(site, FAKE_MAX).listApprovers()).toEqual([]);
  });

  it('returns an empty list when the Owners group cannot be read: refused, missing, or the network is down', async () => {
    for (const status of [403, 404, 500]) {
      const refused = await setUpSite();
      refused.owners = owners;
      refused.ownersStatus = status;
      expect([status, await serviceFor(refused, FAKE_JANE).listApprovers()]).toEqual([status, []]);
    }
    const site = await setUpSite();
    site.owners = owners;
    const offline: SpFetch = (url, init) => (url.includes('AssociatedOwnerGroup') ? Promise.reject(new Error('offline')) : site.fetchAs(FAKE_JANE)(url, init));
    const client = new SpClient(offline, site.webUrl, site.webPath, async () => undefined);
    expect(await new SharePointDataService(client, () => NOW).listApprovers()).toEqual([]);
  });

  it('asks for the Owners group once, by its address on the site, with only the columns it needs', async () => {
    const site = await setUpSite();
    site.owners = owners;
    const before = site.log.length;
    await serviceFor(site, FAKE_MAX).listApprovers();
    const reads = site.log.slice(before).filter((r) => r.url.includes('AssociatedOwnerGroup'));
    expect(reads.map((r) => [r.method, decodeURIComponent(r.url)])).toEqual([
      ['GET', `${site.webUrl}/_api/web/AssociatedOwnerGroup/users?$select=Title,Email,PrincipalType`]
    ]);
  });
});

describe('Flow package settings (travel D-047, P-018)', () => {
  it('reads the Purchase Requests and Purchase Request Lines lists, the library and the administrator for the ledger backup package (P-059)', async () => {
    const site = await setUpSite();
    const config = await serviceFor(site, FAKE_MAX).getBackupFlowSettings('test', PAGE);
    expect(config).toEqual({
      mode: 'test',
      siteUrl: site.webUrl,
      requestsListId: site.listByUrlName('PurchaseRequests')!.id,
      linesListId: site.listByUrlName('PurchaseRequestLines')!.id,
      destinationSiteUrl: site.webUrl,
      libraryUrlName: 'Shared Documents',
      folders: ['Purchases_Test', 'Purchases_Test/Purchases_To_Process'],
      adminEmail: MAX.email,
      appPageUrl: PAGE
    });
    expect(() => buildBackupFlowPackage(config)).not.toThrow();
    // Not before the lists are ready, as for the other flow.
    await expect(serviceFor(new FakeSharePoint(), FAKE_MAX).getBackupFlowSettings('test', PAGE)).rejects.toThrow();
  });

  it('reads the Purchase Submissions list, the test library, the administrator and the approvers for a test package', async () => {
    const site = await setUpSite();
    site.owners = [
      { Title: 'Max Wamsley', Email: 'MAX@example.com', PrincipalType: 1 },
      { Title: 'Pat Rivera', Email: 'pat.rivera@example.com', PrincipalType: 1 }
    ];
    const config = await serviceFor(site, FAKE_MAX).getFlowSettings('test', PAGE);
    expect(config).toEqual({
      mode: 'test',
      siteUrl: site.webUrl,
      submissionsListId: site.listByUrlName('PurchaseSubmissions')!.id,
      destinationSiteUrl: site.webUrl,
      libraryUrlName: 'Shared Documents',
      folders: ['Purchases_Test', 'Purchases_Test/Purchases_To_Process'],
      adminEmail: MAX.email,
      approverEmails: ['max@example.com', 'pat.rivera@example.com'],
      approverSource: 'owners',
      appPageUrl: PAGE
    });
    expect(site.webUrl).toBe('https://contoso.sharepoint.com/sites/FormsAndApps');
  });

  it('lists each approver once, in lower case, from the people in the Owners group only', async () => {
    const site = await setUpSite();
    site.owners = [
      { Title: 'Max Wamsley', Email: 'Max.Wamsley@Example.com', PrincipalType: 1 },
      { Title: 'Max again', Email: 'max.wamsley@example.com', PrincipalType: 1 },
      { Title: 'Clarus Admins', Email: 'admins@example.com', PrincipalType: 4 },
      { Title: 'No Mail', Email: '', PrincipalType: 1 },
      { Title: 'Two addresses', Email: 'a@example.com; b@example.com', PrincipalType: 1 },
      { Title: 'Spaces', Email: 'not an address', PrincipalType: 1 },
      // Addresses go into the flow as text, so anything that could read as an expression or markup is refused.
      { Title: 'Braces', Email: 'x@exa{mple}.com', PrincipalType: 1 },
      { Title: 'Expression', Email: 'x@{outputs(1)}.com', PrincipalType: 1 },
      { Title: 'Quotes', Email: 'a"b@example.com', PrincipalType: 1 },
      { Title: 'Markup', Email: '<b>@example.com', PrincipalType: 1 },
      { Title: 'Pat Rivera', Email: ' pat.rivera@example.com ', PrincipalType: 1 }
    ];
    const config = await serviceFor(site, FAKE_MAX).getFlowSettings('test', PAGE);
    expect(config.approverEmails).toEqual(['max.wamsley@example.com', 'pat.rivera@example.com']);
  });

  it('leaves out an Owner address the package cannot carry safely, keeps an apostrophe, and caps the list at what the package allows', async () => {
    const site = await setUpSite();
    site.owners = [
      { Title: 'Max Wamsley', Email: 'max@example.com', PrincipalType: 1 },
      { Title: "Pat O'Brien", Email: "pat.o'brien@example.com", PrincipalType: 1 },
      { Title: 'Jose', Email: 'josé@example.com', PrincipalType: 1 }
    ];
    const admin = serviceFor(site, FAKE_MAX);
    const config = await admin.getFlowSettings('test', PAGE);
    expect(config.approverEmails).toEqual(['max@example.com', "pat.o'brien@example.com"]);
    expect(() => checkFlowConfig(config)).not.toThrow();
    site.owners = Array.from({ length: MAX_APPROVERS + 5 }, (_, i) => ({ Title: `Owner ${i}`, Email: `owner${i}@example.com`, PrincipalType: 1 }));
    const crowded = await admin.getFlowSettings('test', PAGE);
    expect(crowded.approverEmails).toHaveLength(MAX_APPROVERS);
    expect(crowded.approverEmails[0]).toBe('owner0@example.com');
    expect(() => checkFlowConfig(crowded)).not.toThrow();
  });

  it("falls back to the administrator's own address when no approver can be read or none has an address", async () => {
    const site = await setUpSite();
    const admin = serviceFor(site, FAKE_MAX);
    expect((await admin.getFlowSettings('test', PAGE)).approverEmails).toEqual([MAX.email]);
    expect((await admin.getFlowSettings('test', PAGE)).approverSource).toBe('administrator');
    site.owners = [
      { Title: 'No Mail', Email: '', PrincipalType: 1 },
      { Title: 'Clarus Admins', Email: 'admins@example.com', PrincipalType: 4 }
    ];
    expect((await admin.getFlowSettings('test', PAGE)).approverEmails).toEqual([MAX.email]);
    site.owners = [{ Title: 'Pat Rivera', Email: 'pat.rivera@example.com', PrincipalType: 1 }];
    site.ownersStatus = 403;
    const config = await admin.getFlowSettings('test', PAGE);
    expect(config.approverEmails).toEqual([MAX.email]);
    expect(config.approverSource).toBe('administrator');
    expect(config.adminEmail).toBe(MAX.email);
  });

  it('checks, without changing anything, that the folders Max creates exist, for a live package (P-064)', async () => {
    const site = await setUpSite();
    const admin = serviceFor(site, FAKE_MAX);
    await expect(admin.getFlowSettings('live', PAGE)).rejects.toThrow('could not be found');
    site.libraries.add('/sites/FormsandApps/Shared Documents');
    const library = '/sites/FormsandApps/Shared Documents';
    // Each folder is asked for in turn, and the message names the one that is missing.
    await expect(admin.getFlowSettings('live', PAGE)).rejects.toThrow('The folder Documents / App Output / Purchases_To_Process was not found');
    site.folders.add(`${library}/App Output/Purchases_To_Process`);
    await expect(admin.getFlowSettings('live', PAGE)).rejects.toThrow('The folder Documents / App Output / Purchase_Receipts was not found');
    site.folders.add(`${library}/App Output/Purchase_Receipts`);
    await expect(admin.getFlowSettings('live', PAGE)).rejects.toThrow('The folder Documents / App Output / Ledger_Backups was not found');
    site.folders.add(`${library}/App Output/Ledger_Backups`);
    const before = site.log.length;
    const config = await admin.getFlowSettings('live', PAGE);
    expect(config.mode).toBe('live');
    expect(config.siteUrl).toBe(site.webUrl);
    expect(config.destinationSiteUrl).toBe('https://claruslabsusa.sharepoint.com/sites/FormsandApps');
    expect(config.libraryUrlName).toBe('Shared Documents');
    expect(config.folders).toEqual(['App Output', 'App Output/Purchases_To_Process']);
    // Read only: nothing is created and nothing is set.
    expect(site.log.slice(before).every((r) => r.method === 'GET')).toBe(true);
  });

  it('also refuses a test package until the test folders exist, and names the one that is missing (P-064)', async () => {
    const site = await setUpSite();
    const admin = serviceFor(site, FAKE_MAX);
    expect((await admin.getFlowSettings('test', PAGE)).folders).toEqual(['Purchases_Test', 'Purchases_Test/Purchases_To_Process']);
    site.folders.delete('/sites/FormsAndApps/Shared Documents/Purchases_Test/Ledger_Backups');
    await expect(admin.getFlowSettings('test', PAGE)).rejects.toThrow('The folder Documents / Purchases_Test / Ledger_Backups was not found');
    site.folders.clear();
    await expect(admin.getFlowSettings('test', PAGE)).rejects.toThrow(messages.flowFolderMissing('Documents / Purchases_Test / Purchases_To_Process'));
  });

  it('needs the lists first, and is for administrators only', async () => {
    const site = new FakeSharePoint();
    await expect(serviceFor(site, FAKE_MAX).getFlowSettings('test', PAGE)).rejects.toThrow(messages.flowNeedsLists);
    await expect(serviceFor(await setUpSite(), FAKE_JANE).getFlowSettings('test', PAGE)).rejects.toBeInstanceOf(NotAllowedError);
  });
});

describe('file previews', () => {
  it("loads the file as the app, so the site's download settings cannot block it, with the right type", async () => {
    const site = await setUpSite();
    const { lineId } = await janeRequest(site);
    const jane = serviceFor(site, FAKE_JANE);
    const line = (await jane.getRequest(1)).lines[0];
    const url = await jane.filePreviewUrl(lineId, line.files[0]);
    expect(url.startsWith('blob:')).toBe(true);
    URL.revokeObjectURL(url);
  });
});

describe('waiting while SharePoint is busy', () => {
  it('waits and tries again, using the time SharePoint asked for', async () => {
    const site = await setUpSite();
    const waits: number[] = [];
    const client = new SpClient(site.fetchAs(FAKE_JANE), site.webUrl, site.webPath, async (ms) => {
      waits.push(ms);
    });
    const jane = new SharePointDataService(client, () => NOW);
    await jane.getCurrentUser();
    site.busyReplies = 2;
    const request = await createOwn(jane);
    expect(request.requestNumber).toBe('PR-0001');
    expect(waits).toEqual([1000, 1000]);
  });

  it('gives up with a plain message after four busy replies', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    await jane.getCurrentUser();
    site.busyReplies = 10;
    const failure = await jane.createRequest().then(
      () => undefined,
      (e: unknown) => e
    );
    expect(failure).toBeInstanceOf(SharePointRequestError);
    expect((failure as SharePointRequestError).status).toBe(429);
    expect((failure as SharePointRequestError).message).toBe(messages.spBusy);
    site.busyReplies = 0;
    // Nothing was half made: the failed request left no item behind.
    expect(site.listByUrlName('PurchaseRequests')!.items.size).toBe(0);
  });
});

describe("rows and submissions belong to the request's owner (travel D-002, D-003)", () => {
  /** What Sam can do with the list itself: make an item that names Jane's request. */
  async function samMakes(site: FakeSharePoint, urlName: string, fields: Record<string, unknown>): Promise<number> {
    const sam = new SpClient(site.fetchAs(FAKE_SAM), site.webUrl, site.webPath, async () => undefined);
    const created = await sam.post<{ Id: number }>(`${sam.listPath(urlName)}/items`, fields);
    return created!.Id;
  }

  /** Jane's request needing approval: Acme Lab Supply $1,000.00 with a quote, and a small purchase. */
  async function janeBig(site: FakeSharePoint): Promise<{ id: number; lines: string[] }> {
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Lab supplies', department: 'R&D' });
    const rows: string[] = [];
    for (const [vendor, amountCents] of [
      ['Acme Lab Supply', 100000],
      ['Northwind Office Supply', 8645]
    ] as const) {
      const line = await jane.addEmptyLine(request.id);
      await jane.updateLine(line.id, { date: '2026-10-20', vendor, description: 'Supplies', category: 'rdMaterials', amountCents, paidBy: 'company' });
      rows.push(line.id);
    }
    await jane.addFileToLine(rows[0], file('quote.pdf'), 'quote');
    return { id: request.id, lines: rows };
  }

  it("ignores a row someone else made that names the request: not in the approver's view, the duplicate checks or the approval", async () => {
    const site = await setUpSite();
    const { id, lines } = await janeBig(site);
    const forged = await samMakes(site, 'PurchaseRequestLines', {
      Title: 'PR-0001 row 3',
      RequestId: id,
      RowNumber: 3,
      PurchaseDate: '2026-10-20',
      Vendor: 'Acme Lab Supply',
      Description: 'Not part of this request',
      Category: 'Office Supplies',
      Amount: 5000,
      PaidBy: 'Employee'
    });
    const jane = serviceFor(site, FAKE_JANE);
    const max = serviceFor(site, FAKE_MAX, new Date(2026, 9, 17, 10, 5));
    expect((await jane.getRequest(id)).lines.map((l) => l.id)).toEqual(lines);
    expect((await max.getRequest(id)).lines.map((l) => l.id)).toEqual(lines);
    expect((await max.listAllLineRefs()).map((r) => r.line.id)).toEqual(lines);
    const other = await jane.createRequest();
    expect((await max.getOwnerOtherLines(other.id)).map((r) => r.line.id)).toEqual(lines);
    // Sent and approved as Jane made it: $1,000.00 for Acme, not $6,000.00.
    expect((await jane.sendForApproval(id)).emailSummary).toContain('- Acme Lab Supply: $1,000.00 (quote attached)');
    const approved = await max.approveRequest(id, { note: '', categories: {} });
    expect(approved.approval.approved.map((g) => [g.vendor, g.cents])).toEqual([['Acme Lab Supply', 100000]]);
    expect(stored(site, 'PurchaseRequestLines', forged).CategoryConfirmedBy ?? null).toBeNull();
  });

  it('ignores such a row even where the list lets everyone read every row: not in the request or its totals, and the owner cannot change it', async () => {
    const site = await setUpSite();
    const { id, lines } = await janeBig(site);
    const forged = await samMakes(site, 'PurchaseRequestLines', {
      Title: 'x',
      RequestId: id,
      RowNumber: 3,
      Vendor: 'Acme Lab Supply',
      Amount: 5000,
      PaidBy: 'Employee'
    });
    site.listByUrlName('PurchaseRequestLines')!.info.ReadSecurity = 1;
    const jane = serviceFor(site, FAKE_JANE);
    expect((await jane.getRequest(id)).lines.map((l) => l.id)).toEqual(lines);
    // The totals Jane's changes keep current leave it out.
    await jane.updateLine(lines[1], { amountCents: 9000 });
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({ TotalCompany: 1090, TotalRequest: 1090, TotalReimburse: 0 });
    // It is not hers to change through the app either.
    expect((await refusal(jane.updateLine(String(forged), { vendor: 'Changed' }))).message).toBe(messages.spNotFound);
    expect((await refusal(jane.deleteLine(String(forged)))).message).toBe(messages.spNotFound);
    expect(stored(site, 'PurchaseRequestLines', forged).Vendor).toBe('Acme Lab Supply');
    // And it is not sent for approval.
    expect((await jane.sendForApproval(id)).emailSummary).toContain('- Acme Lab Supply: $1,000.00 (quote attached)');
    expect((await jane.getRequest(id)).request.approval.sent.map((g) => g.cents)).toEqual([100000]);
  });

  it('ignores a submission someone else made that names the request, and will not retry it', async () => {
    const site = await setUpSite();
    const { id } = await janeBig(site);
    const real = await serviceFor(site, FAKE_JANE).sendForApproval(id);
    const forged = await samMakes(site, 'PurchaseSubmissions', {
      Title: 'PR-0001 approval 2',
      RequestId: id,
      SubmissionType: SUBMISSION_TYPE_LABELS.approval,
      SubmissionNumber: 2,
      PackageStatus: 'Failed',
      EmailSummary: 'Not from Jane'
    });
    const max = serviceFor(site, FAKE_MAX);
    expect((await max.listSubmissions()).map((s) => s.id)).toEqual([real.id]);
    expect((await max.listSubmissionsForRequest(id)).map((s) => s.id)).toEqual([real.id]);
    expect((await refusal(max.retryPackaging(forged))).message).toBe(messages.spNotFound);
    expect(stored(site, 'PurchaseSubmissions', forged).PackageStatus).toBe('Failed');
  });

  it('asks SharePoint for the author of every row and submission it reads', async () => {
    const site = await setUpSite();
    const { id } = await janeBig(site);
    const before = site.log.length;
    await serviceFor(site, FAKE_MAX).getRequest(id);
    await serviceFor(site, FAKE_MAX).listSubmissionsForRequest(id);
    await serviceFor(site, FAKE_MAX).listAllLineRefs();
    const reads = site.log
      .slice(before)
      .map((r) => decodeURIComponent(r.url))
      .filter((url) => /PurchaseRequestLines|PurchaseSubmissions/.test(url) && url.includes('/items?'));
    expect(reads.length).toBeGreaterThanOrEqual(3);
    for (const url of reads) expect(url).toMatch(/\$select=Id,AuthorId,/);
  });
});

/** The columns each change to a request wrote, in order, from log entry `from` on. */
const requestWrites = (site: FakeSharePoint, from: number) =>
  site.log
    .slice(from)
    .filter((r) => r.method === 'MERGE' && decodeURIComponent(r.url).includes("Lists/PurchaseRequests')/items("))
    .map((r) => JSON.parse(r.body!) as Record<string, unknown>);

describe('what a first send writes (P-019)', () => {
  it('sends a Draft without clearing an approver, a time or a return stage it never had, and clears them when there are some', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Lab supplies', department: 'R&D' });
    const line = await jane.addEmptyLine(request.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'Acme Lab Supply',
      description: 'Pipette tips',
      category: 'rdMaterials',
      amountCents: 100000
    });
    await jane.addFileToLine(line.id, file('quote.pdf'), 'quote');

    let from = site.log.length;
    await jane.sendForApproval(request.id);
    const [first] = requestWrites(site, from);
    expect(first).toMatchObject({ RequestStatus: 'Awaiting approval', ApprovalRounds: 1, ReturnNote: '' });
    for (const column of ['ApprovedById', 'ApprovedOn', 'ApprovalNote', 'ReturnStage']) expect(Object.keys(first)).not.toContain(column);

    // Approved, then raised past the allowance and sent again: the approval is taken back.
    const max = serviceFor(site, FAKE_MAX, new Date(2026, 9, 17, 10, 5));
    await max.approveRequest(request.id, { note: 'OK', categories: {} });
    await jane.updateLine(line.id, { amountCents: 130000 });
    from = site.log.length;
    await jane.sendForApproval(request.id);
    const [second] = requestWrites(site, from);
    expect(second).toMatchObject({ ApprovedById: null, ApprovedOn: null, ApprovalNote: '' });
    expect(Object.keys(second)).not.toContain('ReturnStage');

    // Returned at the approval step and sent again: the return stage is cleared; the approval was already taken back.
    await max.returnRequest(request.id, 'Please add a second quote.');
    from = site.log.length;
    await jane.sendForApproval(request.id);
    const [third] = requestWrites(site, from);
    expect(third).toMatchObject({ ReturnStage: null, ReturnNote: '' });
    expect(Object.keys(third)).not.toContain('ApprovedById');
  });

  it('submits a Draft without clearing a return stage it never had, and clears one after a return', async () => {
    const site = await setUpSite();
    const { id } = await janeRequest(site);
    const jane = serviceFor(site, FAKE_JANE);
    let from = site.log.length;
    await jane.submitRequest(id, CERTIFICATION);
    const [first] = requestWrites(site, from);
    expect(first).toMatchObject({ RequestStatus: 'Submitted', SubmissionCount: 1, ReturnNote: '' });
    expect(Object.keys(first)).not.toContain('ReturnStage');
    await serviceFor(site, FAKE_MAX).returnRequest(id, 'Please attach the itemized invoice.');
    from = site.log.length;
    await jane.submitRequest(id, CERTIFICATION);
    expect(requestWrites(site, from)[0]).toMatchObject({ RequestStatus: 'Submitted', SubmissionCount: 2, ReturnStage: null });
  });
});

describe('what approving and returning write (P-019)', () => {
  const APPROVED_AT = new Date(2026, 9, 17, 10, 5);

  /** Jane's request with Acme Lab Supply at $1,000.00 and a quote, sent for approval for the first time. */
  async function sentOnce(site: FakeSharePoint): Promise<number> {
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Lab supplies', department: 'R&D' });
    const line = await jane.addEmptyLine(request.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'Acme Lab Supply',
      description: 'Pipette tips',
      category: 'rdMaterials',
      amountCents: 100000
    });
    await jane.addFileToLine(line.id, file('quote.pdf'), 'quote');
    await jane.sendForApproval(request.id);
    return request.id;
  }

  it('approves a request that was never returned without clearing a return stage it never had', async () => {
    const site = await setUpSite();
    const id = await sentOnce(site);
    const from = site.log.length;
    await serviceFor(site, FAKE_MAX, APPROVED_AT).approveRequest(id, { note: 'OK', categories: {} });
    const [write] = requestWrites(site, from);
    expect(write).toMatchObject({
      RequestStatus: 'Approved',
      ApprovedById: FAKE_MAX.id,
      ApprovedOn: APPROVED_AT.toISOString(),
      ApprovalNote: 'OK',
      ReturnNote: ''
    });
    expect(Object.keys(write)).not.toContain('ReturnStage');
  });

  it('clears a return stage left on a request that is awaiting approval, for example by an edit in SharePoint, when it is approved', async () => {
    const site = await setUpSite();
    const id = await sentOnce(site);
    stored(site, 'PurchaseRequests', id).ReturnStage = 'Approval';
    const from = site.log.length;
    const approved = await serviceFor(site, FAKE_MAX, APPROVED_AT).approveRequest(id, { note: '', categories: {} });
    expect(requestWrites(site, from)[0]).toMatchObject({ RequestStatus: 'Approved', ReturnStage: null });
    expect(approved.returnStage).toBe('');
  });

  it('returns a request that never held an approval without clearing an approver, a time or a note it never had', async () => {
    const site = await setUpSite();
    const id = await sentOnce(site);
    const from = site.log.length;
    await serviceFor(site, FAKE_MAX, APPROVED_AT).returnRequest(id, 'Please add a second quote.');
    const [write] = requestWrites(site, from);
    expect(write).toMatchObject({ RequestStatus: 'Returned', ReturnNote: 'Please add a second quote.', ReturnStage: 'Approval' });
    for (const column of ['ApprovedById', 'ApprovedOn', 'ApprovalNote']) expect(Object.keys(write)).not.toContain(column);
    expect(JSON.parse(String(write.ApprovalRecord))).toMatchObject({
      sent: [{ key: 'acmelabsupply', vendor: 'Acme Lab Supply', cents: 100000, bought: false }],
      approved: [],
      earlier: []
    });
  });

  it('clears an approval left on a request that is awaiting approval when it is returned', async () => {
    const site = await setUpSite();
    const id = await sentOnce(site);
    const fields = stored(site, 'PurchaseRequests', id);
    Object.assign(fields, {
      ApprovedOn: APPROVED_AT.toISOString(),
      ApprovedById: FAKE_MAX.id,
      ApprovedBy: { Id: FAKE_MAX.id, Title: FAKE_MAX.title, EMail: FAKE_MAX.email },
      ApprovalNote: 'Left by an edit'
    });
    const from = site.log.length;
    await serviceFor(site, FAKE_MAX, APPROVED_AT).returnRequest(id, 'Please add a second quote.');
    expect(requestWrites(site, from)[0]).toMatchObject({
      RequestStatus: 'Returned',
      ReturnStage: 'Approval',
      ApprovedById: null,
      ApprovedOn: null,
      ApprovalNote: ''
    });
  });

  it('writes only the status, the note and the stage when a submitted request is returned', async () => {
    const site = await setUpSite();
    const { id } = await janeRequest(site);
    await serviceFor(site, FAKE_JANE).submitRequest(id, CERTIFICATION);
    const from = site.log.length;
    await serviceFor(site, FAKE_MAX).returnRequest(id, 'Please attach the itemized invoice.');
    expect(requestWrites(site, from)).toEqual([{ RequestStatus: 'Returned', ReturnNote: 'Please attach the itemized invoice.', ReturnStage: 'Processing' }]);
  });
});

describe('the request number (P-026)', () => {
  it('is made from the item ID, even if writing the column failed or it was edited directly', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    site.failWhen = (r) => (r.method === 'MERGE' && (r.body ?? '').includes('RequestNumber') ? 500 : undefined);
    await expect(jane.createRequest()).rejects.toBeInstanceOf(SharePointRequestError);
    site.failWhen = undefined;
    expect(stored(site, 'PurchaseRequests', 1).RequestNumber).toBeNull();
    expect((await jane.listMyRequests()).map((r) => r.requestNumber)).toEqual(['PR-0001']);
    stored(site, 'PurchaseRequests', 1).RequestNumber = 'PR-0999';
    expect((await jane.getRequest(1)).request.requestNumber).toBe('PR-0001');
    const line = await jane.addEmptyLine(1);
    expect(stored(site, 'PurchaseRequestLines', Number(line.id)).Title).toBe('PR-0001 row 1');
    // The administrator's lists say the same.
    expect((await serviceFor(site, FAKE_MAX).listAllRequests()).map((r) => r.requestNumber)).toEqual(['PR-0001']);
    // A new request still writes the column, for anyone viewing the list.
    const next = await jane.createRequest();
    expect(stored(site, 'PurchaseRequests', next.id).RequestNumber).toBe('PR-0002');
  });
});

describe('recording what kind of file each attachment is (P-021)', () => {
  it('takes a file off again when its kind cannot be recorded, so a quote can never be left looking like a receipt', async () => {
    const site = await setUpSite();
    const { id, lineId } = await janeRequest(site);
    const jane = serviceFor(site, FAKE_JANE);
    const attachmentsOf = (lineNumber: number) =>
      site
        .listByUrlName('PurchaseRequestLines')!
        .items.get(lineNumber)!
        .attachments.map((a) => a.name);
    const printsBefore = stored(site, 'PurchaseRequestLines', Number(lineId)).FileFingerprints;
    const rowsBefore = site.listByUrlName('PurchaseRequestLines')!.items.size;
    site.failWhen = (r) => (r.method === 'MERGE' && (r.body ?? '').includes('FileFingerprints') ? 500 : undefined);

    await expect(jane.addFileToLine(lineId, file('second-quote.pdf'), 'quote')).rejects.toBeInstanceOf(SharePointRequestError);
    expect(attachmentsOf(Number(lineId))).toEqual(['invoice.pdf', 'quote.pdf']);
    expect(stored(site, 'PurchaseRequestLines', Number(lineId)).FileFingerprints).toBe(printsBefore);
    // A file dropped as a new row: the new row is taken away too.
    await expect(jane.addLinesFromFiles(id, [file('dropped-quote.pdf')], 'quote')).rejects.toBeInstanceOf(SharePointRequestError);
    expect(site.listByUrlName('PurchaseRequestLines')!.items.size).toBe(rowsBefore);

    site.failWhen = undefined;
    expect((await jane.getRequest(id)).lines.map((l) => l.files.map((f) => [f.fileName, f.kind]))).toEqual([
      [
        ['invoice.pdf', 'receipt'],
        ['quote.pdf', 'quote']
      ]
    ]);
  });

  it('does not count a file added directly in SharePoint, with no record of its kind, as the receipt', async () => {
    const site = await setUpSite();
    const jane = serviceFor(site, FAKE_JANE);
    const request = await createOwn(jane);
    await jane.updateRequest(request.id, { businessPurpose: 'Postage', department: 'R&D' });
    const line = await jane.addEmptyLine(request.id);
    await jane.updateLine(line.id, { date: '2026-10-20', vendor: 'QuickShip Postage', description: 'Postage', category: 'shipping', amountCents: 2500 });
    site
      .listByUrlName('PurchaseRequestLines')!
      .items.get(Number(line.id))!
      .attachments.push({ name: 'slip.pdf', content: new Blob(['synthetic slip']) });
    expect((await jane.getRequest(request.id)).lines[0].files.map((f) => [f.fileName, f.kind])).toEqual([['slip.pdf', 'quote']]);
    const error = await jane.submitRequest(request.id, CERTIFICATION).then(
      () => undefined,
      (e: unknown) => e
    );
    expect((error as { issues?: { field: string }[] }).issues?.map((i) => i.field)).toEqual(['receipt']);
  });
});

/** The error a call was refused with, which must be a NotAllowedError. */
async function refusal(call: Promise<unknown>): Promise<Error> {
  try {
    await call;
  } catch (e) {
    expect(e).toBeInstanceOf(NotAllowedError);
    return e as Error;
  }
  throw new Error('The call was allowed, but it should have been refused.');
}

describe('a request the approver buys: what is stored, and whose rows and submissions belong to it (P-037, P-039, P-040)', () => {
  /** An item made directly in the list by this person, as anyone who can add to it could. */
  async function postAs(site: FakeSharePoint, user: FakeUser, urlName: string, fields: Record<string, unknown>): Promise<number> {
    const client = new SpClient(site.fetchAs(user), site.webUrl, site.webPath, async () => undefined);
    const created = await client.post<{ Id: number }>(`${client.listPath(urlName)}/items`, fields);
    return created!.Id;
  }

  /** Jane asks for two purchases the approver will buy, certifies, and Max approves. */
  async function approvedForMax(site: FakeSharePoint, buyer: 'approver' | 'self' = 'approver'): Promise<{ id: number; lines: string[] }> {
    const jane = serviceFor(site, FAKE_JANE);
    const created = await jane.createRequest();
    await jane.updateRequest(created.id, { businessPurpose: 'Lab supplies', department: 'R&D', buyer });
    const lines: string[] = [];
    for (const [vendor, amountCents] of [
      ['Acme Lab Supply', 100000],
      ['Northwind Office Supply', 8645]
    ] as const) {
      const line = await jane.addEmptyLine(created.id);
      await jane.updateLine(line.id, {
        date: '2026-10-20',
        vendor,
        description: 'Supplies',
        category: 'rdMaterials',
        amountCents,
        paidBy: 'company',
        itemLink: `https://www.example.com/${encodeURIComponent(vendor)}`
      });
      lines.push(line.id);
    }
    await jane.addFileToLine(lines[0], file('quote.pdf'), 'quote');
    if (buyer === 'approver') await jane.sendForApproval(created.id, CERTIFICATION);
    else await jane.sendForApproval(created.id);
    await serviceFor(site, FAKE_MAX, new Date(2026, 9, 17, 10, 5)).approveRequest(created.id, { note: 'OK', categories: {} });
    return { id: created.id, lines };
  }

  it('stores who buys as its choice, the link and the reason as columns, and the rows as sent in the approval record', async () => {
    const site = await setUpSite();
    const { id, lines } = await approvedForMax(site);
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({ Buyer: 'The approver buys it', RequestStatus: 'Approved', ApprovedById: FAKE_MAX.id });
    expect(stored(site, 'PurchaseRequestLines', Number(lines[0]))).toMatchObject({
      ItemLink: 'https://www.example.com/Acme%20Lab%20Supply',
      PaidBy: 'Company',
      Amount: 1000
    });
    const record = JSON.parse(String(stored(site, 'PurchaseRequests', id).ApprovalRecord));
    expect(record.rows.map((r: { vendor: string; amountCents: number }) => [r.vendor, r.amountCents])).toEqual([
      ['Acme Lab Supply', 100000],
      ['Northwind Office Supply', 8645]
    ]);
    // The employee's certification is on the approval request, the only record of it when the approver buys.
    expect(stored(site, 'PurchaseSubmissions', 1)).toMatchObject({
      SubmissionType: SUBMISSION_TYPE_LABELS.approval,
      SubmitterEmail: JANE.email,
      CertificationText: CERTIFICATION
    });
    // The employee buys: the other choice is stored as its label.
    await serviceFor(site, FAKE_JANE).updateRequest((await serviceFor(site, FAKE_JANE).createRequest()).id, { buyer: 'self' });
    expect(stored(site, 'PurchaseRequests', id + 1).Buyer).toBe('I will buy it myself');
  });

  it('counts the rows and the package the approver made, and not those of anyone else, including another site Owner', async () => {
    const site = await setUpSite();
    const { id, lines } = await approvedForMax(site);
    const max = serviceFor(site, FAKE_MAX, new Date(2026, 9, 18, 9, 0));
    const added = await max.addEmptyLine(id);
    await max.updateLine(added.id, { vendor: 'Courier Co', description: 'Courier', category: 'shipping', amountCents: 1500 });
    const forgedBySam = await postAs(site, FAKE_SAM, 'PurchaseRequestLines', {
      Title: 'x',
      RequestId: id,
      RowNumber: 4,
      Vendor: 'Acme Lab Supply',
      Amount: 5000,
      PaidBy: 'Company'
    });
    const forgedByOlive = await postAs(site, FAKE_USERS[OLIVE.email], 'PurchaseRequestLines', {
      Title: 'y',
      RequestId: id,
      RowNumber: 5,
      Vendor: 'Acme Lab Supply',
      Amount: 7000,
      PaidBy: 'Company'
    });
    // The approver's own row counts, in the request, its totals and the duplicate checks; the others' do not.
    expect((await max.getRequest(id)).lines.map((l) => l.id)).toEqual([...lines, added.id]);
    expect((await max.listAllLineRefs()).map((r) => r.line.id)).toEqual([...lines, added.id]);
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({ TotalCompany: 1000 + 86.45 + 15, TotalReimburse: 0 });
    expect((await refusal(max.updateLine(String(forgedBySam), { vendor: 'Changed' }))).message).toBe(messages.spNotFound);
    expect((await refusal(max.updateLine(String(forgedByOlive), { vendor: 'Changed' }))).message).toBe(messages.spNotFound);
    // Max buys it. The package he makes is his own item, which belongs to the request, and the flow's work on it is retried as usual.
    for (const line of (await max.getRequest(id)).lines) await max.addFileToLine(line.id, file(`receipt-${line.rowNumber}.pdf`), 'receipt');
    const package_ = await max.markPurchased(id);
    expect(stored(site, 'PurchaseSubmissions', package_.id)).toMatchObject({
      AuthorId: FAKE_MAX.id,
      SubmitterName: 'Max Wamsley',
      SubmissionType: SUBMISSION_TYPE_LABELS.package
    });
    expect((await max.listSubmissions()).map((s) => [s.id, s.type])).toEqual([
      [1, 'approval'],
      [package_.id, 'package']
    ]);
    expect((await max.listSubmissionsForRequest(id)).map((s) => s.type)).toEqual(['approval', 'package']);
    // A submission anyone else made that names the request is ignored here too.
    const forgedSubmission = await postAs(site, FAKE_SAM, 'PurchaseSubmissions', {
      Title: 'z',
      RequestId: id,
      SubmissionType: SUBMISSION_TYPE_LABELS.package,
      SubmissionNumber: 2,
      PackageStatus: 'Failed'
    });
    expect((await max.listSubmissions()).map((s) => s.id)).not.toContain(forgedSubmission);
    expect((await refusal(max.retryPackaging(forgedSubmission))).message).toBe(messages.spNotFound);
  });

  it("shows the employee only what the employee made: rows and the package the approver made are the approver's items", async () => {
    const site = await setUpSite();
    const { id, lines } = await approvedForMax(site);
    const max = serviceFor(site, FAKE_MAX, new Date(2026, 9, 18, 9, 0));
    const added = await max.addEmptyLine(id);
    await max.updateLine(added.id, { vendor: 'Courier Co', description: 'Courier', category: 'shipping', amountCents: 1500, sameReceiptAsRow: 1 });
    await max.addFileToLine(lines[0], file('r.pdf'), 'receipt');
    await max.addFileToLine(lines[1], file('r2.pdf'), 'receipt');
    await max.markPurchased(id);
    const jane = serviceFor(site, FAKE_JANE);
    // The list shows each person only their own items (travel D-003), so the row Max added is not in Jane's view; her own rows, as Max changed them, are.
    expect((await jane.getRequest(id)).lines.map((l) => l.id)).toEqual(lines);
    expect((await jane.listSubmissionsForRequest(id)).map((s) => s.type)).toEqual(['approval']);
    expect((await jane.getRequest(id)).request.status).toBe('Submitted');
  });

  it('does not count a row the approver made on a request the employee buys', async () => {
    const site = await setUpSite();
    const { id, lines } = await approvedForMax(site, 'self');
    const byMax = await postAs(site, FAKE_MAX, 'PurchaseRequestLines', {
      Title: 'x',
      RequestId: id,
      RowNumber: 3,
      Vendor: 'Acme Lab Supply',
      Amount: 5000,
      PaidBy: 'Company'
    });
    const max = serviceFor(site, FAKE_MAX);
    expect((await max.getRequest(id)).lines.map((l) => l.id)).toEqual(lines);
    expect((await max.listAllLineRefs()).map((r) => r.line.id)).not.toContain(String(byMax));
    // Nor can he change or add to it through the app: the employee buys it.
    expect((await refusal(max.updateLine(lines[0], { vendor: 'Changed' }))).message).toBe(notAllowed.notYours);
    expect((await refusal(max.addEmptyLine(id))).message).toBe(notAllowed.notYours);
  });

  it("stops counting the approver's rows when the approval is taken back, so a request must have them deleted before it is returned", async () => {
    const site = await setUpSite();
    const { id } = await approvedForMax(site);
    const max = serviceFor(site, FAKE_MAX, new Date(2026, 9, 18, 9, 0));
    const added = await max.addEmptyLine(id);
    expect((await refusal(max.returnRequest(id, 'No'))).message).toBe(notAllowed.addedRowsFirst('row 3'));
    expect(stored(site, 'PurchaseRequests', id).RequestStatus).toBe('Approved');
    await max.deleteLine(added.id);
    await max.returnRequest(id, 'No');
    expect(stored(site, 'PurchaseRequests', id)).toMatchObject({ RequestStatus: 'Returned', ApprovedById: null, ApprovedOn: null });
  });

  it('reads who approved and who buys when it lists every request, so the pages can tell the approver which are theirs to buy', async () => {
    const site = await setUpSite();
    const { id } = await approvedForMax(site);
    const all = await serviceFor(site, FAKE_MAX).listAllRequests();
    expect(all.find((r) => r.id === id)).toMatchObject({ buyer: 'approver', status: 'Approved', approvedBy: 'Max Wamsley', approvedByEmail: MAX.email });
  });
});

describe('the Purchase Bookkeepers group (P-052)', () => {
  it('is found by its name, in any letter case, among the groups the person is in', async () => {
    const site = await setUpSite();
    const named = (groups: string[]): FakeUser => ({ id: 20, title: 'Bea Keeper', email: BEA.email, admin: false, groups, editsLists: true });
    expect((await serviceFor(site, named(['Purchase Bookkeepers'])).getCurrentUser()).isBookkeeper).toBe(true);
    expect((await serviceFor(site, named(['purchase bookkeepers '])).getCurrentUser()).isBookkeeper).toBe(true);
    expect((await serviceFor(site, named(['Forms and Apps Members'])).getCurrentUser()).isBookkeeper).toBe(false);
    expect((await serviceFor(site, named([])).getCurrentUser()).isBookkeeper).toBe(false);
  });

  it('counts a person as not a bookkeeper when their groups cannot be read, and the Ledger then refuses them', async () => {
    const site = await setUpSite();
    const blocked: FakeUser = {
      id: 21,
      title: 'Bea Keeper',
      email: BEA.email,
      admin: false,
      groups: ['Purchase Bookkeepers'],
      editsLists: true,
      groupsUnreadable: true
    };
    const svc = serviceFor(site, blocked);
    expect((await svc.getCurrentUser()).isBookkeeper).toBe(false);
    await expect(svc.listLedger()).rejects.toThrow(messages.ledgerNotAllowed);
  });

  it('lets an administrator use the Ledger without being in the group', async () => {
    const site = await setUpSite();
    await expect(serviceFor(site, FAKE_MAX).listLedger()).resolves.toEqual([]);
  });
});

describe('what the Ledger stores on a line (P-054)', () => {
  it("writes the account, class, Posted, who and when to the line's own columns, and nothing else on the line", async () => {
    const h = await harness();
    const jane = h.as(JANE, NOW);
    const made = await jane.createRequest();
    await jane.updateRequest(made.id, { businessPurpose: 'Postage', department: 'R&D', buyer: 'self' });
    const line = await jane.addEmptyLine(made.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'QuickShip Postage',
      description: 'Postage',
      category: 'shipping',
      amountCents: 12500,
      paidBy: 'company'
    });
    await jane.addFileToLine(line.id, file('postage.pdf'), 'receipt');
    await jane.submitRequest(made.id, CERTIFICATION);
    const before = { ...h.site.listByUrlName('PurchaseRequestLines')!.items.get(Number(line.id))!.fields };
    const bea = h.as(BEA, new Date(2026, 10, 16, 14, 5));
    await bea.updateLedgerEntry(line.id, { account: '6184 Shipping/Postage', className: '5.0 Internal R&D' });
    await bea.setPosted([line.id], true);
    const after = h.site.listByUrlName('PurchaseRequestLines')!.items.get(Number(line.id))!.fields;
    expect(after).toMatchObject({
      LedgerAccount: '6184 Shipping/Postage',
      LedgerClass: '5.0 Internal R&D',
      LedgerPosted: true,
      LedgerPostedBy: 'Bea Keeper',
      LedgerPostedOn: '2026-11-16 14:05',
      LedgerPostedAmount: 125
    });
    // Nothing the employee entered changed.
    for (const key of ['Vendor', 'Description', 'Category', 'Amount', 'PurchaseDate', 'RowNumber', 'RequestId', 'FileFingerprints'])
      expect(after[key]).toEqual(before[key]);
  });

  it('reads the columns defensively: a posted flag typed as text is not believed, and an account that is not in the list is never posted', async () => {
    const h = await harness();
    const jane = h.as(JANE, NOW);
    const made = await jane.createRequest();
    await jane.updateRequest(made.id, { businessPurpose: 'Postage', department: 'R&D', buyer: 'self' });
    const line = await jane.addEmptyLine(made.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'QuickShip Postage',
      description: 'Postage',
      category: 'shipping',
      amountCents: 12500,
      paidBy: 'company'
    });
    await jane.addFileToLine(line.id, file('postage.pdf'), 'receipt');
    await jane.submitRequest(made.id, CERTIFICATION);
    Object.assign(h.site.listByUrlName('PurchaseRequestLines')!.items.get(Number(line.id))!.fields, {
      LedgerPosted: 'yes',
      LedgerAccount: 12345,
      LedgerClass: null
    });
    const [row] = await h.as(MAX, NOW).listLedger();
    expect(row.entry).toEqual({ account: '12345', className: '', posted: false, postedBy: '', postedOn: '', postedAmountCents: null, note: '' });
    // Text that is not an account in the list is never posted: the bookkeeper chooses again.
    await expect(h.as(MAX, NOW).setPosted([line.id], true)).rejects.toThrow('not in the account list');
  });

  it('only believes a plain web address as a receipt link, never one written as script', async () => {
    const h = await harness();
    const jane = h.as(JANE, NOW);
    const made = await jane.createRequest();
    await jane.updateRequest(made.id, { businessPurpose: 'Postage', department: 'R&D', buyer: 'self' });
    const line = await jane.addEmptyLine(made.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'QuickShip Postage',
      description: 'Postage',
      category: 'shipping',
      amountCents: 12500,
      paidBy: 'company'
    });
    await jane.addFileToLine(line.id, file('postage.pdf'), 'receipt');
    const submission = await jane.submitRequest(made.id, CERTIFICATION);
    const items = h.site.listByUrlName('PurchaseSubmissions')!.items;
    items.get(submission.id)!.fields.ArchiveLink = 'javascript:alert(1)';
    items.get(submission.id)!.fields.FolderLink = '';
    expect((await h.as(MAX, NOW).listLedger())[0].receipts[0]).toEqual({ fileName: 'R01_postage.pdf', url: '' });
    items.get(submission.id)!.fields.ArchiveLink =
      'https://contoso.sharepoint.com/sites/ExecutiveTeam/Shared%20Documents/Accounting/Purchases/Purchase_Receipts/2026-10-20_Jane-Doe_Postage_PR-0001';
    const row = (await h.as(MAX, NOW).listLedger())[0];
    expect(row.receiptPlace).toBe('archive');
    expect(row.receipts[0].url).toBe(
      'https://contoso.sharepoint.com/sites/ExecutiveTeam/Shared%20Documents/Accounting/Purchases/Purchase_Receipts/2026-10-20_Jane-Doe_Postage_PR-0001/R01_postage.pdf'
    );
  });

  it('falls back to the request folder for a package made before the archive existed', async () => {
    const h = await harness();
    const jane = h.as(JANE, NOW);
    const made = await jane.createRequest();
    await jane.updateRequest(made.id, { businessPurpose: 'Postage', department: 'R&D', buyer: 'self' });
    const line = await jane.addEmptyLine(made.id);
    await jane.updateLine(line.id, {
      date: '2026-10-20',
      vendor: 'QuickShip Postage',
      description: 'Postage',
      category: 'shipping',
      amountCents: 12500,
      paidBy: 'company'
    });
    await jane.addFileToLine(line.id, file('postage.pdf'), 'receipt');
    const submission = await jane.submitRequest(made.id, CERTIFICATION);
    h.site.listByUrlName('PurchaseSubmissions')!.items.get(submission.id)!.fields.FolderLink =
      'https://contoso.sharepoint.com/sites/ExecutiveTeam/Shared%20Documents/Accounting/Purchases/Purchases_To_Process/X';
    const row = (await h.as(MAX, NOW).listLedger())[0];
    expect(row.receiptPlace).toBe('request folder');
    expect(row.receipts[0].url.endsWith('/Purchases_To_Process/X/R01_postage.pdf')).toBe(true);
  });
});
